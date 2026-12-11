<?php

namespace App\Security;

use App\Repository\AuthSessionRepository;
use Symfony\Component\Security\Core\Exception\BadCredentialsException;
use Symfony\Component\Security\Http\AccessToken\AccessTokenHandlerInterface;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;

/** Résout un « Authorization: Bearer <jeton> » vers l'utilisateur de la session correspondante. */
final class AccessTokenHandler implements AccessTokenHandlerInterface
{
    public function __construct(private readonly AuthSessionRepository $sessions) {}

    public function getUserBadgeFrom(#[\SensitiveParameter] string $accessToken): UserBadge
    {
        $session = $this->sessions->findValidByAccessHash(hash('sha256', $accessToken));
        if ($session === null) {
            throw new BadCredentialsException('Jeton invalide ou expiré.');
        }
        $user = $session->getUser();

        return new UserBadge($user->getUserIdentifier(), static fn () => $user);
    }
}
