<?php

namespace App\Service;

use App\Entity\Puzzle;
use App\Game\Generator\PuzzleGenerator;
use App\Game\Simulator;
use Doctrine\ORM\EntityManagerInterface;

/**
 * « Bip a fait une bêtise » : chaque semaine, un programme cassé à réparer, le même pour tous.
 * C'est une mission Infinite « debug » sans propriétaire : elle se joue, rapporte et se purge comme les autres.
 */
final class WeeklyBug
{
    /** Familles faciles à lire dans un e-mail (avancer, tourner, répéter), une semaine sur deux. */
    private const FAMILIES = ['route', 'stairs'];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleGenerator $generator,
        private readonly PuzzleService $puzzles,
        private readonly Simulator $simulator,
    ) {}

    public function of(\DateTimeImmutable $day): Puzzle
    {
        $week = GameClock::week($day);
        $seed = crc32("bug|$week");
        $db = $this->em->getConnection();
        $db->fetchOne('SELECT GET_LOCK(?, 5)', ['bipcode-bug']);
        try {
            $puzzle = $this->em->getRepository(Puzzle::class)->findOneBy(['source' => 'infinite', 'mode' => 'debug', 'owner' => null, 'seed' => $seed]);
            if ($puzzle === null) {
                $puzzle = $this->puzzles->fromGenerated($this->generator->generate(self::FAMILIES[(int) substr($week, -2) % 2], 2, $seed, 'debug'), 'infinite', 'debug', null);
                $this->em->flush();
            }

            return $puzzle;
        } finally {
            $db->fetchOne('SELECT RELEASE_LOCK(?)', ['bipcode-bug']);
        }
    }

    /** Ce que l'e-mail montre : le plateau, le programme cassé et ce qu'il provoque ; jamais la correction. @return array{code: string, map: string[], dir: int, program: array, reason: string} */
    public function show(Puzzle $puzzle): array
    {
        $d = $puzzle->getDefinition();

        return ['code' => $puzzle->getCode(), 'map' => $d['map'], 'dir' => $d['dir'] ?? 0, 'program' => $d['starter'], 'reason' => $this->simulator->runAllWorlds($d, $d['starter'])->reason ?: 'other'];
    }
}
