<?php

namespace App\Repository;

use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;
use Symfony\Component\Uid\Uuid;

/** @extends ServiceEntityRepository<User> */
class UserRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, User::class);
    }

    /**
     * Joueurs invités par `user` : inscrits, et « actifs » (au moins un niveau réussi, validé par le serveur).
     *
     * @return array{invited: int, active: int}
     */
    public function inviteStats(User $user): array
    {
        $row = $this->getEntityManager()->createQuery(
            'SELECT COUNT(u.id) AS invited,
                    SUM(CASE WHEN EXISTS (SELECT 1 FROM App\Entity\LevelProgress p WHERE p.user = u) THEN 1 ELSE 0 END) AS active
             FROM App\Entity\User u WHERE u.invitedBy = :u'
        )->setParameter('u', $user)->getSingleResult();

        return ['invited' => (int) $row['invited'], 'active' => (int) $row['active']];
    }

    public function findOneByEmail(string $email): ?User
    {
        return $this->findOneBy(['email' => mb_strtolower(trim($email))]);
    }

    /** Joueur désigné par son identifiant public (UUID), comme dans un lien de désinscription. */
    public function findOneByIdentifier(string $id): ?User
    {
        return Uuid::isValid($id) ? $this->findOneBy(['uuid' => Uuid::fromString($id)]) : null;
    }
}
