<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

/** Vaisseau, labo, certificats publics, offres et événement du mois. */
final class PersonalTest extends ApiTestCase
{
    public function testShipOnlyShowsEarnedItems(): void
    {
        $t = $this->guest();
        [$status, $ship] = $this->api('GET', '/ship', token: $t);
        self::assertSame(200, $status, json_encode($ship));
        self::assertSame([], $ship['layout']);
        $open = array_column(array_filter($ship['items'], static fn (array $i) => $i['unlocked']), 'id');
        self::assertSame(['scout', 'saucer', 'flame'], $open);

        self::assertSame(['skin' => 'saucer'], $this->api('PUT', '/ship', ['layout' => ['skin' => 'saucer']], $t)[1]['layout']);
        foreach ([['skin' => 'shark'], ['trail' => 'saucer'], ['skin' => 3], ['attic' => 'saucer'], 'x'] as $bad) {
            self::assertSame(422, $this->api('PUT', '/ship', ['layout' => $bad], $t)[0], json_encode($bad));
        }
        self::assertSame(['skin' => 'saucer'], $this->api('GET', '/ship', token: $t)[1]['layout'], 'un refus ne change rien');

        // Anciennes décorations : gardées en base, plus montrées
        $this->db->executeStatement("UPDATE ship_layout SET items = '{\"floor\":\"plant\",\"skin\":\"saucer\"}'");
        self::assertSame(['skin' => 'scout', 'trail' => 'flame'], $this->api('PUT', '/ship', ['layout' => ['skin' => 'scout', 'trail' => 'flame']], $t)[1]['layout']);
        self::assertSame('plant', json_decode($this->db->fetchOne('SELECT items FROM ship_layout'), true)['floor']);

        // Un monde terminé offre son skin
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT id, 'station', '2026-12-01 10:00:00' FROM `user`");
        self::assertSame('shark', $this->api('PUT', '/ship', ['layout' => ['skin' => 'shark']], $t)[1]['layout']['skin']);

        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('home', 0)");
        self::assertSame(404, $this->api('GET', '/ship', token: $t)[0], 'interrupteur éteint');
    }

    public function testCrystalsAreEarnedByPlayingAndSpentInTheShop(): void
    {
        $t = $this->guest();
        $ship = fn (string $token): array => $this->api('GET', '/ship', token: $token)[1];
        $buy = fn (string $item, string $token): array => $this->api('POST', '/ship/purchases', ['item' => $item], $token);
        self::assertSame(0, $ship($t)['crystals']);
        self::assertSame(422, $buy('heart', $t)[0], 'pas assez');
        foreach (['shark', 'nope', 'scout', 3] as $bad) {
            self::assertSame(404, $this->api('POST', '/ship/purchases', ['item' => $bad], $t)[0], (string) $bad);
        }

        // 3 étoiles = 15 cristaux, une seule fois
        self::assertSame(15, $this->win($t, 'tuto-pas', 'move:4')['rewards']['crystals']);
        self::assertSame(0, $this->win($t, 'tuto-pas', 'move:4')['rewards']['crystals']);
        self::assertSame(15, $ship($t)['crystals']);

        $give = function (string $kind, string $key): void {
            $this->db->executeStatement("INSERT INTO xp_event (user_id, kind, dedupe_key, amount, created_at) SELECT MAX(id), ?, ?, 1, NOW() FROM `user`", [$kind, $key]);
        };
        $give('daily', 'daily:2026-12-01:beginner');
        $give('expedition', 'expedition:2026-W49');
        $give('infinite', 'puzzle:x');
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT MAX(id), b, NOW() FROM `user`, (SELECT 'station' AS b UNION SELECT 'loops') x GROUP BY b");
        self::assertSame(105, $ship($t)['crystals'], '15 + 10 + 30 + 50 ; Infinite et les autres badges ne rapportent rien');

        self::assertSame(422, $this->api('PUT', '/ship', ['layout' => ['trail' => 'heart']], $t)[0], 'pas encore acheté');
        [$status, $data] = $buy('heart', $t);
        self::assertSame([200, 5], [$status, $data['crystals']]);
        self::assertSame([200, 5], [$buy('heart', $t)[0], $ship($t)['crystals']], 'déjà acheté : gratuit');
        self::assertSame('heart', $this->api('PUT', '/ship', ['layout' => ['trail' => 'heart']], $t)[1]['layout']['trail']);
        self::assertSame(422, $buy('note', $t)[0]);

        // Le compte, puis un invité avec les mêmes gains et un autre achat : tout est gardé, sans dette
        self::assertContains($this->api('POST', '/auth/register', ['email' => 'cristal@example.test', 'password' => 'motdepasse1', 'displayName' => 'Cristal'], $t)[0], [200, 201]);
        $guest = $this->guest();
        $this->win($guest, 'tuto-pas', 'move:4');
        $give('daily', 'daily:2026-12-01:beginner');
        $give('expedition', 'expedition:2026-W49');
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT MAX(id), 'station', NOW() FROM `user`");
        self::assertSame(200, $buy('note', $guest)[0]);
        $merged = $this->api('POST', '/auth/login', ['email' => 'cristal@example.test', 'password' => 'motdepasse1'], $guest)[1]['tokens']['accessToken'];
        self::assertSame(0, $ship($merged)['crystals']);
        self::assertSame(['heart', 'note'], $this->db->fetchFirstColumn('SELECT item FROM shop_purchase ORDER BY item'));
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT MAX(id), 'foundry', NOW() FROM `user`");
        self::assertSame(50, $ship($merged)['crystals'], 'les gains suivants comptent tout de suite');
    }

