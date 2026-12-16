<?php

namespace App\Tests\Api;

use App\Service\InsightService;
use App\Tests\ApiTestCase;

final class AdminTest extends ApiTestCase
{
    public function testPlayersCannotReachAdmin(): void
    {
        $t = $this->guest();
        foreach (['/admin/insights', '/admin/flags', '/admin/stats'] as $path) {
            self::assertSame(403, $this->api('GET', $path, token: $t)[0], $path);
            self::assertSame(401, $this->api('GET', $path)[0], $path);
        }
        self::assertSame(403, $this->api('PATCH', '/admin/flags/daily', ['enabled' => false], $t)[0]);
    }

    public function testFlagsAreLoggedAndUnfinishedModesStayOff(): void
    {
        $t = $this->guest();
        $this->db->executeStatement('UPDATE `user` SET admin = 1');
        [$status, $data] = $this->api('PATCH', '/admin/flags/infinite', ['enabled' => false], $t);
        self::assertSame(200, $status);
        self::assertSame(['infinite', 'off'], [$data['log'][0]['target'], $data['log'][0]['detail']]);
        self::assertSame(404, $this->api('GET', '/infinite', token: $t)[0]);
        self::assertSame(422, $this->api('PATCH', '/admin/flags/payments', ['enabled' => true], $t)[0]);
        self::assertSame(422, $this->api('PATCH', '/admin/flags/daily', ['enabled' => 'yes'], $t)[0]);
    }

    public function testMissionStatsExcludeAdmins(): void
    {
        $t = $this->guest();
        $this->win($t, 'tuto-pas', 'move:4');
        $admin = $this->guest();
        $this->win($admin, 'tuto-pas', 'move:4');
        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');
        [$status, $data] = $this->api('GET', '/admin/insights', token: $admin);
        self::assertSame(200, $status, json_encode($data));
        self::assertSame(1, $data['missions'][0]['completed']);
        self::assertSame(['mode' => 'adventure', 'players' => 1, 'wins' => 1], $data['modes'][0]);
        self::assertSame(1, $data['retention'][0]['size']);
        self::assertSame(['eligible' => 0, 'returned' => 0], $data['retention'][0]['days'][1], 'arrivé aujourd\'hui : trop tôt');
    }

    public function testCohortsSeparateTooEarlyFromZero(): void
    {
        $users = [1 => '2026-12-07', 2 => '2026-12-08', 3 => '2026-12-15'];
        $active = [1 => ['2026-12-07' => true, '2026-12-08' => true, '2026-12-14' => true], 2 => ['2026-12-10' => true]];
        $c = InsightService::cohorts($users, $active, new \DateTimeImmutable('2026-12-16'));
        self::assertSame(['2026-12-14', '2026-12-07'], array_column($c, 'week'));
        self::assertSame(['eligible' => 0, 'returned' => 0], $c[0]['days'][1], 'le jour 1 (aujourd\'hui) n\'est pas fini');
        self::assertSame(['eligible' => 2, 'returned' => 1], $c[1]['days'][1]);
        self::assertSame(['eligible' => 2, 'returned' => 0], $c[1]['days'][3]);
        self::assertSame(['eligible' => 2, 'returned' => 1], $c[1]['days'][7]);
        self::assertSame(0, $c[1]['days'][14]['eligible']);
    }

    public function testPurgeKeepsEverythingThatCounts(): void
    {
        $t = $this->guest();
        $this->api('GET', '/daily', token: $t);
        $won = $this->api('POST', '/infinite/puzzles', ['family' => 'route'], $t)[1]['puzzle']['slug'];
        $this->api('POST', "/puzzles/$won/completions", ['program' => $this->reference($won)], $t);
        $this->api('POST', '/infinite/puzzles', ['family' => 'route'], $t);
        $this->api('POST', '/infinite/survival', token: $t);
        $this->db->executeStatement("UPDATE puzzle SET created_at = '2026-01-01'");
        $this->command(['command' => 'app:game:purge']);
        self::assertSame(5, (int) $this->db->fetchOne('SELECT COUNT(*) FROM puzzle'), '3 défis + 1 réussie + 1 série');
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM puzzle_result'));
    }
}
