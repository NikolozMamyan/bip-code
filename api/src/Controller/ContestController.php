<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\Contest;
use App\Entity\ContestEntry;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\ContestService;
use App\Service\FeatureFlags;
use App\Service\PuzzleService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/** Concours de création : participation des joueurs et gestion par les admins. */
#[Route('/api', format: 'json', requirements: ['id' => '\d+'])]
final class ContestController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly ContestService $contests,
        private readonly FeatureFlags $flags,
    ) {}

    #[Route('/contests', methods: ['GET'])]
    public function list(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');

        return $this->json(['contests' => $this->contests->all($me, $request->getLocale())]);
    }

    #[Route('/contests/{id}/entry', methods: ['PUT', 'DELETE'])]
    public function enter(int $id, Request $request, PuzzleService $puzzles, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');
        $contest = $this->contests->find($id);
        if ($request->isMethod('DELETE')) {
            $this->contests->withdraw($contest, $me);
        } else {
            $code = $request->toArray()['puzzle'] ?? null;
            $this->contests->enter($contest, $me, $puzzles->find(\is_string($code) ? $code : ''));
        }

        return $this->list($request, $me);
    }

    /* ---------- Admin ---------- */

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/contests', methods: ['GET'])]
    public function queue(Request $request, #[CurrentUser] User $admin): JsonResponse
    {
        return $this->json(['contests' => $this->contests->all($admin, $request->getLocale(), true)]);
    }

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/contests', methods: ['POST'])]
    #[Route('/admin/contests/{id}', methods: ['PUT'])]
    public function save(Request $request, #[CurrentUser] User $admin, ?int $id = null): JsonResponse
    {
        $contest = $id === null ? new Contest() : $this->contests->find($id);
        if ($contest->getWinner() !== null) {
            throw new ApiException(409, 'contest_winner', 'error.contest_winner');
        }
        $contest->update(...self::fields($request->toArray()));
        $this->em->persist($contest);
        $this->em->flush();

        return $this->logged($request, $admin, (int) $contest->getId(), 'on');
    }

    /** Un concours qui a des participations reste dans l'historique. */
    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/contests/{id}', methods: ['DELETE'])]
    public function delete(int $id, Request $request, #[CurrentUser] User $admin): JsonResponse
    {
        $contest = $this->contests->find($id);
        if ($this->em->getRepository(ContestEntry::class)->count(['contest' => $contest]) > 0) {
            throw new ApiException(409, 'contest_used', 'error.contest_used');
        }
        $this->em->remove($contest);

        return $this->logged($request, $admin, $id, 'off');
    }

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/contests/{id}/winner', methods: ['PUT'])]
    public function winner(int $id, Request $request, #[CurrentUser] User $admin): JsonResponse
    {
        $code = $request->toArray()['puzzle'] ?? null;
        $code = \is_string($code) ? $code : '';
        $this->contests->choose($this->contests->find($id), $code);

        return $this->logged($request, $admin, $id, $code);
    }

    private function logged(Request $request, User $admin, int $id, string $detail): JsonResponse
    {
        $this->em->persist(new AdminAction($admin, 'contest', (string) $id, $detail));
        $this->em->flush();

        return $this->queue($request, $admin);
    }

    /** @return array{0: array, 1: string[], 2: \DateTimeImmutable, 3: \DateTimeImmutable, 4: int} */
    private static function fields(array $body): array
    {
        $date = static fn (string $k) => \is_string($body[$k] ?? null) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $body[$k]) : false;
        [$from, $to] = [$date('startsOn'), $date('endsOn')];
        $needs = $body['needs'] ?? null;
        $reward = $body['reward'] ?? null;
        $valid = $from && $to && $from <= $to && \is_int($reward) && $reward >= 10 && $reward <= 1000
            && \is_array($needs) && !array_filter($needs, static fn ($n) => !\in_array($n, ContestService::NEEDS, true));
        $texts = [];
        foreach (['fr', 'en'] as $l) {
            foreach (['name' => 60, 'story' => 200] as $k => $max) {
                $v = $body['texts'][$l][$k] ?? null;
                $texts[$l][$k] = \is_string($v) ? trim($v) : '';
                $valid = $valid && $texts[$l][$k] !== '' && mb_strlen($texts[$l][$k]) <= $max;
            }
        }
        if (!$valid) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }

        return [$texts, array_values(array_unique($needs)), $from, $to, $reward];
    }
}
