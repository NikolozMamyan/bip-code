<?php

namespace App\Controller;

use App\Dto\ForgotPasswordRequest;
use App\Dto\GuestRequest;
use App\Dto\LoginRequest;
use App\Dto\RefreshRequest;
use App\Dto\RegisterRequest;
use App\Dto\ResetPasswordRequest;
use App\Dto\VerifyEmailRequest;
use App\Entity\User;
use App\Exception\ApiException;
use App\Presenter\ApiPresenter;
use App\Service\AccountMail;
use App\Service\AccountService;
use App\Service\PlayerAlerts;
use App\Service\SessionManager;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/auth', format: 'json')]
final class AuthController extends AbstractController
{
    public function __construct(
        private readonly AccountService $accounts,
        private readonly SessionManager $sessions,
        private readonly ApiPresenter $presenter,
        private readonly RateLimiterFactoryInterface $accountCreationLimiter,
        private readonly RateLimiterFactoryInterface $authLoginLimiter,
        private readonly RateLimiterFactoryInterface $accountMailLimiter,
        private readonly AccountMail $mail,
    ) {}

    /** « Jouer maintenant » : crée un compte invité et ouvre une session, sans aucune saisie. */
    #[Route('/guest', methods: ['POST'])]
    public function guest(Request $request, #[MapRequestPayload] GuestRequest $body = new GuestRequest()): JsonResponse
    {
        $this->limit($this->accountCreationLimiter, $request->getClientIp());
        $user = $this->accounts->createGuest();
        $this->accounts->applyInvite($user, $body->inviteCode);

        return $this->authResponse($user, $this->sessions->open($user, $body->deviceName), Response::HTTP_CREATED);
    }

    /**
     * Inscription. Appelée avec le jeton d'un invité, elle transforme ce compte (progression conservée)
     * et la session en cours reste valide ; sinon elle crée un compte et ouvre une session.
     */
    #[Route('/register', methods: ['POST'])]
    public function register(Request $request, #[MapRequestPayload] RegisterRequest $body, #[CurrentUser] ?User $current, PlayerAlerts $alerts): JsonResponse
    {
        if ($current !== null && !$current->isGuest()) {
            throw new ApiException(409, 'already_registered', 'error.already_registered');
        }
        $this->limit($this->accountCreationLimiter, $request->getClientIp());
        $user = $this->accounts->register($current, $body->email, $body->password, $body->displayName);
        $this->accounts->applyInvite($user, $body->inviteCode);
        // Une seule case à l'inscription, comme dans le menu du compte : elle donne les deux accords
        $user->setNewsOptIn($body->newsOptIn);
        $user->setAlertsOptIn($body->newsOptIn);
        $user->setLocale(ApiPresenter::locale($request));
        $this->mail->sendVerification($user);
        $alerts->joined($user);

        if ($current !== null) {
            return $this->json(['user' => $this->presenter->user($user), 'tokens' => null, 'upgradedFromGuest' => true]);
        }

        return $this->authResponse($user, $this->sessions->open($user, $body->deviceName), Response::HTTP_CREATED);
    }

    /** Connexion. Si l'appelant joue en invité, sa progression est fusionnée dans le compte. */
    #[Route('/login', methods: ['POST'])]
    public function login(Request $request, #[MapRequestPayload] LoginRequest $body, #[CurrentUser] ?User $current): JsonResponse
    {
        $this->limit($this->authLoginLimiter, $request->getClientIp().'|'.mb_strtolower($body->email));
        $user = $this->accounts->checkCredentials($body->email, $body->password);
        if ($user === null) {
            throw new ApiException(401, 'invalid_credentials', 'error.invalid_credentials');
        }
        $merged = ($current !== null && $current->isGuest()) ? $this->accounts->mergeGuestInto($current, $user) : 0;

        return $this->authResponse($user, $this->sessions->open($user, $body->deviceName), Response::HTTP_OK, ['mergedLevels' => $merged]);
    }

    /** Échange un refresh token contre une nouvelle paire de jetons (l'ancienne est invalidée). */
    #[Route('/refresh', methods: ['POST'])]
    public function refresh(#[MapRequestPayload] RefreshRequest $body): JsonResponse
    {
        $result = $this->sessions->refresh($body->refreshToken);
        if ($result === null) {
            throw new ApiException(401, 'invalid_refresh_token', 'error.invalid_refresh_token');
        }

        return $this->authResponse($result[0], $result[1]);
    }

    #[Route('/logout', methods: ['POST'])]
    public function logout(#[MapRequestPayload] RefreshRequest $body): Response
    {
        $this->sessions->close($body->refreshToken);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** Lien « confirmer mon adresse ». Pas besoin d'être connecté : le lien peut s'ouvrir sur un autre appareil. */
    #[Route('/verify', methods: ['POST'])]
    public function verify(#[MapRequestPayload] VerifyEmailRequest $body): Response
    {
        if ($this->mail->verify($body->token) === null) {
            throw new ApiException(400, 'invalid_mail_token', 'error.invalid_mail_token');
        }

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** Mot de passe oublié : même réponse, que l'adresse ait un compte ou non. */
    #[Route('/forgot', methods: ['POST'])]
    public function forgot(Request $request, #[MapRequestPayload] ForgotPasswordRequest $body): Response
    {
        $this->limit($this->accountMailLimiter, $request->getClientIp().'|'.mb_strtolower($body->email));
        $this->mail->requestReset($body->email);

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** Nouveau mot de passe depuis le lien reçu ; le joueur se reconnecte ensuite (ses sessions sont fermées). */
    #[Route('/reset', methods: ['POST'])]
    public function reset(Request $request, #[MapRequestPayload] ResetPasswordRequest $body): Response
    {
        $this->limit($this->authLoginLimiter, $request->getClientIp().'|reset');
        if ($this->mail->resetPassword($body->token, $body->password) === null) {
            throw new ApiException(400, 'invalid_mail_token', 'error.invalid_mail_token');
        }

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    private function authResponse(User $user, \App\Service\TokenPair $tokens, int $status = Response::HTTP_OK, array $extra = []): JsonResponse
    {
        return $this->json(['user' => $this->presenter->user($user), 'tokens' => $tokens->toArray()] + $extra, $status);
    }

    private function limit(RateLimiterFactoryInterface $factory, ?string $key): void
    {
        $limit = $factory->create($key ?? 'anonymous')->consume();
        if (!$limit->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
    }
}
