<?php

namespace App\Tests\Api;

use App\Service\DuelService;
use App\Tests\ApiTestCase;

final class ArenaTest extends ApiTestCase
{
    private const LEVEL = [
        'name' => 'Mon couloir', 'map' => ['....E', '  c  '], 'start' => [0, 0], 'dir' => 0, 'traps' => [], 'palette' => ['move', 'left', 'right'],
    ];

    private function duel(string $token): string
    {
        $this->win($token, 'tuto-pas', 'move:4');
        [$status, $d] = $this->api('POST', '/duels', ['missions' => [['level' => 'tuto-pas']]], $token);
        self::assertSame(201, $status, json_encode($d));

        return $d['code'];
    }

    public function testDuelFromLinkToSolutions(): void
    {
        [$a, $b, $c] = [$this->guest(), $this->guest(), $this->guest()];
        self::assertSame(422, $this->api('POST', '/duels', ['missions' => [['level' => 'tuto-pas']]], $a)[0], 'pas encore réussie');
        $code = $this->duel($a);

        [, $d] = $this->api('GET', "/duels/$code", token: $b);
        self::assertFalse($d['joined']);
        self::assertStringNotContainsString('program', json_encode($d));
        self::assertStringNotContainsString('reference', json_encode($d));
        $mission = $d['puzzles'][0]['code'];
        $this->api('POST', "/duels/$code/join", token: $b);
        self::assertSame(403, $this->api('POST', "/duels/$code/solutions/$mission", token: $b)[0], 'solutions cachées avant la réussite');
        self::assertSame(404, $this->api('POST', "/duels/$code/solutions/$mission", token: $c)[0], 'pas inscrit');

        $long = self::blocks('move:1 move:1 move:1 move:1');
        [$status, $r] = $this->api('POST', "/puzzles/$mission/completions", ['program' => $long], $b);
        self::assertSame(200, $status, json_encode($r));
        self::assertSame(20, $r['rewards']['xp']['gained']);
        [, $d] = $this->api('GET', "/duels/$code", token: $b);
        self::assertSame([[1, 1, false], [2, 4, true]], array_map(static fn (array $p) => [$p['rank'], $p['blocks'], $p['me']], $d['players']));

        [$status, $s] = $this->api('POST', "/duels/$code/solutions/$mission", token: $b);
        self::assertSame(200, $status);
        self::assertSame([1, 4], array_column($s['solutions'], 'blocks'));
        // Recopier la solution améliore son record personnel, pas son classement
        $this->api('POST', "/puzzles/$mission/completions", ['program' => $s['solutions'][0]['program']], $b);
        self::assertSame(4, $this->api('GET', "/duels/$code", token: $b)[1]['players'][1]['blocks']);

        $history = $this->api('GET', '/duels', token: $a)[1]['duels'];
        self::assertSame([1, 2, 2, true], [$history[0]['rank'], $history[0]['players'], $history[0]['finished'], $history[0]['mine']]);
        self::assertSame(0, $this->api('POST', "/puzzles/$mission/completions", ['program' => $long], $a)[1]['rewards']['xp']['gained'], 'sa propre mission');
    }

    public function testDailyCannotBecomeADuel(): void
    {
        $t = $this->guest();
        $code = $this->api('GET', '/daily', token: $t)[1]['challenges'][0]['code'];
        $this->api('POST', "/puzzles/$code/completions", ['program' => $this->reference($code)], $t);
        self::assertSame(422, $this->api('POST', '/duels', ['missions' => [['puzzle' => $code]]], $t)[0]);
        foreach ([[], 'x', [['level' => 3]], array_fill(0, 6, ['level' => 'tuto-pas'])] as $bad) {
            self::assertSame(422, $this->api('POST', '/duels', ['missions' => $bad], $t)[0]);
        }
    }

    public function testTournamentRanksSolvedThenBlocksThenCost(): void
    {
        $r = DuelService::rank([
            ['id' => 'a', 'solved' => 1, 'blocks' => 2, 'cost' => 5], ['id' => 'b', 'solved' => 2, 'blocks' => 9, 'cost' => 9],
            ['id' => 'c', 'solved' => 1, 'blocks' => 2, 'cost' => 5], ['id' => 'd', 'solved' => 1, 'blocks' => 2, 'cost' => 4], ['id' => 'e', 'solved' => 0, 'blocks' => 0, 'cost' => 0],
        ]);
        self::assertSame([['b', 1], ['d', 2], ['a', 3], ['c', 3], ['e', null]], array_map(static fn (array $x) => [$x['id'], $x['rank']], $r));
    }

