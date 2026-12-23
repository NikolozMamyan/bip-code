<?php

namespace App\Service;

use App\Entity\ShipLayout;
use App\Entity\User;
use App\Exception\ApiException;
use Doctrine\ORM\EntityManagerInterface;

/** Vaisseau de Bip : son skin et sa traînée. Ils se gagnent en jouant (badge ou niveau) ou s'achètent en cristaux ; seul le skin Fondateur vient avec une offre. */
final class ShipService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly GameCatalog $catalog,
        private readonly BadgeService $badges,
        private readonly XpService $xp,
        private readonly CrystalService $crystals,
        private readonly EntitlementService $rights,
        private readonly EventLog $events,
    ) {}

    public function present(User $user, string $locale): array
    {
        $open = $this->unlocked($user);
        $items = array_map(static fn (array $i) => [
            'id' => $i['id'], 'slot' => $i['slot'], 'unlock' => $i['unlock'], 'unlocked' => isset($open[$i['id']]),
        ] + GameCatalog::texts($i, $locale), array_values(array_filter(
            $this->catalog->get('ship')['items'],
            // Un objet lié à une offre n'est montré qu'à ceux qui l'ont : pas de publicité dans l'atelier
            static fn (array $i) => !isset($i['unlock']['plan']) || isset($open[$i['id']]),
        )));
        // Un objet verrouillé ou sorti du catalogue (anciennes décorations) n'est pas montré
        $layout = array_intersect($this->layout($user)?->getItems() ?? [], array_keys($open));

        return ['slots' => $this->catalog->get('ship')['slots'], 'items' => $items, 'layout' => (object) $layout, 'crystals' => $this->crystals->balance($user)];
    }

    /** @param array<string, mixed> $layout emplacement => objet */
    public function arrange(User $user, array $layout): void
    {
        $open = $this->unlocked($user);
        foreach ($layout as $slot => $item) {
            if (!\is_string($item) || ($open[$item]['slot'] ?? null) !== $slot) {
                throw new ApiException(422, 'item_locked', 'error.item_locked');
            }
        }
        $ship = $this->layout($user) ?? new ShipLayout($user);
        // Les emplacements absents de la demande sont gardés, anciennes décorations comprises
        $ship->setItems($layout + $ship->getItems());
        $this->em->persist($ship);
        $this->em->flush();
    }

    /** Achète un objet en cristaux. Redemander un objet déjà acheté ne coûte rien. */
    public function buy(User $user, string $id): void
    {
        $item = array_column($this->catalog->get('ship')['items'], null, 'id')[$id] ?? null;
        $price = $item['unlock']['crystals'] ?? null;
        if ($price === null) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        $this->em->wrapInTransaction(function () use ($user, $id, $price): void {
            $this->xp->lock($user);
            if (\in_array($id, $this->crystals->bought($user), true)) {
                return;
            }
            if (!$this->crystals->buy($user, $id, $price)) {
                throw new ApiException(422, 'not_enough_crystals', 'error.not_enough_crystals');
            }
            $this->events->log('shop_purchase', $user, 'hub', $id, null, $price);
        });
    }

    private function layout(User $user): ?ShipLayout
    {
        return $this->em->getRepository(ShipLayout::class)->findOneBy(['user' => $user]);
    }

    /** @return array<string, array> objets débloqués, par identifiant */
    private function unlocked(User $user): array
    {
        $earned = $this->badges->earnedIds($user);
        $level = $this->xp->playerLevel($this->xp->total($user));
        $bought = $this->crystals->bought($user);
        $plans = $this->rights->own($user);
        $out = [];
        foreach ($this->catalog->get('ship')['items'] as $i) {
            $rule = $i['unlock'];
            if ($rule === null || (isset($rule['crystals']) && \in_array($i['id'], $bought, true)) || (isset($rule['plan']) && \in_array($rule['plan'], $plans, true)) || (isset($rule['badge']) && \in_array($rule['badge'], $earned, true)) || (isset($rule['level']) && $level >= $rule['level'])) {
                $out[$i['id']] = $i;
            }
        }

        return $out;
    }
}