    public function testFinishingAWorldGivesCrystals(): void
    {
        $t = $this->guest();
        $this->db->executeStatement("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, completions, best_program, first_completed_at, updated_at) SELECT u.id, l.id, 1, 9, 1, '[]', NOW(), NOW() FROM `user` u, level l WHERE l.track = 'tutorial' AND l.slug <> 'tuto-pas'");
        self::assertSame(65, $this->win($t, 'tuto-pas', 'move:4')['rewards']['crystals'], '3 étoiles et le monde');
    }

    public function testProjectsArePrivateAndChecked(): void
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        [$status, $p] = $this->api('POST', '/projects', ['name' => 'Ma danse', 'terrain' => 'room'], $a);
        self::assertSame(201, $status, json_encode($p));
        $program = [['k' => 'func', 'body' => [['k' => 'move', 'n' => 2]]], ['k' => 'call']];
        self::assertSame($program, $this->api('PATCH', "/projects/{$p['code']}", ['program' => $program], $a)[1]['program']);
        self::assertSame(404, $this->api('PATCH', "/projects/{$p['code']}", ['program' => $program], $b)[0]);
        self::assertSame(404, $this->api('DELETE', "/projects/{$p['code']}", token: $b)[0]);
        self::assertSame([], $this->api('GET', '/projects', token: $b)[1]['projects']);
        self::assertSame(422, $this->api('PATCH', "/projects/{$p['code']}", ['program' => [['k' => 'exec']]], $a)[0]);
        self::assertSame(422, $this->api('POST', '/projects', ['name' => 'http://x.fr', 'terrain' => 'room'], $a)[0]);
        self::assertSame(422, $this->api('POST', '/projects', ['name' => 'Ma danse', 'terrain' => 'moon'], $a)[0]);
        self::assertSame(204, $this->api('DELETE', "/projects/{$p['code']}", token: $a)[0]);
    }

    public function testCertificateIsPublicOnlyWhileShared(): void
    {
        $t = $this->guest();
        self::assertSame(404, $this->api('PUT', '/me/certificates/sequence', token: $t)[0], 'pas encore gagné');
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT id, 'sequence', '2026-12-01 10:00:00' FROM `user`");
        $code = $this->api('PUT', '/me/certificates/sequence', token: $t)[1]['shared']['sequence'];
        self::assertSame($code, $this->api('PUT', '/me/certificates/sequence', token: $t)[1]['shared']['sequence'], 'le lien ne change pas');
        self::assertSame(404, $this->api('PUT', '/me/certificates/first_win', token: $t)[0], 'une étape n\'a pas de certificat');

        [$status, $c] = $this->api('GET', "/certificates/$code");
        self::assertSame(200, $status);
        self::assertEqualsCanonicalizing(['code', 'badge', 'player', 'earnedAt', 'stars', 'maxStars'], array_keys($c));
        self::assertSame(204, $this->api('DELETE', '/me/certificates/sequence', token: $t)[0]);
        self::assertSame(404, $this->api('GET', "/certificates/$code")[0]);
    }

    public function testNothingIsOnSale(): void
    {
        $t = $this->guest();
        self::assertSame(404, $this->api('GET', '/offers', token: $t)[0], 'éteint par défaut');
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('founder_interest', 1)");
        [, $o] = $this->api('GET', '/offers', token: $t);
        self::assertSame([false, ['free'], false], [$o['onSale'], $o['plans'], $o['interested']]);
        self::assertSame(403, $this->api('PUT', '/offers/founder/interest', token: $t)[0], 'compte inscrit seulement');
        $this->db->executeStatement('UPDATE `user` SET guest = 0');
        $this->api('PUT', '/offers/founder/interest', token: $t);
        $this->api('PUT', '/offers/founder/interest', token: $t);
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM premium_interest'));
        $this->api('DELETE', '/offers/founder/interest', token: $t);
        self::assertFalse($this->api('GET', '/offers', token: $t)[1]['interested']);
        self::assertSame(0, (int) $this->db->fetchOne('SELECT COUNT(*) FROM entitlement'));
    }

    public function testMonthlyEventPaysOnce(): void
    {
        $t = $this->guest();
        $month = (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->format('Y-m');
        $text = ['name' => 'Grand ménage', 'story' => 'On range le vaisseau.'];
        $event = ['goal' => 2, 'reward' => 200, 'texts' => ['fr' => $text, 'en' => $text]];
        self::assertSame(403, $this->api('PUT', "/admin/events/$month", $event, $t)[0]);
        self::assertNull($this->api('GET', '/me/progression', token: $t)[1]['monthly']);

        $this->db->executeStatement('UPDATE `user` SET admin = 1');
        self::assertSame(422, $this->api('PUT', "/admin/events/$month", ['goal' => 0] + $event, $t)[0]);
        self::assertSame(422, $this->api('PUT', "/admin/events/$month", ['texts' => ['fr' => $text]] + $event, $t)[0], 'les deux langues');
        self::assertCount(1, $this->api('PUT', "/admin/events/$month", $event, $t)[1]['events']);
        $this->db->executeStatement('UPDATE `user` SET admin = 0');

        self::assertSame(100, $this->win($t, 'tuto-pas', 'move:4')['rewards']['xp']['gained']);
        $m = $this->api('GET', '/me/progression', token: $t)[1]['monthly'];
        self::assertSame(['Grand ménage', 1, 2], [$m['name'], $m['current'], $m['target']]);
        $two = $this->win($t, 'tuto-virage', 'move:4 left move:2')['rewards'];
        self::assertContains(['kind' => 'monthly', 'amount' => 200], $two['items']);
        self::assertSame([], array_filter($this->win($t, 'tuto-virage', 'move:4 left move:2')['rewards']['items'], static fn (array $i) => $i['kind'] === 'monthly'));
    }
}
