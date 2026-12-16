<?php

namespace App\Service;

use App\Entity\User;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;

/**
 * XP d'activité, indépendante des étoiles. Chaque gain a une clé : la contrainte unique en base rend impossible
 * de toucher deux fois la même récompense, même avec deux requêtes simultanées.
 */
final class XpService
{
    public function __construct(
        private readonly Connection $db,
        private readonly GameCatalog $catalog,
        private readonly GameClock $clock,
    ) {}

    /**
     * À appeler dans une transaction. Retourne l'XP réellement gagnée (0 si déjà reçue ou plafond du jour atteint).
     *
     * @param int|null $dailyCap XP maximale par jour pour ce type de gain
     */
    public function award(User $user, string $kind, string $key, int $amount, ?int $dailyCap = null): int
    {
        if ($dailyCap !== null) {
            $today = (int) $this->db->fetchOne(
                'SELECT COALESCE(SUM(amount), 0) FROM xp_event WHERE user_id = ? AND kind = ? AND created_at >= ?',
                [$user->getId(), $kind, $this->clock->startOf($this->clock->today())->format('Y-m-d H:i:s')],
            );
            $amount = min($amount, $dailyCap - $today);
        }
        if ($amount <= 0) {
            return 0;
        }

        return $amount * (int) $this->db->executeStatement(
            'INSERT IGNORE INTO xp_event (user_id, kind, dedupe_key, amount, created_at) VALUES (?, ?, ?, ?, ?)',
            [$user->getId(), $kind, $key, $amount, (new \DateTimeImmutable())->format('Y-m-d H:i:s')],
        );
    }

    /** Un seul enregistrement à la fois par joueur (plafonds et séries restent exacts). */
    public function lock(User $user): void
    {
        $this->db->fetchOne('SELECT id FROM `user` WHERE id = ? FOR UPDATE', [$user->getId()]);
    }

    public function total(User $user): int
    {
        return $this->totals([$user->getId()])[$user->getId()] ?? 0;
    }

    /** @param int[] $userIds @return array<int, int> */
    public function totals(array $userIds): array
    {
        return array_map('intval', $this->db->fetchAllKeyValue(
            'SELECT user_id, SUM(amount) FROM xp_event WHERE user_id IN (?) GROUP BY user_id',
            [$userIds ?: [0]],
            [ArrayParameterType::INTEGER],
        ));
    }

    /**
     * Niveau sans plafond. Prix constant pendant les `flatLevels` premiers passages de niveau, puis chaque niveau coûte un peu plus.
     * Une mission réussie vaut 40 XP + 20 par étoile : avec un prix de 100, le niveau n'est jamais inférieur à l'ancien (1 + étoiles / 3).
     *
     * @return array{total: int, level: int, into: int, needed: int}
     */
    public function level(int $xp): array
    {
        $c = $this->catalog->get('progression');
        $level = 1;
        $left = $xp;
        $needed = $c['levelCost'];
        while ($left >= $needed) {
            $left -= $needed;
            ++$level;
            $needed = $c['levelCost'] + $c['costStep'] * max(0, $level - $c['flatLevels']);
        }

        return ['total' => $xp, 'level' => $level, 'into' => $left, 'needed' => $needed];
    }

    public function playerLevel(int $xp): int
    {
        return $this->level($xp)['level'];
    }
}
