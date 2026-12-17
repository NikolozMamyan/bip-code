<?php

namespace App\Tests\Api;

use App\Service\InsightService;
use App\Tests\ApiTestCase;
use Symfony\Component\Uid\Uuid;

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
        self::assertSame(['mode' => 'adventure', 'opened' => 0, 'players' => 1, 'wins' => 1, 'again' => 0, 'registered' => 0], $data['modes'][0]);
        self::assertSame(1, $data['retention'][0]['size']);
        self::assertSame(['eligible' => 0, 'returned' => 0], $data['retention'][0]['days'][1], 'arrivé aujourd\'hui : trop tôt');
    }

    public function testFunnelsBySourceAndMode(): void
    {
        $visit = fn (string $source, ?string $token = null) => $this->api('POST', '/track', ['visitorId' => Uuid::v4()->toRfc4122(), 'source' => $source], $token);
        $visit('tiktok');
        $player = $this->guest();
        $visit('tiktok', $player);
        $this->api('POST', '/events', ['sessionId' => Uuid::v4()->toRfc4122(), 'events' => array_map(static fn (string $m) => ['id' => Uuid::v4()->toRfc4122(), 'name' => 'level_started', 'mode' => $m, 'ref' => 'x'], ['adventure', 'lab', 'arena'])], $player);
        $this->win($player, 'tuto-pas', 'move:4');
        // Arrivé il y a dix jours, déjà revenu au huitième
        $this->db->executeStatement('UPDATE `user` SET created_at = DATE_SUB(NOW(), INTERVAL 10 DAY)');
        $admin = $this->guest();
        $visit('tiktok', $admin);
        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');

        [$status, $data] = $this->api('GET', '/admin/insights', token: $admin);
        self::assertSame(200, $status, json_encode($data));
        self::assertSame([['source' => 'tiktok', 'visitors' => 2, 'players' => 1, 'won' => 1, 'tutorial' => 0, 'registered' => 0, 'daily' => 0, 'world1' => 0, 'adventure' => 0, 'eligible7' => 1, 'back7' => 1]], $data['sources']);
        $modes = array_column($data['modes'], null, 'mode');
        self::assertSame([1, 1], [$modes['adventure']['opened'], $modes['adventure']['players']]);
        self::assertSame([1, 0], [$modes['lab']['opened'], $modes['lab']['players']]);
        self::assertSame(1, $modes['level']['opened'], 'un duel');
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
