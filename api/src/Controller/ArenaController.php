<?php

namespace App\Controller;

use App\Entity\User;
use App\Exception\ApiException;
use App\Service\AccountService;
use App\Service\DuelService;
use App\Service\FeatureFlags;
use App\Service\SocialService;
use App\Service\VersusService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Arène : duels coup par coup, duels par lien, tournois privés, amis et classements. */
#[Route('/api', format: 'json')]
final class ArenaController extends AbstractController
{
    public function __construct(
        private readonly DuelService $duels,
        private readonly SocialService $social,
        private readonly FeatureFlags $flags,
        private readonly RateLimiterFactoryInterface $socialLimiter,
        private readonly VersusService $versus,
    ) {}

    #[Route('/duels', methods: ['GET'])]
    public function history(#[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');

        return $this->json(['duels' => $this->duels->history($me)]);
    }

    #[Route('/duels', methods: ['POST'])]
    public function create(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $this->limit($me);
        $items = $request->toArray()['missions'] ?? null;
        if (!\is_array($items) || !array_is_list($items) || !$items || \count($items) > DuelService::MAX_PUZZLES
            || array_filter($items, static fn ($i) => !\is_array($i) || !\is_string($i['level'] ?? $i['puzzle'] ?? null))) {
            throw new ApiException(422, 'duel_invalid', 'error.duel_invalid');
        }

        return $this->json($this->duels->present($this->duels->create($me, $items), $me, $request->getLocale()), 201);
    }

    #[Route('/duels/{code}', methods: ['GET'])]
    public function show(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');

        return $this->json($this->duels->present($this->duels->find($code), $me, $request->getLocale()));
    }

    #[Route('/duels/{code}/join', methods: ['POST'])]
    public function join(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $duel = $this->duels->find($code);
        $this->duels->join($duel, $me);

        return $this->json($this->duels->present($duel, $me, $request->getLocale()));
    }

    #[Route('/duels/{code}/solutions/{puzzle}', methods: ['POST'])]
    public function solutions(string $code, string $puzzle, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');

        return $this->json(['solutions' => $this->duels->solutions($this->duels->find($code), $puzzle, $me)]);
    }

    #[Route('/versus', methods: ['GET'])]
    public function versusList(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');

        return $this->json(['matches' => $this->versus->list($me, $request->getLocale()), 'challengeFrom' => $me->getChallengeFrom()]);
    }

    #[Route('/versus/settings', methods: ['POST'])]
    public function versusSettings(Request $request, #[CurrentUser] User $me): Response
    {
        $this->flags->require('arena');
        $this->versus->setChallengeFrom($me, $request->toArray()['challengeFrom'] ?? null);

        return new Response(null, 204);
    }

    #[Route('/versus', methods: ['POST'])]
    public function versusCreate(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $this->limit($me);
        $body = $request->getContent() ? $request->toArray() : [];
        $map = $body['map'] ?? null;
        $v = match (true) {
            ($body['bot'] ?? false) === true => $this->versus->againstBot($me),
            \is_int($body['opponent'] ?? null) => $this->versus->challenge($me, $body['opponent']),
            default => $this->versus->create($me, \is_string($map) ? $map : null),
        };

        return $this->json($this->versus->present($v, $me, $request->getLocale()), 201);
    }

    #[Route('/versus/{code}', methods: ['GET'])]
    public function versusShow(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $v = $this->versus->find($code);
        $this->versus->touch($v, $me);

        return $this->json($this->versus->present($v, $me, $request->getLocale()));
    }

    #[Route('/versus/{code}/join', methods: ['POST'])]
    public function versusJoin(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $v = $this->versus->find($code);
        $this->versus->join($v, $me);

        return $this->json($this->versus->present($v, $me, $request->getLocale()));
    }

    #[Route('/versus/{code}/moves', methods: ['POST'])]
    public function versusPlay(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $v = $this->versus->find($code);
        $block = $request->toArray()['block'] ?? null;
        $this->versus->play($v, $me, \is_array($block) ? $block : []);

        return $this->json($this->versus->present($v, $me, $request->getLocale()));
    }

    #[Route('/versus/{code}/rematch', methods: ['POST'])]
    public function versusRematch(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $this->limit($me);

        return $this->json($this->versus->present($this->versus->rematch($this->versus->find($code), $me), $me, $request->getLocale()), 201);
    }

    #[Route('/versus/{code}/forfeit', methods: ['POST'])]
    public function versusForfeit(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('arena');
        $v = $this->versus->find($code);
        $this->versus->forfeit($v, $me);

        return $this->json($this->versus->present($v, $me, $request->getLocale()));
    }

    #[Route('/friends', methods: ['GET'])]
    public function friends(#[CurrentUser] User $me, AccountService $accounts): JsonResponse
    {
        $this->flags->require('arena');

        return $this->json(['code' => $accounts->inviteCode($me)] + $this->social->overview($me));
    }

    #[Route('/friends', methods: ['POST'])]
    public function addFriend(Request $request, #[CurrentUser] User $me, AccountService $accounts): JsonResponse
    {
        $this->flags->require('arena');
        $this->limit($me);
        $code = $request->toArray()['code'] ?? '';
        $this->social->request($me, \is_string($code) ? $code : '');

        return $this->friends($me, $accounts);
    }

    #[Route('/friends/{id}/accept', requirements: ['id' => '\d+'], methods: ['POST'])]
    public function acceptFriend(int $id, #[CurrentUser] User $me, AccountService $accounts): JsonResponse
    {
        $this->flags->require('arena');
        $this->social->accept($me, $id);

        return $this->friends($me, $accounts);
    }

    #[Route('/friends/{id}', requirements: ['id' => '\d+'], methods: ['DELETE'])]
    public function removeFriend(int $id, #[CurrentUser] User $me): Response
    {
        $this->social->remove($me, $id);

        return new Response(null, 204);
    }

    #[Route('/rankings/{board}', methods: ['GET'])]
    public function ranking(string $board, #[CurrentUser] User $me, #[MapQueryParameter] bool $friends = false): JsonResponse
    {
        $this->flags->require('arena');

        return $this->json($this->social->board($board, $me, $friends));
    }

    private function limit(User $user): void
    {
        if (!$this->socialLimiter->create((string) $user->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
    }
}
