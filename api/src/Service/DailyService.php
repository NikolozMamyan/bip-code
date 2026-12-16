<?php

namespace App\Service;

use App\Entity\DailyChallenge;
use App\Entity\Puzzle;
use App\Game\Generator\PuzzleGenerator;
use Doctrine\ORM\EntityManagerInterface;

/** Le défi du jour : un par palier, créé à la première demande à partir d'une graine qui ne dépend que de la date. */
final class DailyService
{
    /** Familles jouées à tour de rôle, et difficulté, pour chaque palier. */
    private const TIERS = [
        'beginner' => [['route', 'stairs'], 1, 2],
        'intermediate' => [['stairs', 'code', 'traps'], 2, 3],
        'advanced' => [['maze', 'laser', 'drones', 'code'], 3, 5],
    ];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleGenerator $generator,
        private readonly PuzzleService $puzzles,
        private readonly GameClock $clock,
    ) {}

    /** @return DailyChallenge[] dans l'ordre des paliers */
    public function today(): array
    {
        $day = $this->clock->today();
        $found = $this->of($day);
        if (\count($found) < \count(DailyChallenge::TIERS)) {
            $db = $this->em->getConnection();
            // Verrou MySQL : deux premiers joueurs au même moment ne créent pas deux défis
            $db->fetchOne('SELECT GET_LOCK(?, 5)', ['bipcode-daily']);
            try {
                $found = $this->of($day);
                foreach (array_diff(DailyChallenge::TIERS, array_keys($found)) as $tier) {
                    $this->em->persist(new DailyChallenge($day, $tier, $this->make($day, $tier)));
                }
                $this->em->flush();
            } finally {
                $db->fetchOne('SELECT RELEASE_LOCK(?)', ['bipcode-daily']);
            }
            $found = $this->of($day);
        }

        return array_map(static fn (string $t) => $found[$t], DailyChallenge::TIERS);
    }

    /** @return array<string, DailyChallenge> */
    private function of(\DateTimeImmutable $day): array
    {
        $out = [];
        foreach ($this->em->getRepository(DailyChallenge::class)->findBy(['day' => $day]) as $c) {
            $out[$c->getTier()] = $c;
        }

        return $out;
    }

    private function make(\DateTimeImmutable $day, string $tier): Puzzle
    {
        [$families, $min, $max] = self::TIERS[$tier];
        $n = intdiv((int) (new \DateTimeImmutable($day->format('Y-m-d').' UTC'))->format('U'), 86400);
        $family = $families[$n % \count($families)];
        // Deux paliers n'ont jamais la même notion le même jour
        $middle = self::TIERS['intermediate'][0];
        if ($tier === 'advanced' && $family === $middle[$n % \count($middle)]) {
            $family = $families[($n + 1) % \count($families)];
        }
        if ($tier === 'beginner' && $family === $middle[$n % \count($middle)]) {
            $family = 'route';
        }
        $seed = crc32('daily|'.$day->format('Y-m-d')."|$tier");

        return $this->puzzles->fromGenerated($this->generator->generate($family, $min + $seed % ($max - $min + 1), $seed), 'daily', null, null);
    }
}
