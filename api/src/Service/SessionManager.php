<?php

namespace App\Service;

use App\Entity\AuthSession;
use App\Entity\User;
use App\Repository\AuthSessionRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Sessions par appareil : un access token court (1 h) et un refresh token long (30 j).
 * Chaque rafraîchissement remplace les deux jetons (rotation) : un refresh token volé
 * et déjà utilisé ne sert plus à rien.
 */
final class SessionManager
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly AuthSessionRepository $sessions,
        private readonly int $accessTokenTtl,
        private readonly int $refreshTokenTtl,
    ) {}

    public function open(User $user, ?string $deviceName): TokenPair
    {
        $session = new AuthSession($user, $deviceName !== null ? mb_substr(trim($deviceName), 0, 80) : null);
        $pair = $this->rotate($session);
        $this->em->persist($session);
        $user->touch();
        $this->em->flush();

        return $pair;
    }

    /** @return array{0: User, 1: TokenPair}|null */
    public function refresh(string $refreshToken): ?array
    {
        $hash = hash('sha256', $refreshToken);
        $session = $this->sessions->findOneByRefreshHash($hash) ?? $this->sessions->findOneBy(['previousRefreshHash' => $hash]);
        if ($session === null) {
            return null;
        }
        if ($session->getRefreshExpiresAt() < new \DateTimeImmutable()) {
            $this->em->remove($session);
            $this->em->flush();

            return null;
        }
        $pair = $this->rotate($session, $hash);
        $session->getUser()->touch();
        $this->em->flush();

        return [$session->getUser(), $pair];
    }

    public function close(string $refreshToken): void
    {
        $session = $this->sessions->findOneByRefreshHash(hash('sha256', $refreshToken));
        if ($session !== null) {
            $this->em->remove($session);
            $this->em->flush();
        }
    }

    private function rotate(AuthSession $session, ?string $replacedHash = null): TokenPair
    {
        $now = new \DateTimeImmutable();
        $access = self::randomToken();
        $refresh = self::randomToken();
        $accessExp = $now->modify("+{$this->accessTokenTtl} seconds");
        $refreshExp = $now->modify("+{$this->refreshTokenTtl} seconds");
        $session->rotate(hash('sha256', $access), $accessExp, hash('sha256', $refresh), $refreshExp, $replacedHash);

        return new TokenPair($access, $accessExp, $refresh, $refreshExp);
    }

    private static function randomToken(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }
}
