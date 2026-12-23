<?php

namespace App\Tests\Api;

use App\Service\StripeClient;
use App\Tests\ApiTestCase;
use App\Tests\FakeStripe;

/** Offres et paiements : un droit ne s'ouvre et ne se ferme que d'après Stripe, une seule fois par achat. */
final class PaymentTest extends ApiTestCase
{
    private FakeStripe $stripe;
    private string $token;
    private string $uuid;

    protected function setUp(): void
    {
        parent::setUp();
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('payments', 1), ('parents', 1)");
        $this->stripe = static::getContainer()->get(StripeClient::class);
        $this->token = $this->guest();
        $this->uuid = $this->api('GET', '/me', token: $this->token)[1]['user']['id'];
        $this->db->executeStatement('UPDATE `user` SET guest = 0');
    }

    private function hook(string $type, array $object, ?int $at = null, string $secret = 'fake'): int
    {
        static::getContainer()->get('services_resetter')->reset();
        $payload = json_encode(['type' => $type, 'data' => ['object' => $object]]);
        $at ??= time();
        $this->client->request('POST', '/api/stripe/webhook', server: ['HTTP_STRIPE_SIGNATURE' => "t=$at,v0=x,v1=".hash_hmac('sha256', "$at.$payload", $secret)], content: $payload);

        return $this->client->getResponse()->getStatusCode();
    }

    private function sub(string $status, int $start, int $end, array $more = []): array
    {
        return $this->stripe->objects['subscriptions/sub_1'] = $more + [
            'id' => 'sub_1', 'status' => $status, 'customer' => 'cus_1', 'metadata' => ['user' => $this->uuid, 'offer' => 'family_yearly'],
            'items' => ['data' => [['current_period_start' => $start, 'current_period_end' => $end]]], 'cancel_at_period_end' => false, 'cancel_at' => null,
        ];
    }

    private function offers(): array
    {
        return $this->api('GET', '/offers', token: $this->token)[1];
    }

    public function testCheckoutOpensInOneStep(): void
    {
        self::assertTrue($this->offers()['onSale']);
        self::assertSame(404, $this->api('POST', '/offers/free/checkout', token: $this->token)[0]);
        self::assertSame([], $this->stripe->calls);

        self::assertSame(200, $this->api('POST', '/offers/family_yearly/checkout', token: $this->token)[0]);
        $sent = $this->stripe->calls[0][2];
        self::assertSame(['subscription', 3999, 'year', $this->uuid], [$sent['mode'], $sent['line_items'][0]['price_data']['unit_amount'], $sent['line_items'][0]['price_data']['recurring']['interval'], $sent['subscription_data']['metadata']['user']]);
        self::assertSame('Bip·Code', $sent['branding_settings']['display_name']);
        self::assertFileExists(__DIR__.'/../../../web/public'.parse_url($sent['line_items'][0]['price_data']['product_data']['images'][0], \PHP_URL_PATH));
        self::assertStringNotContainsString('@', json_encode($sent), 'l\'adresse du joueur ne part pas');
        self::assertSame(['free'], $this->offers()['plans'], 'ouvrir la page ne donne rien');

        $this->db->executeStatement("DELETE FROM feature_flag WHERE name = 'payments'");
        self::assertSame(404, $this->api('POST', '/offers/founder/checkout', token: $this->token)[0]);
    }

    public function testOnlySignedRecentMessagesCount(): void
    {
        $s = $this->sub('active', time(), time() + 86400);
        self::assertSame(400, $this->hook('customer.subscription.created', $s, secret: 'autre'));
        self::assertSame(400, $this->hook('customer.subscription.created', $s, time() - 3600));
        self::assertSame(['free'], $this->offers()['plans']);
        // Paiement d'un autre site du même compte Stripe
        self::assertSame(204, $this->hook('customer.subscription.created', ['id' => 'sub_autre']));
        self::assertSame([], $this->stripe->calls);
    }

