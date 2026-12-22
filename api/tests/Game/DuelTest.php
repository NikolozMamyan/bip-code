<?php

namespace App\Tests\Game;

use App\Game\Duel;
use PHPUnit\Framework\TestCase;

/** Règles du duel sur un seul plateau, et cartes de content/catalog/versus.json. */
final class DuelTest extends TestCase
{
    /** 5×5 sans mur : bases en bas à gauche (vers le haut) et en haut à droite (vers le bas), 3 cristaux. */
    private const MAP = [
        'grid' => ['G....', '.....', '..G..', '.....', '....G'],
        'bases' => [[0, 4, 3], [4, 0, 1]],
        'drones' => [],
    ];

    private static function playAll(array $map, array $moves): array
    {
        $s = Duel::start($map);
        $events = [];
        foreach ($moves as $i => $m) {
            [$s, , $events] = Duel::play($map, $s, $i % 2, ['k' => $m[0]] + (isset($m[1]) ? ['n' => $m[1]] : []));
        }

        return [$s, $events];
    }

    public function testCrystalsAreRacedAndTheRichestWinsWhenNoneAreLeft(): void
    {
        [$s, $events] = self::playAll(self::MAP, [['move', 3], ['move', 3], ['move', 1], ['move', 1]]);
        self::assertSame([['gem', 1]], $events);
        self::assertSame([0, null, 1], $s['gems']);
        self::assertNull(Duel::outcome($s, 4));

        [$s] = self::playAll(self::MAP, [['move', 3], ['move', 3], ['move', 1], ['move', 1], ['right'], ['right'], ['move', 2], ['move', 2], ['right'], ['right'], ['move', 2]]);
        self::assertSame([0, 0, 1], $s['gems']);
        self::assertSame([0, 'gems'], Duel::outcome($s, 11));
    }

    public function testAZapTakesALifeStealsOneCrystalAndSendsHome(): void
    {
        $moves = [['move', 3], ['move', 3], ['move', 1], ['move', 1], ['right'], ['right'], ['move', 2], ['move', 2], ['right'], ['right'], ['move', 1]];
        [$s, $events] = self::playAll(self::MAP, [...$moves, ['zap']]);
        self::assertSame([['hit', 0], ['steal', 1]], $events);
        self::assertSame([0, 4, 3, 2], Duel::snapshot($s)['b'][0], 'renvoyé à sa base, une vie en moins');
        self::assertSame([1, null, 1], $s['gems'], 'un cristal volé');
        self::assertNull(Duel::outcome($s, 12));

        // Un mur arrête le zap ; personne n'est touché
        $walled = ['grid' => ['G....', '.....', '..G..', '..#..', '....G']] + self::MAP;
        [, $events] = self::playAll($walled, [...$moves, ['zap']]);
        self::assertSame([['miss', 1]], $events);
    }

    public function testThreeLivesLostIsAKnockOut(): void
    {
        $s = Duel::start(self::MAP);
        $s['bips'][0]['lives'] = 0;
        self::assertSame([1, 'ko'], Duel::outcome($s, 7));
    }

    public function testAfterTheLastTurnCrystalsThenLivesDecide(): void
    {
        $s = Duel::start(self::MAP);
        $last = 2 * Duel::MAX_TURNS;
        self::assertNull(Duel::outcome($s, $last - 1));
        self::assertSame([2, 'limit'], Duel::outcome($s, $last));
        $s['bips'][1]['lives'] = 2;
        self::assertSame([0, 'limit'], Duel::outcome($s, $last));
        $s['gems'][0] = 1;
        self::assertSame([1, 'limit'], Duel::outcome($s, $last));
    }

    public function testADroneSendsBackHomeWithoutTakingALife(): void
    {
        $map = ['drones' => [['from' => [0, 1], 'to' => [0, 3]]]] + self::MAP;
        [$s, $events] = self::playAll($map, [['move', 1], ['left'], ['move', 1]]);
        self::assertContains(['drone', 0], $events);
        self::assertSame([0, 4, 3, 3], Duel::snapshot($s)['b'][0]);

        // Zappé, il disparaît, puis revient à son départ
        [$s, $events] = self::playAll($map, [['move', 1], ['left'], ['zap']]);
        self::assertSame([['zapDrone', 0]], $events);
        self::assertNull(Duel::snapshot($s)['dr'][0]);
        [$s] = self::playAll($map, [['move', 1], ['left'], ['zap'], ['left'], ['left'], ['left']]);
        self::assertSame([0, 1], Duel::snapshot($s)['dr'][0]);
    }

