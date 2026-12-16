<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

/** Vaisseau, labo, certificats publics, offres et événement du mois. */
final class PersonalTest extends ApiTestCase
{
    public function testShipOnlyShowsEarnedItems(): void
    {
        $t = $this->guest();
        self::assertSame(404, $this->api('GET', '/ship', token: $t)[0], 'caché par défaut');
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('home', 1)");
        [$status, $ship] = $this->api('GET', '/ship', token: $t);
        self::assertSame(200, $status, json_encode($ship));
        self::assertSame([], $ship['layout']);
        $open = array_column(array_filter($ship['items'], static fn (array $i) => $i['unlocked']), 'id');
        self::assertSame(['plant', 'lamp', 'earth'], $open);

        self::assertSame(['floor' => 'plant'], $this->api('PUT', '/ship', ['layout' => ['floor' => 'plant']], $t)[1]['layout']);
        foreach ([['floor' => 'train'], ['wall' => 'plant'], ['floor' => 3], ['attic' => 'plant'], 'x'] as $bad) {
            self::assertSame(422, $this->api('PUT', '/ship', ['layout' => $bad], $t)[0], json_encode($bad));
        }
        self::assertSame(['floor' => 'plant'], $this->api('GET', '/ship', token: $t)[1]['layout'], 'un refus ne change rien');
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