    public function testSubscriptionLife(): void
    {
        $now = time();
        $s = $this->sub('active', $now, $now + 30 * 86400);
        self::assertSame(204, $this->hook('customer.subscription.created', $s));
        self::assertSame(204, $this->hook('checkout.session.completed', ['mode' => 'subscription', 'subscription' => 'sub_1', 'metadata' => $s['metadata']]));
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM entitlement'), 'deux messages, un seul droit');
        self::assertSame(1, (int) $this->db->fetchOne("SELECT COUNT(*) FROM game_event WHERE name = 'subscription_started'"));
        $o = $this->offers();
        self::assertSame([['free', 'family'], 'family_yearly', false], [$o['plans'], $o['subscription']['offer'], $o['subscription']['cancelled']]);
        self::assertSame(409, $this->api('POST', '/offers/family_monthly/checkout', token: $this->token)[0]);
        self::assertSame(200, $this->api('POST', '/offers/portal', token: $this->token)[0]);

        // Retour du portail : la résiliation se voit sans attendre le webhook
        $this->sub('active', $now, $now + 30 * 86400, ['cancel_at' => $now + 30 * 86400]);
        self::assertTrue($this->api('POST', '/offers/confirm', ['session' => 'portal'], $this->token)[1]['subscription']['cancelled']);

        // Prélèvement refusé : sept jours de grâce, puis fermé
        $this->hook('customer.subscription.updated', $this->sub('past_due', $now - 2 * 86400, $now + 28 * 86400));
        self::assertContains('family', $this->offers()['plans']);
        $this->hook('customer.subscription.updated', $this->sub('past_due', $now - 8 * 86400, $now + 22 * 86400));
        self::assertSame(['free'], $this->offers()['plans']);

        // Payé, puis résilié : ouvert jusqu'à la fin de la période
        $this->hook('customer.subscription.updated', $this->sub('active', $now, $now + 30 * 86400, ['cancel_at_period_end' => true]));
        $o = $this->offers();
        self::assertSame([true, true], [\in_array('family', $o['plans'], true), $o['subscription']['cancelled']]);
        $this->hook('customer.subscription.deleted', $this->sub('canceled', $now, $now + 30 * 86400, ['ended_at' => $now - 5]));
        self::assertSame(['free'], $this->offers()['plans']);
        self::assertSame(204, $this->hook('customer.subscription.updated', ['id' => 'sub_1', 'status' => 'active', 'metadata' => $s['metadata']]), 'message en retard');
        self::assertSame(['free'], $this->offers()['plans'], 'l\'état relu chez Stripe fait foi');
    }

    public function testAGuestKeepsThePurchaseInTheirAccount(): void
    {
        [$status] = $this->api('POST', '/auth/register', ['email' => 'mia@example.test', 'password' => 'Fusee-2026-bleue', 'displayName' => 'Mia']);
        self::assertSame(201, $status);
        $guest = $this->guest();
        $this->uuid = $this->api('GET', '/me', token: $guest)[1]['user']['id'];
        self::assertSame(200, $this->api('POST', '/offers/family_yearly/checkout', token: $guest)[0], 'sans compte');
        $now = time();
        $this->hook('customer.subscription.created', $this->sub('active', $now, $now + 86400));
        [$status, $d] = $this->api('POST', '/auth/login', ['email' => 'mia@example.test', 'password' => 'Fusee-2026-bleue'], $guest);
        self::assertSame(200, $status, json_encode($d));
        $this->token = $d['tokens']['accessToken'];
        self::assertContains('family', $this->offers()['plans']);
        // Stripe connaît toujours l'ancien invité : le renouvellement va quand même au compte
        $this->hook('customer.subscription.updated', $this->sub('active', $now + 86400, $now + 40 * 86400));
        self::assertGreaterThan(date('Y-m-d', $now + 30 * 86400), $this->offers()['subscription']['endsAt']);
    }

