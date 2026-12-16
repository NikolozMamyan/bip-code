<?php

namespace App\Service;

use App\Entity\Entitlement;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Droits du joueur. Rien de ce qui existe n'en dépend : ils ne serviront qu'à des contenus futurs, créés pour Plus.
 * Aucun prestataire de paiement n'est branché.
 */
final class EntitlementService
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    /** @return string[] offres actives, « free » toujours comprise */
    public function plans(User $user): array
    {
        $now = new \DateTimeImmutable();
        $active = array_filter(
            $this->em->getRepository(Entitlement::class)->findBy(['user' => $user]),
            static fn (Entitlement $e) => $e->getEndsAt() === null || $e->getEndsAt() > $now,
        );

        return array_values(array_unique(['free', ...array_map(static fn (Entitlement $e) => $e->getPlan(), $active)]));
    }
}
