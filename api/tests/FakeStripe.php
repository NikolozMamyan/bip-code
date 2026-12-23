<?php

namespace App\Tests;

use App\Exception\ApiException;
use App\Service\StripeClient;

/** Stripe imité : les objets sont posés par le test, les appels sont gardés pour être vérifiés. */
final class FakeStripe extends StripeClient
{
    /** @var array<string, array> réponses des GET, par chemin */
    public array $objects = [];
    /** @var list<array{0: string, 1: string, 2: array}> */
    public array $calls = [];
    public bool $down = false;

    public function request(string $method, string $path, array $params = []): array
    {
        $this->calls[] = [$method, $path, $params];
        if ($this->down) {
            throw new ApiException(502, 'payment_unavailable', 'error.payment_unavailable');
        }
        if ($method === 'POST') {
            return ['url' => "https://stripe.test/$path"];
        }

        return $this->objects[$path] ?? throw new ApiException(502, 'payment_missing', 'error.payment_unavailable');
    }
}
