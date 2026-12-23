<?php

namespace App\Service;

use App\Entity\User;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;

/**
 * Cristaux, la monnaie du jeu : ils se gagnent seulement en jouant et ne se vendent jamais contre de l'argent.
 * Les gains se calculent sur les récompenses déjà reçues (xp_event et badges de monde, une seule fois chacune) ;
 * seuls les achats sont stockés. Ne jamais baisser un gain de progression.json : le solde des joueurs baisserait.
 */
final class CrystalService
{
    public function __construct(private readonly Connection $db, private readonly GameCatalog $catalog) {}

    public function earned(User $user): int
    {
        $c = $this->catalog->get('progression')['crystals'];
        $played = $this->db->fetchOne(<<<'SQL'
            SELECT COALESCE(SUM(CASE
                WHEN kind = 'adventure' AND dedupe_key LIKE 'star:%' THEN ?
                WHEN kind = 'daily' THEN ?
                WHEN kind = 'expedition' THEN ?
                ELSE 0 END), 0) FROM xp_event WHERE user_id = ?
            SQL, [$c['star'], $c['daily'], $c['expedition'], $user->getId()]);
        $worlds = $this->db->fetchOne('SELECT COUNT(*) FROM user_badge WHERE user_id = ? AND badge IN (?)', [$user->getId(), $c['worldBadges']], [1 => ArrayParameterType::STRING]);

        return (int) $played + $c['world'] * (int) $worlds;
    }

    public function balance(User $user): int
    {
        return max(0, $this->earned($user) - $this->spent($user));
    }

    /** @return string[] objets achetés */
    public function bought(User $user): array
    {
        return $this->db->fetchFirstColumn('SELECT item FROM shop_purchase WHERE user_id = ?', [$user->getId()]);
    }

    /** Dépense des cristaux. À appeler dans une transaction, joueur verrouillé. Retourne false s'il n'y en a pas assez. */
    public function buy(User $user, string $item, int $price): bool
    {
        if ($this->balance($user) < $price) {
            return false;
        }
        $this->db->executeStatement('INSERT INTO shop_purchase (user_id, item, price, created_at) VALUES (?, ?, ?, ?)',
            [$user->getId(), $item, $price, (new \DateTimeImmutable())->format('Y-m-d H:i:s')]);

        return true;
    }

    /**
     * Après la fusion d'un invité : ses étoiles déjà gagnées par le compte ne comptent qu'une fois, mais les deux ont pu dépenser.
     * Le joueur garde tout et ne doit rien : le prix de ses derniers achats est réduit d'autant.
     */
    public function forgiveDebt(User $user): void
    {
        $debt = $this->spent($user) - $this->earned($user);
        foreach ($debt > 0 ? $this->db->fetchAllKeyValue('SELECT id, price FROM shop_purchase WHERE user_id = ? ORDER BY id DESC', [$user->getId()]) : [] as $id => $price) {
            $cut = min($debt, (int) $price);
            $this->db->executeStatement('UPDATE shop_purchase SET price = price - ? WHERE id = ?', [$cut, $id]);
            $debt -= $cut;
        }
    }

    private function spent(User $user): int
    {
        return (int) $this->db->fetchOne('SELECT COALESCE(SUM(price), 0) FROM shop_purchase WHERE user_id = ?', [$user->getId()]);
    }
}
