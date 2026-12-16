<?php

namespace App\Tests\Game;

use App\Game\ProgramValidator;
use App\Game\Simulator;
use PHPUnit\Framework\TestCase;

/** Chaque mission de la Lune Écho est faisable, avec exactement le nombre de blocs annoncé comme optimal. */
final class EchoWorldTest extends TestCase
{
    public function testEveryLevelHasItsOptimalSolution(): void
    {
        $levels = json_decode(file_get_contents(__DIR__.'/../../content/echo.json'), true)['levels'];
        $solutions = json_decode(file_get_contents(__DIR__.'/../fixtures/echo-solutions.json'), true);
        self::assertCount(6, $levels);
        foreach ($levels as $l) {
            [$clean, $count] = (new ProgramValidator())->validate($l['definition'], $solutions[$l['slug']]);
            $r = (new Simulator())->runAllWorlds($l['definition'], $clean);
            self::assertTrue($r->success, "{$l['slug']} : {$r->reason}");
            self::assertSame($l['optimalBlocks'], $count, $l['slug']);
            self::assertLessThanOrEqual($l['maxBlocks'], $count);
        }
    }
}
