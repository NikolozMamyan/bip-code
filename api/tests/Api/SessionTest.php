<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

final class SessionTest extends ApiTestCase
{
    private function refresh(string $token): array
    {
        return $this->api('POST', '/auth/refresh', ['refreshToken' => $token]);
    }

    public function testLostAnswerDoesNotLoseTheGuest(): void
    {
        $first = $this->api('POST', '/auth/guest', [])[1]['tokens'];
        self::assertSame(200, $this->refresh($first['refreshToken'])[0]); // réponse jamais reçue
        [$status, $again] = $this->refresh($first['refreshToken']);
        self::assertSame(200, $status, 'l\'ancien jeton marche tant que le nouveau n\'a pas servi');
        self::assertSame(200, $this->refresh($first['refreshToken'])[0], 'même deux fois de suite');
        self::assertSame(401, $this->api('GET', '/me/progress', token: $again['tokens']['accessToken'])[0]);
    }

    public function testOldTokenDiesOnceTheNewOneIsUsed(): void
    {
        $first = $this->api('POST', '/auth/guest', [])[1]['tokens'];
        $second = $this->refresh($first['refreshToken'])[1]['tokens'];
        self::assertSame(200, $this->api('GET', '/me/progress', token: $second['accessToken'])[0]);
        self::assertSame(401, $this->refresh($first['refreshToken'])[0]);
        self::assertSame(200, $this->refresh($second['refreshToken'])[0]);
    }
}
