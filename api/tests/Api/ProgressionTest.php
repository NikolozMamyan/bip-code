<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

final class ProgressionTest extends ApiTestCase
{
    public function testRewardsAreGivenOnlyOnce(): void
    {
        $t = $this->guest();
        $first = $this->win($t, 'tuto-pas', 'move:4');
        self::assertSame(100, $first['rewards']['xp']['gained']);
        self::assertSame(2, $first['rewards']['xp']['level']);
        self::assertTrue($first['rewards']['xp']['levelUp']);
        self::assertContains('first_win', $first['newBadges']);
        self::assertSame(1, $first['rewards']['streak']['current']);

        $again = $this->win($t, 'tuto-pas', 'move:4');
        self::assertSame(0, $again['rewards']['xp']['gained']);
        self::assertFalse($again['firstCompletion']);
        [, $p] = $this->api('GET', '/me/profile', token: $t);
        self::assertSame(100, $p['stats']['xp']['total']);
        self::assertSame(3, $p['stats']['stars']);
    }

    public function testBetterScoreAddsMissingStarsAndARecord(): void
    {
        $t = $this->guest();
        self::assertSame(1, $this->win($t, 'tuto-pas', 'move:1 move:1 move:1 move:1')['stars']);
        $r = $this->win($t, 'tuto-pas', 'move:4');
        self::assertSame(50, $r['rewards']['xp']['gained'], '2 étoiles (40) + record (10)');
        self::assertSame(0, $this->win($t, 'tuto-pas', 'move:1 move:3')['rewards']['xp']['gained'], 'un moins bon score ne rapporte rien');
    }

    public function testPlayerLevelIsNeverLowerThanBefore(): void
    {
        $xp = static::getContainer()->get(\App\Service\XpService::class);
        for ($missions = 0; $missions <= 24; ++$missions) {
            for ($stars = $missions; $stars <= 3 * $missions; ++$stars) {
                self::assertGreaterThanOrEqual(1 + intdiv($stars, 3), $xp->playerLevel(40 * $missions + 20 * $stars));
            }
        }
        self::assertGreaterThan(60, $xp->playerLevel(20000), 'pas de plafond');
    }

    public function testInvalidOrLockedCompletionsGiveNothing(): void
    {
        $t = $this->guest();
        self::assertSame(422, $this->api('POST', '/levels/tuto-pas/completions', ['program' => self::blocks('move:2')], $t)[0]);
        self::assertSame(403, $this->api('POST', '/levels/w1-quai/completions', ['program' => self::blocks('move:2')], $t)[0]);
        self::assertSame(422, $this->api('POST', '/levels/tuto-pas/completions', ['program' => self::blocks('jump')], $t)[0]);
        self::assertSame(401, $this->api('POST', '/levels/tuto-pas/completions', ['program' => self::blocks('move:4')])[0]);
        self::assertSame(0, (int) $this->db->fetchOne('SELECT COUNT(*) FROM xp_event'));
    }

    public function testBadgesStayAcquiredWhenLevelsAreAdded(): void
    {
        $t = $this->guest();
        $this->win($t, 'tuto-pas', 'move:4');
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT id, 'stars_all', NOW() FROM `user`");
        [, $p] = $this->api('GET', '/me/profile', token: $t);
        $badge = array_values(array_filter($p['badges'], static fn ($b) => $b['id'] === 'stars_all'))[0];
        self::assertTrue($badge['earned']);
        $rainbow = array_values(array_filter($p['avatars'], static fn ($a) => $a['id'] === 'rainbow'))[0];
        self::assertTrue($rainbow['unlocked']);
        self::assertSame(200, $this->api('PATCH', '/me', ['avatar' => 'rainbow'], $t)[0]);
        self::assertSame(403, $this->api('PATCH', '/me', ['avatar' => 'ninja'], $t)[0]);
        // Les teintes suivent leur costume
        self::assertSame(403, $this->api('PATCH', '/me', ['avatar' => 'ninja-blue'], $t)[0]);
        self::assertSame(403, $this->api('PATCH', '/me', ['avatar' => 'cat-nope'], $t)[0]);
        self::assertSame(200, $this->api('PATCH', '/me', ['avatar' => 'cat-tabby'], $t)[0]);
    }

