<?php

namespace App\Service;

use App\Exception\ApiException;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Appels à l'API de Stripe. La carte se saisit sur la page de Stripe : aucune donnée bancaire ne passe ici.
 * Clés dans .env.local seulement (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET). Sans clé, rien n'est en vente.
 */
class StripeClient
{
    /** Version figée : les réponses gardent la même forme même si le compte Stripe change de version. */
    private const VERSION = '2025-03-31.basil';
    /** Âge maximal d'un appel du webhook, en secondes. */
    private const TOLERANCE = 300;

    public function __construct(
        #[Autowire('%env(STRIPE_SECRET_KEY)%')] private readonly string $key,
        #[Autowire('%env(STRIPE_WEBHOOK_SECRET)%')] private readonly string $webhookSecret,
        private readonly LoggerInterface $logger,
    ) {}

    public function isReady(): bool
    {
        return $this->key !== '';
    }

    public function isTest(): bool
    {
        return !str_contains($this->key, '_live_');
    }

    /** @return array réponse de Stripe ; lève une erreur 502 si l'appel échoue */
    public function request(string $method, string $path, array $params = []): array
    {
        $query = http_build_query($params);
        $curl = curl_init('https://api.stripe.com/v1/'.$path.($method === 'GET' && $query !== '' ? "?$query" : ''));
        curl_setopt_array($curl, [
            \CURLOPT_CUSTOMREQUEST => $method,
            \CURLOPT_RETURNTRANSFER => true,
            \CURLOPT_CONNECTTIMEOUT => 5,
            \CURLOPT_TIMEOUT => 20,
            \CURLOPT_HTTPHEADER => ['Authorization: Bearer '.$this->key, 'Stripe-Version: '.self::VERSION],
        ] + ($method === 'POST' ? [\CURLOPT_POSTFIELDS => $query] : []));
        $body = curl_exec($curl);
        $status = (int) curl_getinfo($curl, \CURLINFO_RESPONSE_CODE);
        $data = \is_string($body) ? json_decode($body, true) : null;
        if ($status < 200 || $status >= 300 || !\is_array($data)) {
            // Jamais la clé ni les paramètres dans le journal
            $this->logger->error('Stripe : appel refusé', ['method' => $method, 'path' => $path, 'status' => $status, 'code' => $data['error']['code'] ?? null, 'message' => $data['error']['message'] ?? curl_error($curl)]);
            throw new ApiException(502, ($data['error']['code'] ?? '') === 'resource_missing' ? 'payment_missing' : 'payment_unavailable', 'error.payment_unavailable');
        }

        return $data;
    }

    /** Événement du webhook, ou null si la signature n'est pas celle de Stripe ou date de plus de cinq minutes. */
    public function event(string $payload, string $header): ?array
    {
        if ($this->webhookSecret === '') {
            return null;
        }
        $time = '';
        $signatures = [];
        foreach (explode(',', $header) as $part) {
            [$name, $value] = explode('=', trim($part), 2) + [1 => ''];
            if ($name === 't') {
                $time = $value;
            } elseif ($name === 'v1') {
                $signatures[] = $value;
            }
        }
        if (!ctype_digit($time) || abs(time() - (int) $time) > self::TOLERANCE) {
            return null;
        }
        $expected = hash_hmac('sha256', "$time.$payload", $this->webhookSecret);
        foreach ($signatures as $signature) {
            if (hash_equals($expected, $signature)) {
                $event = json_decode($payload, true);

                return \is_array($event) ? $event : null;
            }
        }

        return null;
    }
}
