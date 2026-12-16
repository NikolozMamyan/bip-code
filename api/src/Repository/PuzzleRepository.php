<?php

namespace App\Repository;

use App\Entity\Puzzle;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<Puzzle> */
class PuzzleRepository extends ServiceEntityRepository
{
    /** Sans 0/O/1/I : facile à recopier. */
    private const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Puzzle::class);
    }

    /** 10 caractères tirés au hasard (50 bits) : impossible à deviner, la contrainte unique protège du reste. */
    public static function newCode(int $length = 10): string
    {
        $code = '';
        for ($i = 0; $i < $length; ++$i) {
            $code .= self::ALPHABET[random_int(0, \strlen(self::ALPHABET) - 1)];
        }

        return $code;
    }
}
