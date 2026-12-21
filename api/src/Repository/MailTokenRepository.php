<?php

namespace App\Repository;

use App\Entity\MailToken;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<MailToken> */
class MailTokenRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, MailToken::class);
    }

    public function findOneByToken(string $token, string $kind): ?MailToken
    {
        return $this->findOneBy(['tokenHash' => hash('sha256', $token), 'kind' => $kind]);
    }

    /** Un nouveau lien remplace les précédents du même type, encore valables. */
    public function expireFor(User $user, string $kind): void
    {
        $this->getEntityManager()->getConnection()->executeStatement(
            'UPDATE mail_token SET used_at = ? WHERE user_id = ? AND kind = ? AND used_at IS NULL',
            [(new \DateTimeImmutable())->format('Y-m-d H:i:s'), $user->getId(), $kind],
        );
    }
}