    public function testNobodyEntersTheOtherBase(): void
    {
        $map = ['bases' => [[0, 4, 0], [2, 4, 1]]] + self::MAP;
        [$s, $events] = self::playAll($map, [['move', 3]]);
        self::assertSame([['bump', 0]], $events);
        self::assertSame([1, 4], [$s['bips'][0]['x'], $s['bips'][0]['y']]);
    }

    /** Cartes justes : symétriques, cristaux en nombre impair, tous atteignables, drones en ligne droite loin des bases. */
    public function testCatalogMapsAreFair(): void
    {
        $maps = json_decode((string) file_get_contents(__DIR__.'/../../content/catalog/versus.json'), true)['maps'];
        self::assertGreaterThanOrEqual(3, \count($maps));
        foreach ($maps as $m) {
            $g = $m['grid'];
            $n = \count($g);
            foreach ($g as $y => $row) {
                self::assertSame(strrev($g[$n - 1 - $y]), $row, "{$m['id']} : symétrique");
            }
            self::assertSame(1, \count(Duel::gems($m)) % 2, "{$m['id']} : nombre impair de cristaux");
            foreach ($m['bases'] as $q => [$x, $y]) {
                self::assertSame('.', $g[$y][$x], "{$m['id']} : base $q sur le sol");
                $seen = self::reach($g, $x, $y);
                foreach (Duel::gems($m) as [$gx, $gy]) {
                    self::assertArrayHasKey("$gx,$gy", $seen, "{$m['id']} : cristal $gx,$gy atteignable depuis la base $q");
                }
            }
            foreach ($m['drones'] as $d) {
                self::assertTrue($d['from'][0] === $d['to'][0] || $d['from'][1] === $d['to'][1], "{$m['id']} : drone en ligne droite");
                foreach ($m['bases'] as [$x, $y]) {
                    self::assertGreaterThan(2, abs($d['from'][0] - $x) + abs($d['from'][1] - $y), "{$m['id']} : drone loin des bases");
                }
            }
        }
    }

    private static function reach(array $g, int $x, int $y): array
    {
        $seen = ["$x,$y" => true];
        $todo = [[$x, $y]];
        while ($todo) {
            [$x, $y] = array_pop($todo);
            foreach ([[1, 0], [0, 1], [-1, 0], [0, -1]] as [$dx, $dy]) {
                [$nx, $ny] = [$x + $dx, $y + $dy];
                if (isset($g[$ny][$nx]) && $g[$ny][$nx] !== '#' && !isset($seen["$nx,$ny"])) {
                    $seen["$nx,$ny"] = true;
                    $todo[] = [$nx, $ny];
                }
            }
        }

        return $seen;
    }

    public function testBipBotZapsWhenFacingAndOtherwiseHeadsForACrystal(): void
    {
        $s = Duel::start(self::MAP);
        self::assertSame(['k' => 'move', 'n' => 3], Duel::botMove(self::MAP, $s, 1, 50), 'droit vers le cristal du bas');
        $s['bips'][0] = ['x' => 4, 'y' => 2, 'd' => 3, 'lives' => 3];
        self::assertTrue(Duel::inSight(self::MAP, $s, 1));
        self::assertSame(['k' => 'zap'], Duel::botMove(self::MAP, $s, 1, 10));
    }

    public function testAMoveCanEndWithATurn(): void
    {
        [$s] = Duel::play(self::MAP, Duel::start(self::MAP), 0, ['k' => 'move', 'n' => 2, 't' => 'right']);
        self::assertSame(['x' => 0, 'y' => 2, 'd' => 0], array_intersect_key($s['bips'][0], ['x' => 1, 'y' => 1, 'd' => 1]));
        [$s] = Duel::play(self::MAP, $s, 0, ['k' => 'move', 'n' => 1, 't' => 'left']);
        self::assertSame(['x' => 1, 'y' => 2, 'd' => 3], array_intersect_key($s['bips'][0], ['x' => 1, 'y' => 1, 'd' => 1]));
    }

    public function testAZappedDroneComesBackFarFromTheBips(): void
    {
        $map = ['drones' => [['from' => [0, 3], 'to' => [0, 0]]]] + self::MAP;
        $s = Duel::start($map);
        $s['drones'][0] = ['x' => 0, 'y' => 2, 's' => 1, 'off' => 0];
        [$s] = Duel::play($map, $s, 0, ['k' => 'zap']);
        self::assertNull(Duel::snapshot($s)['dr'][0]);
        foreach ([1, 0, 1] as $p) {
            [$s] = Duel::play($map, $s, $p, ['k' => 'left']);
        }
        self::assertSame([0, 0], Duel::snapshot($s)['dr'][0], 'pas à son départ, collé au Bip, mais au bout de sa ligne');
        self::assertSame(3, $s['bips'][0]['lives']);
    }
}
