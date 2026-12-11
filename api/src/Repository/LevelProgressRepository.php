<?php

namespace App\Repository;

use App\Entity\LevelProgress;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<LevelProgress> */
class LevelProgressRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, LevelProgress::class);
    }

    /** @return LevelProgress[] */
    public function findForUser(User $user, ?string $track = null): array
    {
        $qb = $this->createQueryBuilder('p')
            ->addSelect('l')->join('p.level', 'l')
            ->where('p.user = :u')->setParameter('u', $user)
            ->orderBy('l.track')->addOrderBy('l.position');
        if ($track !== null) {
            $qb->andWhere('l.track = :t')->setParameter('t', $track);
        }

        return $qb->getQuery()->getResult();
    }

    /**
     * Classement : étoiles totales par joueur (à égalité, le premier arrivé devant).
     *
     * @return array<array{uid: int, stars: int, levels: int, last: string}>
     */
    public function leaderboard(int $limit): array
    {
        return $this->createQueryBuilder('p')
            ->select('IDENTITY(p.user) AS uid, SUM(p.stars) AS stars, COUNT(p.id) AS levels, MAX(p.updatedAt) AS last')
            ->join('p.user', 'u')->where('u.admin = false')
            ->groupBy('p.user')
            ->orderBy('stars', 'DESC')->addOrderBy('last', 'ASC')
            ->setMaxResults($limit)
            ->getQuery()->getArrayResult();
    }

    /** Nombre de joueurs ayant plus d'étoiles que `stars`. */
    public function countAhead(int $stars): int
    {
        return \count($this->createQueryBuilder('p')
            ->select('IDENTITY(p.user) AS uid')
            ->join('p.user', 'u')->where('u.admin = false')
            ->groupBy('p.user')
            ->having('SUM(p.stars) > :s')->setParameter('s', $stars)
            ->getQuery()->getScalarResult());
    }

    public function countPlayers(): int
    {
        return (int) $this->createQueryBuilder('p')->select('COUNT(DISTINCT p.user)')
            ->join('p.user', 'u')->where('u.admin = false')->getQuery()->getSingleScalarResult();
    }

    /**
     * @param int[] $userIds
     * @return array<int, LevelProgress[]> progression par identifiant de joueur
     */
    public function findForUsers(array $userIds): array
    {
        $out = array_fill_keys($userIds, []);
        if (!$userIds) {
            return $out;
        }
        $rows = $this->createQueryBuilder('p')->addSelect('l')->join('p.level', 'l')
            ->where('p.user IN (:ids)')->setParameter('ids', $userIds)
            ->getQuery()->getResult();
        foreach ($rows as $p) {
            $out[$p->getUser()->getId()][] = $p;
        }

        return $out;
    }
}
