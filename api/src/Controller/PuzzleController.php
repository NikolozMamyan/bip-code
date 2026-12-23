<?php

namespace App\Controller;

use App\Dto\CompletionRequest;
use App\Dto\InfiniteRequest;
use App\Entity\DailyChallenge;
use App\Entity\Puzzle;
use App\Entity\SurvivalRun;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\CourseService;
use App\Service\DailyService;
use App\Service\FeatureFlags;
use App\Service\GameCatalog;
use App\Service\GameClock;
use App\Service\InfiniteService;
use App\Service\PuzzleService;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Missions hors parcours : Bip Infinite et défi du jour. */
#[Route('/api', format: 'json')]
final class PuzzleController extends AbstractController
{
    public function __construct(
        private readonly PuzzleService $puzzles,
        private readonly InfiniteService $infinite,
        private readonly DailyService $daily,
        private readonly CourseService $courses,
        private readonly FeatureFlags $flags,
        private readonly GameCatalog $catalog,
        private readonly EntityManagerInterface $em,
        private readonly RateLimiterFactoryInterface $generationLimiter,
    ) {}

    #[Route('/puzzles/{code}', methods: ['GET'])]
    public function show(string $code, Request $request, #[CurrentUser] User $user): JsonResponse
    {
        return $this->puzzle($this->open($code, $user), $request, $user);
    }

    #[Route('/puzzles/{code}/completions', methods: ['POST'])]
    public function complete(string $code, #[MapRequestPayload] CompletionRequest $body, #[CurrentUser] User $user): JsonResponse
    {
        return $this->json($this->puzzles->complete($user, $this->open($code, $user), $body->program));
    }

    #[Route('/puzzles/{code}/ranking', methods: ['GET'])]
    public function ranking(string $code, #[CurrentUser] User $user): JsonResponse
    {
        $puzzle = $this->puzzles->find($code);
        if ($puzzle->getSource() !== 'daily') {
            throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
        }

        return $this->json($this->puzzles->ranking($puzzle, $user));
    }

    /* ---------- Infinite ---------- */

    #[Route('/infinite', methods: ['GET'])]
    public function overview(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        $this->flags->require('infinite');
        $learned = $this->infinite->learned($user);
        $levels = $this->infinite->levels($user);
        $run = $this->infinite->activeRun($user);
        $unfinished = $this->em->getConnection()->fetchOne(<<<'SQL'
            SELECT IF(r.id IS NULL, p.code, NULL) FROM puzzle p LEFT JOIN puzzle_result r ON r.puzzle_id = p.id AND r.user_id = p.owner_id
            WHERE p.owner_id = ? AND p.source = 'infinite' AND p.mode <> 'survival' ORDER BY p.id DESC LIMIT 1
            SQL, [$user->getId()]);

        return $this->json([
            'families' => array_map(static fn (array $f) => [
                'id' => $f['id'],
                'color' => $f['color'],
                'concept' => GameCatalog::texts($f, $request->getLocale())['concept'],
                'learned' => \in_array($f['id'], $learned, true),
            ] + $levels[$f['id']], $this->catalog->get('families')['families']),
            'solved' => array_sum(array_column($levels, 'solved')),
            'unfinished' => $unfinished ?: null,
            'survival' => ['best' => $this->infinite->bestSurvival($user), 'active' => $run === null ? null : ['score' => $run->getScore()]],
        ]);
    }

    #[Route('/infinite/puzzles', methods: ['POST'])]
    public function generate(Request $request, #[MapRequestPayload] InfiniteRequest $body, #[CurrentUser] User $user): JsonResponse
    {
        $this->flags->require('infinite');
        $this->limit($user);

        return $this->puzzle($this->infinite->create($user, $body->mode, $body->family, $body->difficulty), $request, $user, 201);
    }

    /** Commence une série, ou reprend celle qui est en cours. */
    #[Route('/infinite/survival', methods: ['POST'])]
    public function survival(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        $this->flags->require('infinite');
        $this->limit($user);

        return $this->run($this->infinite->startSurvival($user), $request, $user);
    }

    #[Route('/infinite/survival/next', methods: ['POST'])]
    public function survivalNext(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        $this->flags->require('infinite');

        return $this->run($this->infinite->advanceSurvival($user), $request, $user);
    }

    #[Route('/infinite/survival', methods: ['DELETE'])]
    public function survivalEnd(Request $request, #[CurrentUser] User $user): JsonResponse
    {
        return $this->run($this->infinite->endSurvival($user), $request, $user);
    }

    /* ---------- Défi du jour ---------- */

    #[Route('/daily', methods: ['GET'])]
    public function today(Request $request, #[CurrentUser] User $user, GameClock $clock): JsonResponse
    {
        $this->flags->require('daily');
        $rewards = $this->catalog->get('progression')['xp']['daily'];
        $challenges = $this->daily->today();
        $players = $this->em->getConnection()->fetchAllKeyValue(
            'SELECT r.puzzle_id, COUNT(*) FROM puzzle_result r JOIN `user` u ON u.id = r.user_id WHERE u.admin = 0 AND r.puzzle_id IN (?) GROUP BY r.puzzle_id',
            [array_map(static fn (DailyChallenge $c) => $c->getPuzzle()->getId(), $challenges)],
            [ArrayParameterType::INTEGER],
        );

        return $this->json([
            'day' => $clock->today()->format('Y-m-d'),
            'endsAt' => $clock->nextDay()->format(\DATE_ATOM),
            'challenges' => array_map(fn (DailyChallenge $c) => $this->challenge($c, $request, $user) + [
                'reward' => $rewards[$c->getTier()],
                'players' => (int) ($players[$c->getPuzzle()->getId()] ?? 0),
            ], $challenges),
        ]);
    }

    /** Défis des 30 jours précédents : toujours jouables, hors classement. */
    #[Route('/daily/archive', methods: ['GET'])]
    public function archive(Request $request, #[CurrentUser] User $user, GameClock $clock): JsonResponse
    {
        $this->flags->require('daily');
        $rows = $this->em->createQuery('SELECT d, p FROM App\Entity\DailyChallenge d JOIN d.puzzle p WHERE d.day < :today AND d.day >= :from ORDER BY d.day DESC, d.id ASC')
            ->setParameter('today', $clock->today()->format('Y-m-d'))
            ->setParameter('from', $clock->today()->modify('-30 days')->format('Y-m-d'))
            ->getResult();

        return $this->json(['challenges' => array_map(fn (DailyChallenge $c) => $this->challenge($c, $request, $user), $rows)]);
    }

    /* ---------- Outils ---------- */

    private function open(string $code, User $user): Puzzle
    {
        $puzzle = $this->puzzles->find($code);
        if ($puzzle->getSource() === 'course') {
            $this->courses->check($user, $puzzle);
        }

        return $puzzle;
    }

    private function challenge(DailyChallenge $c, Request $request, User $user): array
    {
        $p = $this->puzzles->present($c->getPuzzle(), $request->getLocale());
        $mine = $this->puzzles->resultOf($user, $c->getPuzzle());

        return [
            'day' => $c->getDay()->format('Y-m-d'),
            'tier' => $c->getTier(),
            'code' => $p['slug'],
            'name' => $p['content']['name'],
            'concept' => $p['content']['concept'],
            'color' => $p['content']['color'],
            'difficulty' => $p['difficulty'],
            'done' => $mine === null ? null : ['stars' => $mine->getStars(), 'blocks' => $mine->getBlocks()],
        ];
    }

    private function puzzle(Puzzle $p, Request $request, User $user, int $status = 200): JsonResponse
    {
        $course = $p->getSource() === 'course' ? ['course' => $this->courses->describe($p, $request->getLocale())] : [];

        return $this->json(['puzzle' => $this->puzzles->present($p, $request->getLocale(), $this->puzzles->resultOf($user, $p)) + $course], $status);
    }

    private function run(SurvivalRun $run, Request $request, User $user): JsonResponse
    {
        return $this->json([
            'score' => $run->getScore(),
            'best' => $this->infinite->bestSurvival($user),
            'active' => $run->isActive(),
            'puzzle' => $run->isActive() ? $this->puzzles->present($run->getCurrent(), $request->getLocale(), $this->puzzles->resultOf($user, $run->getCurrent())) : null,
        ]);
    }

    private function limit(User $user): void
    {
        if (!$this->generationLimiter->create((string) $user->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
    }
}
