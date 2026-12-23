<?php

namespace App\Service;

use App\Entity\Entitlement;
use App\Entity\FamilyMember;
use App\Entity\User;
use Doctrine\ORM\EntityManagerInterface;

/** Droits du joueur. Rien de ce qui existait avant les offres n'en dépend : tout cela reste gratuit. */
final class EntitlementService
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    /** @return string[] offres actives, « free » toujours comprise ; l'offre Famille d'un parent vaut aussi pour ses enfants */
    public function plans(User $user): array
    {
        $plans = ['free', ...$this->own($user)];
        if (!\in_array('family', $plans, true)) {
            foreach ($this->em->getRepository(FamilyMember::class)->findBy(['user' => $user]) as $m) {
                if (\in_array('family', $this->own($m->getFamily()->getOwner()), true)) {
                    $plans[] = 'family';
                    break;
                }
            }
        }

        return $plans;
    }

    /** @return string[] offres du compte lui-même */
    public function own(User $user): array
    {
        $active = array_filter($this->em->getRepository(Entitlement::class)->findBy(['user' => $user]), static fn (Entitlement $e) => $e->isActive());

        return array_values(array_unique(array_map(static fn (Entitlement $e) => $e->getPlan(), $active)));
    }

    /** @return string[] mur des fondateurs : pseudos, du premier au dernier */
    public function founders(): array
    {
        return $this->em->getConnection()->fetchFirstColumn("SELECT u.display_name FROM entitlement e JOIN `user` u ON u.id = e.user_id WHERE e.plan = 'founder' AND (e.ends_at IS NULL OR e.ends_at > ?) GROUP BY u.id, u.display_name ORDER BY MIN(e.id) LIMIT 200", [(new \DateTimeImmutable())->format('Y-m-d H:i:s')]);
    }
}