    public function testFriendsNeedBothSides(): void
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        $this->win($a, 'tuto-pas', 'move:4');
        $codeB = $this->api('GET', '/friends', token: $b)[1]['code'];
        self::assertSame(404, $this->api('POST', '/friends', ['code' => 'ZZZZZZ'], $a)[0]);
        self::assertSame(404, $this->api('POST', '/friends', ['code' => $this->api('GET', '/friends', token: $a)[1]['code']], $a)[0], 'soi-même');
        [, $f] = $this->api('POST', '/friends', ['code' => $codeB], $a);
        self::assertSame([[], 1], [$f['friends'], $f['sent']]);
        self::assertSame([], $this->api('GET', '/rankings/stars?friends=1', token: $b)[1]['entries']);
        $id = $this->api('GET', '/friends', token: $b)[1]['received'][0]['id'];
        self::assertSame(404, $this->api('POST', "/friends/$id/accept", token: $a)[0], 'on n\'accepte pas sa propre demande');
        self::assertCount(1, $this->api('POST', "/friends/$id/accept", token: $b)[1]['friends']);
        foreach (['stars' => 3, 'weekly' => 100, 'perfect' => 1] as $board => $score) {
            self::assertSame($score, $this->api('GET', "/rankings/$board?friends=1", token: $b)[1]['entries'][0]['score'], $board);
        }
        self::assertSame(200, $this->api('GET', '/rankings/infinite', token: $b)[0]);
        self::assertSame(404, $this->api('GET', '/rankings/nope', token: $b)[0]);
        self::assertSame(204, $this->api('DELETE', "/friends/$id", token: $b)[0]);
        self::assertSame([], $this->api('GET', '/friends', token: $a)[1]['friends']);
    }

    public function testDuelSurvivesSigningUpAndMerging(): void
    {
        $guest = $this->guest();
        $code = $this->duel($guest);
        $account = ['email' => 'duel@example.test', 'password' => bin2hex(random_bytes(8))];
        self::assertSame(201, $this->api('POST', '/auth/register', $account + ['displayName' => 'Ami'])[0]);
        [$status, $data] = $this->api('POST', '/auth/login', $account, $guest);
        self::assertSame(200, $status, json_encode($data));
        [, $d] = $this->api('GET', "/duels/$code", token: $data['tokens']['accessToken']);
        self::assertTrue($d['mine']);
        self::assertSame(1, $d['players'][0]['rank']);
    }

    public function testCreationMustBeSolvedAndModerated(): void
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        $ok = self::LEVEL + ['program' => self::blocks('move:2 right move:1 left left move:1 right move:2')];
        self::assertSame(422, $this->api('POST', '/creations', ['program' => self::blocks('move:4')] + $ok, $a)[0], 'cristal oublié');
        foreach ([['map' => ['....', '  c  ']], ['map' => ['.....', '  c  ']], ['map' => ['EE...', '  c  ']], ['map' => ['..T.E', '  c  ']], ['start' => [1, 1]], ['start' => [9, 9]], ['traps' => [[0, 0]]], ['palette' => ['zap']], ['name' => 'http://x.fr'], ['name' => '<b>a</b>']] as $bad) {
            self::assertSame(422, $this->api('POST', '/creations', $bad + $ok, $a)[0], json_encode($bad));
        }
        [$status, $c] = $this->api('POST', '/creations', $ok, $a);
        self::assertSame(201, $status, json_encode($c));
        $code = $c['code'];

        [, $p] = $this->api('GET', "/puzzles/$code", token: $b);
        self::assertSame('Mon couloir', $p['puzzle']['content']['name']);
        self::assertNull($p['puzzle']['result']);
        self::assertSame([], $this->api('GET', '/creations/library', token: $b)[1]['creations']);
        self::assertSame(404, $this->api('PATCH', "/creations/$code", ['library' => true], $b)[0]);
        self::assertSame(403, $this->api('PATCH', "/creations/$code", ['library' => true], $a)[0], 'invité');
        $this->db->executeStatement('UPDATE `user` SET guest = 0');
        self::assertSame('pending', $this->api('PATCH', "/creations/$code", ['library' => true], $a)[1]['status']);
        self::assertSame([], $this->api('GET', '/creations/library', token: $b)[1]['creations'], 'pas encore validée');
        self::assertSame(403, $this->api('PATCH', "/admin/creations/$code", ['status' => 'public'], $a)[0]);

        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');
        self::assertSame(200, $this->api('PATCH', "/admin/creations/$code", ['status' => 'public'], $b)[0]);
        self::assertSame([$code], array_column($this->api('GET', '/creations/library', token: $a)[1]['creations'], 'code'));
        self::assertSame(204, $this->api('POST', "/puzzles/$code/report", ['reason' => 'name'], $b)[0]);
        self::assertSame(1, $this->api('GET', '/admin/creations', token: $b)[1]['creations'][0]['reports']);
        $this->api('PATCH', "/admin/creations/$code", ['status' => 'hidden'], $b);
        self::assertSame(404, $this->api('GET', "/puzzles/$code", token: $b)[0]);
        self::assertSame(404, $this->api('PATCH', "/creations/$code", ['library' => true], $a)[0], 'une création retirée ne revient pas');
    }
}
