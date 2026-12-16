<?php

namespace App\Tests\Game;

use App\Game\Simulator;
use PHPUnit\Framework\TestCase;

/** Mêmes cas que web/tests/engine.test.ts : les deux moteurs doivent donner le même verdict, le même coût et le même trajet. */
final class EngineFixturesTest extends TestCase
{
    public function testServerEngineMatchesFixtures(): void
    {
        $data = json_decode(file_get_contents(__DIR__.'/../fixtures/engine.json'), true);
        self::assertSame(Simulator::ENGINE_VERSION, $data['engineVersion']);
        $sim = new Simulator();
        foreach ($data['cases'] as $case) {
            foreach ($case['programs'] as $i => $p) {
                foreach ($case['definition']['worlds'] ?: [[]] as $w => $world) {
                    $r = $sim->run($case['definition'], $p['program'], $world);
                    $path = implode(';', array_map(static fn (int $t, array $c) => $t.':'.implode(',', $c), array_keys($r->path), $r->path));
                    self::assertSame($p['runs'][$w], [$r->success, $r->reason, $r->cost, md5($path)], "{$case['name']} #$i tirage $w");
                }
            }
        }
    }
}
