<?php

namespace App\Tests\Game;

use App\Game\ProgramValidator;
use App\Game\Simulator;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/** Chaque mission des mondes de la V2 est faisable, avec exactement le nombre de blocs annoncé comme optimal. */
final class WorldSolutionsTest extends TestCase
{
    #[TestWith(['echo', 8])]
    #[TestWith(['cargo', 7])]
    #[TestWith(['zenith', 9])]
    #[TestWith(['dedale', 8])]
    public function testEveryLevelHasItsOptimalSolution(string $track, int $missions): void
    {
        $levels = json_decode(file_get_contents(__DIR__."/../../content/$track.json"), true)['levels'];
        $solutions = json_decode(file_get_contents(__DIR__."/../fixtures/$track-solutions.json"), true);
        self::assertCount($missions, $levels);
        foreach ($levels as $l) {
            [$clean, $count] = (new ProgramValidator())->validate($l['definition'], $solutions[$l['slug']]);
            $r = (new Simulator())->runAllWorlds($l['definition'], $clean);
            self::assertTrue($r->success, "{$l['slug']} : {$r->reason}");
            self::assertSame($l['optimalBlocks'], $count, $l['slug']);
            self::assertLessThanOrEqual($l['maxBlocks'], $count);
        }
    }

    /** « Répare le programme » : le programme de départ échoue, la correction attendue réussit dans l'optimal annoncé. */
    public function testRepairLevelsStartBrokenAndCanBeFixed(): void
    {
        $fixes = json_decode(file_get_contents(__DIR__.'/../fixtures/repair-solutions.json'), true);
        $found = [];
        foreach (glob(__DIR__.'/../../content/*.json') as $file) {
            foreach (json_decode(file_get_contents($file), true)['levels'] as $l) {
                if (!isset($l['definition']['starter'])) {
                    continue;
                }
                $found[] = $l['slug'];
                [$broken] = (new ProgramValidator())->validate($l['definition'], $l['definition']['starter']);
                self::assertFalse((new Simulator())->runAllWorlds($l['definition'], $broken)->success, "{$l['slug']} : le programme de départ réussit déjà");
                [$clean, $count] = (new ProgramValidator())->validate($l['definition'], $fixes[$l['slug']]);
                $r = (new Simulator())->runAllWorlds($l['definition'], $clean);
                self::assertTrue($r->success, "{$l['slug']} : {$r->reason}");
                self::assertSame($l['optimalBlocks'], $count, $l['slug']);
            }
        }
        self::assertEqualsCanonicalizing(array_keys($fixes), $found);
    }

    /** Tutoriel : chaque mission est faisable dans l'optimal annoncé (tuto-conditions annonce 6 pour une solution en 5). */
    public function testEveryTutorialLevelIsSolvable(): void
    {
        $levels = json_decode(file_get_contents(__DIR__.'/../../content/tutorial.json'), true)['levels'];
        $solutions = json_decode(file_get_contents(__DIR__.'/../fixtures/tutorial-solutions.json'), true);
        self::assertCount(8, $levels);
        foreach ($levels as $l) {
            [$clean, $count] = (new ProgramValidator())->validate($l['definition'], $solutions[$l['slug']]);
            $r = (new Simulator())->runAllWorlds($l['definition'], $clean);
            self::assertTrue($r->success, "{$l['slug']} : {$r->reason}");
            self::assertLessThanOrEqual($l['optimalBlocks'], $count, $l['slug']);
            self::assertLessThanOrEqual($l['maxBlocks'] ?? $count, $count);
        }
    }
}
