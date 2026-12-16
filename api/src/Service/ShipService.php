<?php

namespace App\Service;

use App\Entity\ShipLayout;
use App\Entity\User;
use App\Exception\ApiException;
use Doctrine\ORM\EntityManagerInterface;

/** Vaisseau de Bip. Les objets se gagnent en jouant (badge ou niveau) ; ce qui est débloqué se calcule, rien ne s'achète. */
final class ShipService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly GameCatalog $catalog,
        private readonly BadgeService $badges,
        private readonly XpService $xp,
    ) {}

    public function present(User $user, string $locale): array
    {
        $open = $this->unlocked($user);
        $items = array_map(static fn (array $i) => [
            'id' => $i['id'], 'slot' => $i['slot'], 'icon' => $i['icon'], 'unlock' => $i['unlock'], 'unlocked' => isset($open[$i['id']]),
        ] + GameCatalog::texts($i, $locale), $this->catalog->get('ship')['items']);
        // Un objet dont la règle a changé reste au catalogue mais n'est plus montré posé
        $layout = array_intersect($this->layout($user)?->getItems() ?? [], array_keys($open));

        return ['slots' => $this->catalog->get('ship')['slots'], 'items' => $items, 'layout' => (object) $layout];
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
        $ship->setItems($layout);
        $this->em->persist($ship);
        $this->em->flush();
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
        $out = [];
        foreach ($this->catalog->get('ship')['items'] as $i) {
            $rule = $i['unlock'];
            if ($rule === null || (isset($rule['badge']) && \in_array($rule['badge'], $earned, true)) || (isset($rule['level']) && $level >= $rule['level'])) {
                $out[$i['id']] = $i;
            }
        }

        return $out;
    }
}
