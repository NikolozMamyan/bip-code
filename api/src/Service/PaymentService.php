<?php

namespace App\Service;

use App\Entity\Entitlement;
use App\Entity\User;
use App\Exception\ApiException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Uid\Uuid;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * Achats par Stripe. Un droit ne vient jamais du navigateur : on relit toujours l'état du paiement chez Stripe,
 * si bien qu'un message reçu deux fois, en retard ou dans le désordre donne le même résultat.
 */
final class PaymentService
{
    private const SOURCE = 'stripe';
    /** Images de la page de paiement : Stripe les charge lui-même, il faut donc l'adresse publique, même en local. */
    private const IMAGES = 'https://playbipcode.com/';

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly StripeClient $stripe,
        private readonly GameCatalog $catalog,
        private readonly FeatureFlags $flags,
        private readonly EventLog $events,
        private readonly TranslatorInterface $translator,
        #[Autowire('%env(APP_PUBLIC_URL)%')] private readonly string $publicUrl,
        /** Stripe vend à notre place et gère TVA et remboursements (« Managed Payments »), si le compte y a droit. */
        #[Autowire('%env(bool:STRIPE_MANAGED)%')] private readonly bool $managed,
    ) {}

    public function onSale(): bool
    {
        return $this->flags->isOn('payments') && $this->stripe->isReady();
    }

    public function isTest(): bool
    {
        return $this->stripe->isTest();
    }

    /** Abonnement ou achat du joueur, le plus utile à montrer d'abord ; null s'il n'a rien acheté d'actif. */
    public function subscription(User $user): ?Entitlement
    {
        foreach ($this->purchases($user) as $e) {
            if ($e->getPlan() === 'family' && $e->isActive()) {
                return $e;
            }
        }

        return null;
    }

    /**
     * Un invité peut acheter : son droit suit sa progression quand il crée un compte ou se connecte.
     *
     * @return string adresse de la page de paiement de Stripe
     */
    public function checkout(User $user, string $offerId, string $locale): string
    {
        $this->requireSale();
        $offer = $this->offer($offerId);
        if ($offer === null || !$offer['price']) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        foreach ($this->em->getRepository(Entitlement::class)->findBy(['user' => $user, 'plan' => $offer['plan']]) as $e) {
            if ($e->isActive()) {
                throw new ApiException(409, 'already_owned', 'error.already_owned');
            }
        }
        $meta = ['user' => (string) $user->getUuid(), 'offer' => $offerId];
        $recurring = $offer['period'] !== 'once';
        $params = [
            'mode' => $recurring ? 'subscription' : 'payment',
            'locale' => $locale,
            'client_reference_id' => $meta['user'],
            'metadata' => $meta,
            'success_url' => $this->url('offers/{CHECKOUT_SESSION_ID}'),
            'cancel_url' => $this->url('offers'),
            // Page de paiement aux couleurs du jeu, quel que soit le réglage du compte Stripe
            'branding_settings' => [
                'display_name' => 'Bip·Code',
                'icon' => ['type' => 'url', 'url' => self::IMAGES.'icon-512.png'],
                'background_color' => '#1A1744',
                'button_color' => '#B6F36B',
                'font_family' => 'nunito',
                'border_style' => 'pill',
            ],
            'custom_text' => ['submit' => ['message' => $this->translator->trans($recurring ? 'payment.note_family' : 'payment.note_once', locale: $locale)]],
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => strtolower($offer['currency']),
                    'unit_amount' => $offer['price'],
                    'tax_behavior' => 'inclusive',
                    'product_data' => [
                        'name' => 'Bip·Code · '.GameCatalog::texts($offer, $locale)['name'],
                        'description' => implode(' · ', GameCatalog::texts($offer, $locale)['items']),
                        'images' => [self::IMAGES.'og/offre-'.($recurring ? 'famille' : 'fondateur').'.png'],
                        'tax_code' => $offer['taxCode'],
                    ],
                ] + ($recurring ? ['recurring' => ['interval' => $offer['period']]] : []),
            ]],
        ];
        if ($recurring) {
            $params['subscription_data'] = ['metadata' => $meta];
        }
        if ($customer = $this->customer($user)) {
            $params['customer'] = $customer;
        }
        if ($this->managed) {
            $params['managed_payments'] = ['enabled' => 'true'];
        } else {
            // La carte et c'est tout (Apple Pay et Google Pay compris) ; Managed Payments choisit lui-même
            $params['payment_method_types'] = ['card'];
        }
        $session = $this->stripe->request('POST', 'checkout/sessions', $params);
        $this->events->log('checkout_started', $user, null, $offerId, null, $offer['price']);

        return $session['url'];
    }

    /** Retour de la page de paiement : même vérification que le webhook, sans l'attendre. */
    public function confirm(User $user, string $sessionId): void
    {
        if (!preg_match('/^cs_\w{10,200}$/', $sessionId) || !$this->stripe->isReady()) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        $session = $this->stripe->request('GET', "checkout/sessions/$sessionId");
        if (($session['metadata']['user'] ?? null) !== (string) $user->getUuid()) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        $this->session($session);
    }

    /** Retour de cette page : relit les abonnements en cours, sans attendre le webhook. */
    public function refresh(User $user): void
    {
        foreach ($this->purchases($user) as $e) {
            if ($e->isSubscription() && $e->isRunning()) {
                $this->sync($e->getReference());
            }
        }
    }

    /** @return string page de Stripe pour résilier, changer de carte ou retrouver ses factures */
    public function portal(User $user, string $locale): string
    {
        $customer = $this->customer($user) ?? throw new ApiException(404, 'not_found', 'error.not_found');

        return $this->stripe->request('POST', 'billing_portal/sessions', ['customer' => $customer, 'locale' => $locale, 'return_url' => $this->url('offers/portal')])['url'];
    }

    /** @return bool false si l'appel ne vient pas de Stripe */
    public function webhook(string $payload, string $signature): bool
    {
        $event = $this->stripe->event($payload, $signature);
        if ($event === null) {
            return false;
        }
        $object = $event['data']['object'] ?? [];
        match ($event['type'] ?? '') {
            'checkout.session.completed', 'checkout.session.async_payment_succeeded' => $this->session($object),
            'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
            'customer.subscription.paused', 'customer.subscription.resumed' => $this->ours($object) ? $this->sync($object['id']) : null,
            'charge.refunded' => ($object['refunded'] ?? false) ? $this->refunded((string) ($object['payment_intent'] ?? '')) : null,
            default => null,
        };

        return true;
    }

    /** Avant la suppression d'un compte : plus aucun prélèvement. Si Stripe ne répond pas, la suppression s'arrête là. */
    public function cancelAll(User $user): void
    {
        foreach ($this->purchases($user) as $e) {
            if ($e->isSubscription() && $e->isRunning()) {
                try {
                    $this->stripe->request('DELETE', 'subscriptions/'.$e->getReference());
                } catch (ApiException $error) {
                    if ($error->errorCode !== 'payment_missing') {
                        throw $error;
                    }
                }
                $e->stop(new \DateTimeImmutable());
            }
        }
    }

    private function session(array $session): void
    {
        if (!$this->ours($session)) {
            return;
        }
        if (($session['mode'] ?? '') === 'subscription') {
            if (!empty($session['subscription'])) {
                $this->sync($session['subscription']);
            }

            return;
        }
        $user = $this->user($session);
        $reference = $session['payment_intent'] ?? null;
        $offer = $this->offer($session['metadata']['offer'] ?? '');
        if ($user === null || $offer === null || !$reference || ($session['payment_status'] ?? '') === 'unpaid' || $this->byReference($reference) !== null) {
            return;
        }
        // Un remboursement déjà fait ne redonne pas le droit
        $charge = $this->stripe->request('GET', "payment_intents/$reference", ['expand' => ['latest_charge']])['latest_charge'] ?? null;
        $e = new Entitlement($user, $offer['plan'], self::SOURCE);
        $e->pay($offer['id'], $reference, $session['customer'] ?? null);
        if ($charge['refunded'] ?? false) {
            $e->stop(new \DateTimeImmutable());
        }
        $this->em->persist($e);
        $this->em->flush();
        $this->events->log('purchase_completed', $user, null, $offer['id'], null, $session['amount_total'] ?? null);
    }

    /** Recopie l'état d'un abonnement, relu chez Stripe. */
    private function sync(string $id): void
    {
        $s = $this->stripe->request('GET', "subscriptions/$id");
        $e = $this->byReference($id);
        // L'invité qui a payé a pu rejoindre un compte depuis : le droit connu passe avant le joueur noté chez Stripe
        $user = $e?->getUser() ?? $this->user($s);
        $offer = $this->offer($s['metadata']['offer'] ?? '');
        if ($user === null || $offer === null) {
            return;
        }
        $status = $s['status'] ?? '';
        $new = $e === null;
        if ($new) {
            if (!\in_array($status, ['active', 'trialing'], true)) {
                return;
            }
            $e = new Entitlement($user, $offer['plan'], self::SOURCE);
            $e->pay($offer['id'], $id, $s['customer'] ?? null);
            $this->em->persist($e);
        }
        $was = $e->isCancelled();
        $item = $s['items']['data'][0] ?? [];
        $end = $item['current_period_end'] ?? null;
        $cancelAt = $s['cancel_at'] ?? null;
        if (\in_array($status, ['active', 'trialing'], true) && $end !== null) {
            $e->renew(self::at($cancelAt !== null ? min($cancelAt, $end) : $end), $cancelAt !== null || ($s['cancel_at_period_end'] ?? false));
        } elseif ($status === 'past_due' && isset($item['current_period_start'])) {
            // Prélèvement refusé : payé jusqu'au début de cette période, avec le délai de grâce
            $e->renew(self::at($item['current_period_start']), false);
        } else {
            $e->stop(self::at($s['ended_at'] ?? time()));
        }
        $this->em->flush();
        if ($new) {
            $this->events->log('subscription_started', $user, null, $offer['id'], null, $offer['price']);
        }
        if (!$was && $e->isCancelled()) {
            $this->events->log('subscription_cancelled', $user, null, $offer['id']);
        }
    }

    private function refunded(string $reference): void
    {
        $e = $reference !== '' ? $this->byReference($reference) : null;
        if ($e !== null) {
            $e->stop(new \DateTimeImmutable());
            $this->em->flush();
        }
    }

    /** Le compte Stripe peut servir à d'autres sites : seuls nos paiements portent un joueur. */
    private function ours(array $object): bool
    {
        return isset($object['metadata']['user'], $object['metadata']['offer']);
    }

    private function user(array $object): ?User
    {
        $uuid = $object['metadata']['user'] ?? '';

        return Uuid::isValid($uuid) ? $this->em->getRepository(User::class)->findOneBy(['uuid' => Uuid::fromString($uuid)]) : null;
    }

    private function offer(string $id): ?array
    {
        return array_column($this->catalog->get('offers')['offers'], null, 'id')[$id] ?? null;
    }

    private function byReference(string $reference): ?Entitlement
    {
        return $this->em->getRepository(Entitlement::class)->findOneBy(['reference' => $reference]);
    }

    /** @return Entitlement[] les plus récents d'abord */
    private function purchases(User $user): array
    {
        return $this->em->getRepository(Entitlement::class)->findBy(['user' => $user, 'source' => self::SOURCE], ['id' => 'DESC']);
    }

    private function customer(User $user): ?string
    {
        foreach ($this->purchases($user) as $e) {
            if ($e->getCustomer() !== null) {
                return $e->getCustomer();
            }
        }

        return null;
    }

    private function requireSale(): void
    {
        $this->flags->require('payments');
        if (!$this->stripe->isReady()) {
            throw new ApiException(404, 'feature_disabled', 'error.feature_disabled');
        }
    }

    private function url(string $hash): string
    {
        return rtrim($this->publicUrl, '/').'/#'.$hash;
    }

    private static function at(int $timestamp): \DateTimeImmutable
    {
        return (new \DateTimeImmutable("@$timestamp"))->setTimezone(new \DateTimeZone(date_default_timezone_get()));
    }
}