    public function testFounderOnceThenRefunded(): void
    {
        $id = 'cs_test_abcdefghij';
        $session = ['mode' => 'payment', 'payment_status' => 'unpaid', 'payment_intent' => 'pi_1', 'customer' => null, 'amount_total' => 999, 'metadata' => ['user' => $this->uuid, 'offer' => 'founder']];
        $this->stripe->objects["checkout/sessions/$id"] = $session;
        $this->stripe->objects['payment_intents/pi_1'] = ['latest_charge' => ['refunded' => false]];
        self::assertSame(['free'], $this->api('POST', '/offers/confirm', ['session' => $id], $this->token)[1]['plans'], 'pas encore payé');
        self::assertSame(404, $this->api('POST', '/offers/confirm', ['session' => $id], $this->guest())[0], 'le paiement d\'un autre');
        self::assertNotContains('founder', array_column($this->api('GET', '/ship', token: $this->token)[1]['items'], 'id'));

        $session['payment_status'] = 'paid';
        $this->stripe->objects["checkout/sessions/$id"] = $session;
        self::assertContains('founder', $this->api('POST', '/offers/confirm', ['session' => $id], $this->token)[1]['plans']);
        $this->hook('checkout.session.completed', $session);
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM entitlement'));
        self::assertCount(1, $this->offers()['founders']);
        self::assertSame(200, $this->api('PUT', '/ship', ['layout' => ['skin' => 'founder']], $this->token)[0]);

        $this->hook('charge.refunded', ['refunded' => true, 'payment_intent' => 'pi_1']);
        self::assertSame(['free'], $this->offers()['plans']);
        self::assertSame([], $this->offers()['founders']);
    }

    public function testDeletingTheAccountStopsTheSubscriptionFirst(): void
    {
        $this->hook('customer.subscription.created', $this->sub('active', time(), time() + 86400));
        $this->db->executeStatement('UPDATE `user` SET guest = 1');
        $this->stripe->down = true;
        self::assertSame(502, $this->api('DELETE', '/me', token: $this->token)[0]);
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM `user`'), 'pas de compte supprimé qui paie encore');
        $this->stripe->down = false;
        $this->stripe->objects['subscriptions/sub_1']['status'] = 'canceled';
        self::assertSame(204, $this->api('DELETE', '/me', token: $this->token)[0]);
        self::assertSame(['DELETE', 'subscriptions/sub_1', []], end($this->stripe->calls));
    }

    public function testFamilyFollowsChildrenWhoAgreed(): void
    {
        $code = $this->api('POST', '/family/code', token: $this->token)[1]['code'];
        $lou = $this->guest();
        $this->win($lou, 'tuto-pas', 'move:4');
        self::assertSame(404, $this->api('POST', '/family/join', ['code' => 'AAAAAAAA', 'alias' => 'Lou'], $lou)[0]);
        [$status, $seen] = $this->api('POST', '/family/join', ['code' => strtolower($code), 'alias' => 'Lou'], $lou);
        self::assertSame(200, $status, json_encode($seen));
        self::assertCount(1, $seen['followedBy']);
        self::assertSame([], $seen['children'], 'un enfant ne voit pas les autres');

        $tom = $this->guest();
        self::assertSame(409, $this->api('POST', '/family/join', ['code' => $code, 'alias' => 'Tom'], $tom)[0], 'un enfant dans l\'offre gratuite');
        $f = $this->api('GET', '/family', token: $this->token)[1];
        self::assertSame(['Lou', 1, 3, null], [$f['children'][0]['name'], $f['children'][0]['missions'], $f['children'][0]['stars'], $f['children'][0]['detail']]);

        $this->hook('customer.subscription.created', $this->sub('active', time(), time() + 86400));
        self::assertSame(200, $this->api('POST', '/family/join', ['code' => $code, 'alias' => 'Tom'], $tom)[0]);
        $f = $this->api('GET', '/family', token: $this->token)[1];
        self::assertCount(2, $f['children']);
        self::assertSame([7, true, 1, 'tuto-pas'], [\count($f['children'][0]['detail']['days']), $f['children'][0]['detail']['days'][6]['played'], $f['children'][0]['detail']['newMissions'], $f['children'][0]['detail']['lastMission']]);

        $id = $f['children'][0]['id'];
        self::assertSame(404, $this->api('DELETE', "/family/members/$id", token: $tom)[0]);
        self::assertSame([], $this->api('DELETE', "/family/members/$id", token: $lou)[1]['followedBy']);
        self::assertNotSame($code, $this->api('POST', '/family/code', token: $this->token)[1]['code']);
        self::assertCount(1, $this->api('GET', '/family', token: $this->token)[1]['children']);
    }
}
