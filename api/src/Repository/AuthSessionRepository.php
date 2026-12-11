<?php

namespace App\Repository;

use App\Entity\AuthSession;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<AuthSession> */
class AuthSessionRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, AuthSession::class);
    }

    public function findValidByAccessHash(string $hash): ?AuthSession
    {
        return $this->createQueryBuilder('s')
            ->addSelect('u')->join('s.user', 'u')
            ->where('s.accessTokenHash = :h')->andWhere('s.accessExpiresAt > :now')
            ->setParameter('h', $hash)->setParameter('now', new \DateTimeImmutable())
            ->getQuery()->getOneOrNullResult();
    }

    public function findOneByRefreshHash(string $hash): ?AuthSession
    {
        return $this->findOneBy(['refreshTokenHash' => $hash]);
    }

    public function deleteExpired(): int
    {
        return $this->createQueryBuilder('s')->delete()
            ->where('s.refreshExpiresAt < :now')->setParameter('now', new \DateTimeImmutable())
            ->getQuery()->execute();
    }
}
