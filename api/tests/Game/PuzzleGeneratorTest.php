<?php

namespace App\Tests\Game;

use App\Game\Generator\PuzzleGenerator;
use App\Game\ProgramValidator;
use App\Game\Simulator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PuzzleGeneratorTest extends TestCase
{
    public static function families(): iterable
    {
        foreach (PuzzleGenerator::FAMILIES as $family) {
            for ($d = 1; $d <= PuzzleGenerator::MAX_DIFFICULTY; ++$d) {
                yield "$family-$d" => [$family, $d];
            }
        }
    }

    #[DataProvider('families')]
    public function testEveryMissionIsSolvableBoundedAndVaried(string $family, int $difficulty): void
    {
        $generator = new PuzzleGenerator(new Simulator(), new ProgramValidator());
        $seen = [];
        for ($seed = 1; $seed <= 60; ++$seed) {
            foreach ([null, 'debug', 'optimize'] as $mode) {
                $p = $generator->generate($family, $difficulty, $seed, $mode);
                self::assertTrue((new Simulator())->runAllWorlds($p->definition, $p->reference)->success);
                self::assertLessThanOrEqual(16, \strlen($p->definition['map'][0]));
                self::assertLessThanOrEqual(8, \count($p->definition['map']));
                self::assertCount(1, array_unique(array_map('strlen', $p->definition['map'])), 'carte rectangulaire');
                if ($p->maxBlocks !== null) {
                    self::assertGreaterThanOrEqual($p->optimalBlocks, $p->maxBlocks);
                }
                if ($mode === 'debug') {
                    self::assertFalse((new Simulator())->runAllWorlds($p->definition, $p->definition['starter'])->success);
                }
                if ($mode === null) {
                    $seen[json_encode($p->definition)] = true;
                }
            }
        }
        self::assertGreaterThan(8, \count($seen), 'missions trop répétitives');
    }

    /** Le message doit servir : le compléter ou le retourner quand la difficulté le demande. */
    public function testListMissionsNeedTheirListBlocks(): void
    {
        $generator = new PuzzleGenerator(new Simulator(), new ProgramValidator());
        foreach ([3 => ['reverse'], 4 => ['append'], 5 => ['append', 'reverse']] as $difficulty => $needed) {
            for ($seed = 1; $seed <= 40; ++$seed) {
                $p = $generator->generate('lists', $difficulty, $seed);
                foreach ($needed as $k) {
                    $without = array_values(array_filter($p->reference, static fn (array $b) => $b['k'] !== $k));
                    self::assertCount(\count($p->reference) - 1, $without);
                    self::assertFalse((new Simulator())->runAllWorlds($p->definition, $without)->success, "$k inutile ($difficulty, $seed)");
                }
            }
        }
    }

    public function testSameSeedGivesTheSameMission(): void
    {
        $a = new PuzzleGenerator(new Simulator(), new ProgramValidator());
        $b = new PuzzleGenerator(new Simulator(), new ProgramValidator());
        $b->generate('maze', 2, 99);
        foreach (PuzzleGenerator::FAMILIES as $family) {
            self::assertEquals($a->generate($family, 3, 12345, 'debug'), $b->generate($family, 3, 12345, 'debug'));
            self::assertNotEquals($a->generate($family, 3, 1)->definition, $a->generate($family, 3, 2)->definition);
        }
    }
}
