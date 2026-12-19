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
}
