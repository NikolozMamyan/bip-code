<?php

namespace App\Tests\Service;

use App\Service\ActivityService;
use App\Service\InfiniteService;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class RulesTest extends TestCase
{
    /** Les e-mails joignent l'image du Bip de chaque joueur : une image absente ferait échouer l'envoi. */
    public function testEveryLookHasItsMailImage(): void
    {
        $ids = [];
        foreach (array_keys(\App\Service\BadgeService::AVATARS) as $id) {
            array_push($ids, $id, ...array_map(static fn (string $t) => "$id-$t", \App\Service\BadgeService::TINTS[$id] ?? []));
        }
        $images = array_map(static fn (string $f) => substr(basename($f, '.png'), 4), glob(__DIR__.'/../../assets/mail/bip-*.png'));
        self::assertEqualsCanonicalizing($ids, $images);
        self::assertLessThanOrEqual(20, max(array_map('strlen', $ids)));
    }

    /** Aujourd'hui : le jeudi 17 décembre 2026. */
    public static function streaks(): iterable
    {
        yield 'jamais joué' => [[], 0, 0, 2];
        yield 'aujourd\'hui' => [['17'], 1, 1, 2];
        yield 'hier, pas encore aujourd\'hui' => [['16'], 1, 1, 2];
        yield 'un jour de repos ne casse rien' => [['14', '15', '17'], 3, 3, 1];
        yield 'deux jours de repos non plus' => [['13', '14', '17'], 3, 3, 0];
        yield 'trois jours : nouvelle série' => [['10', '11', '12', '16'], 1, 3, 2];
        yield 'série finie, record gardé' => [['01', '02', '03'], 0, 3, 2];
        yield '5 jours sur 7, longtemps' => [['03', '04', '05', '06', '07', '10', '11', '12', '13', '14', '17'], 11, 11, 0];
    }

    #[DataProvider('streaks')]
    public function testStreak(array $days, int $current, int $best, int $rest): void
    {
        $s = ActivityService::computeStreak(array_map(static fn ($d) => "2026-12-$d", $days), new \DateTimeImmutable('2026-12-17'));
        self::assertSame([$current, $best, $rest], [$s['current'], $s['best'], $s['restLeft']]);
    }

    public function testDifficultyFollowsResults(): void
    {
        $r = static fn (int $d, ?int $stars) => ['difficulty' => $d, 'stars' => $stars];
        self::assertSame(1, InfiniteService::adapt([])['difficulty']);
        self::assertSame(2, InfiniteService::adapt([$r(1, 3), $r(1, 2)])['difficulty']);
        self::assertSame(1, InfiniteService::adapt([$r(1, 1), $r(1, 1), $r(1, 3)])['difficulty'], 'une étoile ne suffit pas');
        self::assertSame(1, InfiniteService::adapt([$r(1, 3), $r(1, 3), $r(2, null), $r(2, null), $r(2, null)])['difficulty']);
        self::assertSame(5, InfiniteService::adapt(array_fill(0, 20, $r(5, 3)))['difficulty']);
    }
}