    public function testGuestProgressSurvivesRegistrationAndMerge(): void
    {
        $a = $this->guest();
        $this->win($a, 'tuto-pas', 'move:1 move:3');
        [$status] = $this->api('POST', '/auth/register', ['email' => 'joueur@example.test', 'password' => 'motdepasse1', 'displayName' => 'Joueur'], $a);
        self::assertContains($status, [200, 201]);
        [, $infinite] = $this->api('POST', '/infinite/puzzles', ['mode' => 'classic', 'family' => 'route'], $a);
        $code = $infinite['puzzle']['slug'];
        $reference = $this->reference($code);
        $this->api('POST', "/puzzles/$code/completions", ['program' => [...\array_slice($reference, 0, -1), ['k' => 'move', 'n' => 1], ['k' => 'move', 'n' => 9]]], $a);

        $b = $this->guest();
        $this->win($b, 'tuto-pas', 'move:4');
        $this->win($b, 'tuto-virage', 'move:4 left move:2');
        self::assertSame(200, $this->api('POST', "/puzzles/$code/completions", ['program' => $reference], $b)[0]);
        [$status, $data] = $this->api('POST', '/auth/login', ['email' => 'joueur@example.test', 'password' => 'motdepasse1'], $b);
        self::assertSame(200, $status);
        self::assertSame(2, $data['mergedLevels']);
        $t = $data['tokens']['accessToken'];
        [, $p] = $this->api('GET', '/me/profile', token: $t);
        self::assertSame(6, $p['stats']['stars']);
        // Niveau commun compté une seule fois : 2 × 100, plus les puzzles
        self::assertSame(200, (int) $this->db->fetchOne("SELECT SUM(amount) FROM xp_event WHERE kind = 'adventure'"));
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM `user`'));
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM puzzle_result'));
        [, $shown] = $this->api('GET', "/puzzles/$code", token: $t);
        self::assertSame($shown['puzzle']['optimalBlocks'], $shown['puzzle']['result']['blocks'], 'le meilleur des deux scores est gardé');
    }

    public function testReviewUsesRealHistory(): void
    {
        $token = $this->guest();
        self::assertSame(['items' => [], 'next' => null, 'done' => 0], $this->api('GET', '/me/review', token: $token)[1]);
        $this->win($token, 'tuto-pas', 'move:4');
        [$status, $r] = $this->api('GET', '/me/review', token: $token);
        self::assertSame(200, $status);
        self::assertSame([], $r['items']);
        self::assertSame(1, $r['done']);

        // Dix jours plus tard, après des indices
        $this->db->executeStatement('UPDATE level_progress SET updated_at = updated_at - INTERVAL 10 DAY, stars = 2');
        $this->api('POST', '/events', ['sessionId' => '11111111-1111-4111-8111-111111111111', 'events' => [
            ['id' => '22222222-2222-4222-8222-222222222222', 'name' => 'hint_used', 'mode' => 'adventure', 'ref' => 'tuto-pas', 'value' => 2],
        ]], $token);
        $r = $this->api('GET', '/me/review', token: $token)[1];
        self::assertSame('tuto-pas', $r['items'][0]['level']);
        self::assertSame([['id' => 'hints', 'n' => 2]], $r['items'][0]['reasons']);

        // Les événements d'une autre personne ne comptent pas
        self::assertSame([], $this->api('GET', '/me/review', token: $this->guest())[1]['items']);
        self::assertSame(401, $this->api('GET', '/me/review')[0]);

        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('review', 0)");
        self::assertSame(404, $this->api('GET', '/me/review', token: $token)[0]);
    }

    public function testEveryWorldTellsAStory(): void
    {
        $catalog = json_decode(file_get_contents(__DIR__.'/../../content/catalog/worlds.json'), true);
        foreach ($catalog['worlds'] as $w) {
            foreach (['fr', 'en'] as $lang) {
                self::assertNotEmpty($w['part']);
                self::assertNotEmpty($w['i18n'][$lang]['partName'], $w['id']);
                self::assertCount(2, $w['i18n'][$lang]['story'], $w['id']);
                self::assertCount(3, $w['i18n'][$lang]['finds'], $w['id']);
            }
        }
        self::assertCount(2, $this->api('GET', '/config')[1]['worlds'][0]['story']);
    }

    public function testConfigListsWorldsInOrder(): void
    {
        [$status, $c] = $this->api('GET', '/config');
        self::assertSame(200, $status);
        self::assertSame(['tutorial', 'world1', 'world2'], \array_slice(array_column($c['worlds'], 'id'), 0, 3));
        self::assertSame(8, $c['worlds'][0]['missions']);
        self::assertSame('Tutoriel', $c['worlds'][0]['name']);
        self::assertArrayNotHasKey('i18n', $c['worlds'][0]);
    }

    public function testEventsAreValidatedAndDeduplicated(): void
    {
        $event = ['id' => '0193d0a0-0000-7000-8000-000000000001', 'name' => 'level_started', 'mode' => 'adventure', 'ref' => 'tuto-pas'];
        $body = ['sessionId' => '0193d0a0-0000-7000-8000-000000000002', 'events' => [$event]];
        self::assertSame(204, $this->api('POST', '/events', $body)[0]);
        self::assertSame(204, $this->api('POST', '/events', $body)[0]);
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM game_event'));
        $body['events'][0]['name'] = 'purchase_completed';
        self::assertSame(422, $this->api('POST', '/events', $body)[0], 'un événement serveur ne peut pas venir du client');
    }
}
