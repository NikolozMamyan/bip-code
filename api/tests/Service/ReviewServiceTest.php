<?php

namespace App\Tests\Service;

use App\Service\ReviewService;
use PHPUnit\Framework\TestCase;

/** Règles de la révision, sans base de données. Aujourd'hui = 2026-12-16. */
final class ReviewServiceTest extends TestCase
{
    /** @param array<string, array{0: int, 1: ?string}> $done mission => étoiles et jour de la dernière réussite (null : jamais) */
    private function suggest(array $done, array $events = []): array
    {
        $levels = [];
        foreach ($done as $slug => [$stars, $day]) {
            $levels[] = ['slug' => $slug, 'track' => 'tutorial', 'stars' => $stars, 'day' => $day];
        }

        return ReviewService::suggest($levels, $events, new \DateTimeImmutable('2026-12-16'));
    }

    /** "fail*3 partial hint:2 win" sur une mission */
    private static function events(string $slug, string $log): array
    {
        $out = [];
        foreach (explode(' ', $log) as $part) {
            [$what, $times] = explode('*', $part) + [1 => 1];
            [$what, $value] = explode(':', $what) + [1 => null];
            $e = ['ref' => $slug, 'detail' => null, 'value' => $value] + match ($what) {
                'fail' => ['name' => 'program_failed'],
                'partial' => ['name' => 'program_failed'],
                'hint' => ['name' => 'hint_used'],
                'win' => ['name' => 'level_completed'],
            };
            $e['detail'] = ['fail' => 'wall', 'partial' => 'partial'][$what] ?? null;
            array_push($out, ...array_fill(0, (int) $times, $e));
        }

        return $out;
    }

    private static function reasons(array $result, int $i = 0): array
    {
        return array_column($result['items'][$i]['reasons'] ?? [], 'n', 'id');
    }

    public function testFreshExerciseOnlyForAFragileSkillAlreadyOpen(): void
    {
        $items = $this->suggest(['tuto-boucles' => [1, '2026-12-10'], 'tuto-conditions' => [3, '2026-11-01']], self::events('tuto-boucles', 'fail*6 win'))['items'];
        $exercises = static fn (array $learned) => array_column(ReviewService::withExercises($items, $learned), 'exercise', 'level');
        self::assertSame(['tuto-boucles' => 'stairs', 'tuto-conditions' => null], $exercises(['route', 'stairs', 'traps']));
        self::assertSame(['tuto-boucles' => null, 'tuto-conditions' => null], $exercises(['route']));
    }

    public function testNoHistory(): void
    {
        self::assertSame(['items' => [], 'next' => null, 'done' => 0], $this->suggest(['tuto-pas' => [0, null]]));
    }

    public function testNothingToReviewTheSameDay(): void
    {
        $r = $this->suggest(['tuto-boucles' => [1, '2026-12-16']], self::events('tuto-boucles', 'fail*6 hint:2 win'));
        self::assertSame([], $r['items']);
        self::assertSame('2026-12-17', $r['next']);
    }

    public function testExplainsWhy(): void
    {
        $r = $this->suggest(['tuto-boucles' => [2, '2026-12-15']], self::events('tuto-boucles', 'fail*4 partial*2 hint:1 hint:2 win'));
        self::assertSame('tuto-boucles', $r['items'][0]['level']);
        self::assertSame('loops', $r['items'][0]['skill']);
        self::assertSame(['draws' => 2, 'errors' => 4, 'hints' => 2], self::reasons($r));
        self::assertArrayNotHasKey('score', $r['items'][0]);
    }

    /** Beaucoup d'essais puis trois étoiles sans aide : la personne a pris son temps, elle a compris. */
    public function testManyTriesAloneIsNotWeakness(): void
    {
        $events = self::events('tuto-boucles', 'fail*12 partial*3 win');
        self::assertSame([], $this->suggest(['tuto-boucles' => [3, '2026-12-10']], $events)['items']);
        self::assertSame(['old' => 15], self::reasons($this->suggest(['tuto-boucles' => [3, '2026-12-01']], $events)));
    }

    public function testCleanReplayClearsOldTrouble(): void
    {
        $r = $this->suggest(['tuto-boucles' => [2, '2026-12-14']], self::events('tuto-boucles', 'fail*9 hint:3 win fail win'));
        self::assertSame([], $r['items']);
        self::assertSame('2026-12-18', $r['next']);
    }

    public function testShorterSolutionAfterAFewDays(): void
    {
        self::assertSame(['shorter' => 1], self::reasons($this->suggest(['tuto-pas' => [1, '2026-12-12']])));
    }

    public function testSuggestsTrainingWhenStuck(): void
    {
        $r = $this->suggest(
            ['tuto-conditions' => [3, '2026-12-14'], 'tuto-boucles' => [3, '2026-12-14'], 'w1-conduits' => [0, null]],
            self::events('w1-conduits', 'fail*5'),
        );
        self::assertSame(['tuto-boucles'], array_column($r['items'], 'level'));
        self::assertSame([['id' => 'prepare', 'n' => 5, 'for' => 'w1-conduits']], $r['items'][0]['reasons']);
    }

    public function testAtMostThreeAndVariedSkills(): void
    {
        $day = '2026-11-01';
        $r = $this->suggest([
            'tuto-boucles' => [1, $day], 'w1-conduits' => [1, $day], 'w1-plateformes' => [1, $day], 'tuto-conditions' => [2, $day], 'tuto-variables' => [3, $day],
        ]);
        self::assertCount(3, $r['items']);
        self::assertSame(['conditions', 'loops', 'variables'], (static function (array $s) { sort($s); return $s; })(array_column($r['items'], 'skill')));
    }

    public function testWeakSkillIsNamed(): void
    {
        $r = $this->suggest(
            ['tuto-boucles' => [2, '2026-12-15'], 'w1-conduits' => [2, '2026-12-15']],
            [...self::events('tuto-boucles', 'fail*3 win'), ...self::events('w1-conduits', 'hint:1 win')],
        );
        self::assertSame(2, self::reasons($r)['skill']);
    }
}
