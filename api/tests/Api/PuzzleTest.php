<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

final class PuzzleTest extends ApiTestCase
{
    public function testDailyIsTheSameForEveryoneAndRewardedOnce(): void
    {
        $a = $this->guest();
        $b = $this->guest();
        [$status, $today] = $this->api('GET', '/daily', token: $a);
        self::assertSame(200, $status, json_encode($today));
        self::assertSame(['beginner', 'intermediate', 'advanced'], array_column($today['challenges'], 'tier'));
        self::assertSame(array_column($today['challenges'], 'code'), array_column($this->api('GET', '/daily', token: $b)[1]['challenges'], 'code'));

        self::assertCount(3, array_unique($this->db->fetchFirstColumn('SELECT p.family FROM daily_challenge d JOIN puzzle p ON p.id = d.puzzle_id')), 'trois notions différentes');
        $c = $today['challenges'][0];
        $ref = $this->reference($c['code']);
        [$status, $r] = $this->api('POST', "/puzzles/{$c['code']}/completions", ['program' => $ref], $a);
        self::assertSame(200, $status);
        self::assertSame(3, $r['stars']);
        self::assertSame($c['reward'], $r['rewards']['xp']['gained']);
        self::assertSame(0, $this->api('POST', "/puzzles/{$c['code']}/completions", ['program' => $ref], $a)[1]['rewards']['xp']['gained']);
        $this->api('POST', "/puzzles/{$c['code']}/completions", ['program' => $ref], $b);

        [, $ranking] = $this->api('GET', "/puzzles/{$c['code']}/ranking", token: $b);
        self::assertSame([1, 1], array_column($ranking['entries'], 'rank'), 'ex æquo');
        self::assertTrue($ranking['me']['me']);
        self::assertSame(2, $this->api('GET', '/daily', token: $a)[1]['challenges'][0]['players']);
    }

    public function testPastDailyIsPlayableButNotRanked(): void
    {
        $t = $this->guest();
        $code = $this->api('GET', '/daily', token: $t)[1]['challenges'][0]['code'];
        $this->db->executeStatement('UPDATE daily_challenge SET day = DATE_SUB(day, INTERVAL 1 DAY)');
        [, $archive] = $this->api('GET', '/daily/archive', token: $t);
        self::assertCount(3, $archive['challenges']);
        [$status, $r] = $this->api('POST', "/puzzles/$code/completions", ['program' => $this->reference($code)], $t);
        self::assertSame(200, $status);
        self::assertSame('infinite', $r['rewards']['items'][0]['kind']);
        self::assertSame([], $this->api('GET', "/puzzles/$code/ranking", token: $t)[1]['entries']);
    }

    public function testPuzzleNeverLeaksItsSolution(): void
    {
        $t = $this->guest();
        [$status, $data] = $this->api('POST', '/infinite/puzzles', ['mode' => 'debug', 'family' => 'route'], $t);
        self::assertSame(201, $status, json_encode($data));
        $p = $data['puzzle'];
        self::assertArrayNotHasKey('reference', $p);
        self::assertArrayNotHasKey('seed', $p);
        self::assertNotEmpty($p['definition']['starter']);
        self::assertNotEquals($this->reference($p['slug']), $p['definition']['starter']);
        self::assertSame(422, $this->api('POST', "/puzzles/{$p['slug']}/completions", ['program' => $p['definition']['starter']], $t)[0]);
        self::assertSame(200, $this->api('POST', "/puzzles/{$p['slug']}/completions", ['program' => $this->reference($p['slug'])], $t)[0]);
        self::assertSame(1, (int) $this->db->fetchOne("SELECT COUNT(*) FROM player_activity WHERE FIND_IN_SET('debug', tags)"));
    }

    public function testConceptsNotLearnedAreLocked(): void
    {
        $t = $this->guest();
        self::assertSame(403, $this->api('POST', '/infinite/puzzles', ['mode' => 'training', 'family' => 'drones'], $t)[0]);
        self::assertSame(403, $this->api('POST', '/infinite/puzzles', ['mode' => 'autonomy'], $t)[0]);
        self::assertSame(422, $this->api('POST', '/infinite/puzzles', ['mode' => 'nope'], $t)[0]);
        [, $o] = $this->api('GET', '/infinite', token: $t);
        self::assertSame(['route'], array_column(array_filter($o['families'], static fn ($f) => $f['learned']), 'id'));
    }

    public function testInfiniteXpIsCappedPerDay(): void
    {
        $t = $this->guest();
        $this->db->executeStatement("INSERT INTO xp_event (user_id, kind, dedupe_key, amount, created_at) SELECT id, 'infinite', 'x', 290, NOW() FROM `user`");
        $gains = [];
        for ($i = 0; $i < 2; ++$i) {
            $code = $this->api('POST', '/infinite/puzzles', ['family' => 'route', 'difficulty' => 3], $t)[1]['puzzle']['slug'];
            $gains[] = $this->api('POST', "/puzzles/$code/completions", ['program' => $this->reference($code)], $t)[1]['rewards']['xp']['gained'];
        }
        self::assertSame([10, 0], $gains);
    }

    public function testSurvivalOnlyAdvancesAfterAValidatedSuccess(): void
    {
        $t = $this->guest();
        [, $run] = $this->api('POST', '/infinite/survival', token: $t);
        $code = $run['puzzle']['slug'];
        self::assertSame(0, $this->api('POST', '/infinite/survival/next', token: $t)[1]['score'], 'pas réussie : on reste sur place');
        self::assertSame($code, $this->api('POST', '/infinite/survival', token: $t)[1]['puzzle']['slug'], 'reprise de la série');
        $this->api('POST', "/puzzles/$code/completions", ['program' => $this->reference($code)], $t);
        [, $next] = $this->api('POST', '/infinite/survival/next', token: $t);
        self::assertSame(1, $next['score']);
        self::assertNotSame($code, $next['puzzle']['slug']);
        [, $end] = $this->api('DELETE', '/infinite/survival', token: $t);
        self::assertSame([1, 1, false], [$end['score'], $end['best'], $end['active']]);
    }

    public function testDisabledModeAnswers404(): void
    {
        $t = $this->guest();
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('infinite', 0)");
        self::assertSame(404, $this->api('GET', '/infinite', token: $t)[0]);
        self::assertFalse($this->api('GET', '/config')[1]['features']['infinite']);
    }
}
