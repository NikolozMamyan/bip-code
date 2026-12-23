<?php

namespace App\Controller;

use App\Dto\DeleteAccountRequest;
use App\Dto\UpdateProfileRequest;
use App\Entity\User;
use App\Exception\ApiException;
use App\Presenter\ApiPresenter;
use App\Repository\LevelProgressRepository;
use App\Service\AccountMail;
use App\Service\AccountService;
use App\Service\BadgeService;
use App\Service\PlayerAlerts;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/me', format: 'json')]
final class MeController extends AbstractController
{
    public function __construct(private readonly ApiPresenter $presenter) {}

    #[Route('', methods: ['GET'])]
    public function show(#[CurrentUser] User $user, Request $request, EntityManagerInterface $em): JsonResponse
    {
        // Langue des e-mails envoyés plus tard (rappels) : celle du jeu à la dernière visite
        if (!$user->isGuest() && $user->getLocale() !== ApiPresenter::locale($request)) {
            $user->setLocale(ApiPresenter::locale($request));
            $em->flush();
        }

        return $this->json(['user' => $this->presenter->user($user)]);
    }

    #[Route('', methods: ['PATCH'])]
    public function update(#[CurrentUser] User $user, #[MapRequestPayload] UpdateProfileRequest $body, EntityManagerInterface $em, BadgeService $badges): JsonResponse
    {
        if ($body->displayName !== null) {
            $user->setDisplayName(trim($body->displayName));
        }
        if ($body->avatar !== null) {
            // Certaines couleurs de Bip se débloquent avec des badges : le serveur vérifie
            if (!\in_array($body->avatar, $badges->unlockedAvatars($user), true)) {
                throw new ApiException(403, 'avatar_locked', 'error.avatar_locked');
            }
            $user->setAvatar($body->avatar);
        }
        if ($body->newsOptIn !== null && !$user->isGuest()) {
            $user->setNewsOptIn($body->newsOptIn);
        }
        if ($body->alertsOptIn !== null && !$user->isGuest()) {
            $user->setAlertsOptIn($body->alertsOptIn);
        }
        $em->flush();

        return $this->json(['user' => $this->presenter->user($user)]);
    }

    /** Message « sauvegarde ta partie » demandé par l'admin ; null s'il n'y en a pas. */
    #[Route('/save-ask', methods: ['GET'])]
    public function saveAsk(#[CurrentUser] User $user, PlayerAlerts $alerts): JsonResponse
    {
        return $this->json(['ask' => $alerts->pending($user)]);
    }

    #[Route('/save-ask', methods: ['DELETE'])]
    public function saveAskSeen(#[CurrentUser] User $user, PlayerAlerts $alerts): JsonResponse
    {
        $alerts->seen($user);

        return $this->json(['ask' => null]);
    }

    /** Suppression définitive du compte et de toutes ses données (exigée par les stores mobiles). */
    #[Route('', methods: ['DELETE'])]
    public function delete(#[CurrentUser] User $user, AccountService $accounts, AccountMail $mail, #[MapRequestPayload] DeleteAccountRequest $body = new DeleteAccountRequest()): Response
    {
        if (!$user->isGuest() && !$accounts->isPasswordValid($user, (string) $body->password)) {
            throw new ApiException(403, 'invalid_password', 'error.invalid_password', [
                ['field' => 'password', 'message' => 'error.invalid_password'],
            ]);
        }
        [$email, $name] = [$user->getEmail(), $user->getDisplayName()];
        $accounts->delete($user);
        if ($email !== null) {
            $mail->sendAccountDeleted($email, $name);
        }

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** Renvoyer le lien de confirmation (compte inscrit, adresse pas encore confirmée). */
    #[Route('/verify-email', methods: ['POST'])]
    public function resendVerification(#[CurrentUser] User $user, AccountMail $mail, RateLimiterFactoryInterface $accountMailLimiter): Response
    {
        if ($user->isGuest() || $user->isEmailVerified()) {
            throw new ApiException(409, 'already_verified', 'error.already_verified');
        }
        if (!$accountMailLimiter->create('user-'.$user->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
        $mail->sendVerification($user);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    #[Route('/progress', methods: ['GET'])]
    public function progress(#[CurrentUser] User $user, LevelProgressRepository $repo, #[MapQueryParameter] ?string $track = null): JsonResponse
    {
        $items = $repo->findForUser($user, $track);

        return $this->json([
            'progress' => array_map($this->presenter->progress(...), $items),
            'totalStars' => array_sum(array_map(static fn ($p) => $p->getStars(), $items)),
            'tutorialCompletedAt' => $user->getTutorialCompletedAt()?->format(\DATE_ATOM),
        ]);
    }
}
