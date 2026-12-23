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
        self::assertSame(422, $this->api('PATCH', '/admin/flags/inconnu', ['enabled' => true], $t)[0]);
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
    public function testMissionBoardListsPlayersAndTries(): void
    {
        $stuck = $this->guest();
        $event = static fn (string $name, string $ref) => ['id' => Uuid::v4()->toRfc4122(), 'name' => $name, 'mode' => 'adventure', 'ref' => $ref];
        $this->api('POST', '/events', ['sessionId' => Uuid::v4()->toRfc4122(), 'events' => [
            $event('level_started', 'tuto-virage'), $event('program_executed', 'tuto-virage'), $event('program_failed', 'tuto-virage'),
            $event('program_executed', 'tuto-virage'), $event('program_failed', 'tuto-virage'), $event('program_executed', 'tuto-virage'),
        ]], $stuck);
        $winner = $this->guest();
        $this->win($winner, 'tuto-pas', 'move:4');
        $admin = $this->guest();
        $this->win($admin, 'tuto-pas', 'move:4');
        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');

        [$status, $data] = $this->api('GET', '/admin/missions', token: $admin);
        self::assertSame(200, $status, json_encode($data));
        self::assertSame(['tutorial', 'world1'], [$data['tracks'][0]['track'], $data['tracks'][1]['track']], 'ordre du catalogue');
        $levels = array_column($data['tracks'][0]['levels'], null, 'slug');
        self::assertCount(8, $levels);
        self::assertSame([0, 1], [$levels['tuto-pas']['playing'], $levels['tuto-pas']['won']], 'l\'admin n\'est pas compté');
        self::assertSame([true, 3], [$levels['tuto-pas']['players'][0]['won'], $levels['tuto-pas']['players'][0]['stars']]);
        self::assertSame([1, 0], [$levels['tuto-virage']['playing'], $levels['tuto-virage']['won']]);
        self::assertSame([3, 2, false], [$levels['tuto-virage']['players'][0]['runs'], $levels['tuto-virage']['players'][0]['fails'], $levels['tuto-virage']['players'][0]['registered']]);
        self::assertTrue($levels['tuto-saut']['guide']);
    }

    public function testGuideCanBeSwitchedOffPerMission(): void
    {
        $t = $this->guest();
        self::assertSame(403, $this->api('PATCH', '/admin/missions/tuto-saut/guide', ['enabled' => false], $t)[0]);
        $this->db->executeStatement('UPDATE `user` SET admin = 1');
        $guide = function () use ($t): ?array {
            $levels = array_column($this->api('GET', '/levels?track=tutorial', token: $t)[1]['levels'], null, 'slug');

            return $levels['tuto-saut']['content']['guide'] ?? null;
        };
        self::assertNotNull($guide());

        [$status, $data] = $this->api('PATCH', '/admin/missions/tuto-saut/guide', ['enabled' => false], $t);
        self::assertSame([200, ['slug' => 'tuto-saut', 'guide' => false]], [$status, $data]);
        self::assertNull($guide(), 'les joueurs ne reçoivent plus la main guide');
        self::assertSame(['guide', 'tuto-saut', 'off'], [$this->db->fetchOne('SELECT action FROM admin_action ORDER BY id DESC'), $this->db->fetchOne('SELECT target FROM admin_action ORDER BY id DESC'), $this->db->fetchOne('SELECT detail FROM admin_action ORDER BY id DESC')]);

        // Recharger les niveaux garde le réglage
        $this->command(['command' => 'app:content:load']);
        self::assertNull($guide());
        $this->api('PATCH', '/admin/missions/tuto-saut/guide', ['enabled' => true], $t);
        self::assertNotNull($guide());

        self::assertSame(422, $this->api('PATCH', '/admin/missions/w1-coeur/guide', ['enabled' => false], $t)[0], 'mission sans main guide');
        self::assertSame(422, $this->api('PATCH', '/admin/missions/tuto-saut/guide', ['enabled' => 'non'], $t)[0]);
        self::assertSame(404, $this->api('PATCH', '/admin/missions/inconnue/guide', ['enabled' => true], $t)[0]);
    }
    public function testLevelListIsRevalidatedSoAGuideSwitchShowsAtOnce(): void
    {
        $t = $this->guest();
        $this->db->executeStatement('UPDATE `user` SET admin = 1');
        $get = function (?string $etag = null): array {
            $this->client->request('GET', '/api/levels?track=tutorial', server: $etag === null ? [] : ['HTTP_IF_NONE_MATCH' => $etag]);
            $r = $this->client->getResponse();

            return [$r->getStatusCode(), $r->getEtag(), $r->headers->get('Cache-Control')];
        };
        [$status, $etag, $cache] = $get();
        self::assertSame(200, $status);
        self::assertStringContainsString('no-cache', (string) $cache);
        self::assertSame(304, $get($etag)[0], 'rien de changé');
        self::assertSame(304, $get(substr((string) $etag, 0, -1).'-gzip"')[0], 'ETag modifié par la compression d\'Apache');

        $this->api('PATCH', '/admin/missions/tuto-saut/guide', ['enabled' => false], $t);
        self::assertSame(200, $get($etag)[0], 'guide coupé : la liste change tout de suite');
    }

    public function testVisitorsCanBeSortedAndBotsAreNotCounted(): void
    {
        $track = function (array $body, ?string $token = null): string {
            $id = Uuid::v4()->toRfc4122();
            self::assertSame(204, $this->api('POST', '/track', ['visitorId' => $id] + $body, $token)[0]);

            return $id;
        };
        $player = $this->guest();
        $track(['source' => 'tiktok', 'human' => true]);
        $bot = $track(['human' => false]);
        $track(['source' => 'reddit', 'human' => true], $player);
        $track([]);
        $admin = $this->guest();
        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');
        $track(['source' => 'chez-moi', 'human' => true], $admin);
        $this->client->request('POST', '/api/track', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_USER_AGENT' => 'Mozilla/5.0 (compatible; Googlebot/2.1)'], content: json_encode(['visitorId' => Uuid::v4()->toRfc4122()]));
        self::assertSame(5, (int) $this->db->fetchOne('SELECT COUNT(*) FROM visit'), 'robot déclaré : jamais enregistré');

        $stats = fn (): array => $this->api('GET', '/admin/stats', token: $admin)[1];
        $row = fn (string $source): array => array_values(array_filter($stats()['visitors'], static fn (array $v) => $v['source'] === $source))[0];
        $data = $stats();
        self::assertSame([3, 3, 1], [$data['totals']['visitors'], $data['online'], $data['oldBots']]);
        self::assertSame(['me', true, true], [$row('chez-moi')['state'], $row('chez-moi')['admin'], $row('chez-moi')['online']]);

        // Anciens robots, puis un geste : recompté tout seul
        self::assertSame(['count' => 1], $this->api('POST', '/admin/visits/bots', token: $admin)[1]);
        self::assertSame(2, $stats()['totals']['visitors']);
        self::assertSame(204, $this->api('POST', '/track/ping', ['visitorId' => $bot, 'human' => true])[0]);
        self::assertSame(3, $stats()['totals']['visitors']);

        // « C'est moi » suit le compte sur un autre appareil et sort aussi des statistiques de jeu
        $this->win($player, 'tuto-pas', 'move:4');
        $insights = fn (): array => $this->api('GET', '/admin/insights', token: $admin)[1];
        self::assertSame(1, $insights()['modes'][0]['players']);
        $id = $row('reddit')['id'];
        self::assertSame(200, $this->api('PATCH', "/admin/visits/$id", ['mark' => 'me'], $admin)[0]);
        $track(['source' => 'telephone', 'human' => true], $player);
        self::assertSame(['me', 'me', 2], [$row('reddit')['state'], $row('telephone')['state'], $stats()['totals']['visitors']]);
        self::assertSame([], $insights()['modes']);
        $this->api('PATCH', "/admin/visits/$id", ['mark' => null], $admin);
        self::assertSame([null, null], [$row('reddit')['state'], $row('telephone')['state']]);

        // Retirer ne supprime pas le compte
        $this->api('PATCH', "/admin/visits/$id", ['mark' => 'hidden'], $admin);
        self::assertSame(['hidden', 3], [$row('reddit')['state'], $stats()['totals']['visitors']]);
        self::assertSame(200, $this->api('GET', '/me', token: $player)[0]);

        self::assertSame(422, $this->api('PATCH', "/admin/visits/$id", ['mark' => 'x'], $admin)[0]);
        self::assertSame(404, $this->api('PATCH', '/admin/visits/999999999', ['mark' => 'me'], $admin)[0]);
        self::assertSame(403, $this->api('PATCH', "/admin/visits/$id", ['mark' => 'me'], $player)[0]);

        // Plus en ligne après quelques minutes ; un robot pas revu depuis 30 jours disparaît, lui seul
        $this->db->executeStatement('UPDATE visit SET last_seen_at = DATE_SUB(NOW(), INTERVAL 40 DAY)');
        self::assertSame(0, $stats()['online']);
        $before = (int) $this->db->fetchOne('SELECT COUNT(*) FROM visit');
        $this->command(['command' => 'app:game:purge']);
        self::assertSame($before - 1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM visit'));
    }
}
