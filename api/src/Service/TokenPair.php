<?php

namespace App\Service;

/** Jetons en clair renvoyés une seule fois au client (seuls leurs hachages sont stockés). */
final class TokenPair
{
    public function __construct(
        public readonly string $accessToken,
        public readonly \DateTimeImmutable $accessExpiresAt,
        public readonly string $refreshToken,
        public readonly \DateTimeImmutable $refreshExpiresAt,
    ) {}

    public function toArray(): array
    {
        return [
            'tokenType' => 'Bearer',
            'accessToken' => $this->accessToken,
            'expiresIn' => max(0, $this->accessExpiresAt->getTimestamp() - time()),
            'accessExpiresAt' => $this->accessExpiresAt->format(\DATE_ATOM),
            'refreshToken' => $this->refreshToken,
            'refreshExpiresAt' => $this->refreshExpiresAt->format(\DATE_ATOM),
        ];
    }
}
