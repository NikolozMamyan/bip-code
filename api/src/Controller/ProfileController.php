<?php

namespace App\Controller;

use App\Entity\LevelProgress;
use App\Entity\User;
use App\Presenter\ApiPresenter;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use App\Repository\UserRepository;
use App\Service\AccountService;
use App\Service\ActivityService;
use App\Service\BadgeService;
use App\Service\XpService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Profil du joueur (statistiques, badges, certificats, couleurs de Bip) et classement de la communauté. */
#[Route('/api', format: 'json')]
final class ProfileController extends AbstractController
{
    private const LEADERBOARD_SIZE = 50;

    public function __construct(
        private readonly ApiPresenter $presenter,
        private readonly BadgeService $badges,
        private readonly LevelProgressRepository $progress,
        private readonly XpService $xp,
        private readonly ActivityService $activity,
    ) {}

    #[Route('/me/profile', methods: ['GET'])]
    public function profile(#[CurrentUser] User $user, LevelRepository $levels, AccountService $accounts, UserRepository $users): JsonResponse
    {
        $mine = $this->progress->findForUser($user);
        $badges = $this->badges->secure($user, $mine);
        $level = $this->xp->level($this->xp->total($user));
        $earned = array_column(array_filter($badges, static fn (array $b) => $b['earned']), 'id');
        $stars = array_sum(array_map(static fn (LevelProgress $p) => $p->getStars(), $mine));
        $total = \count($levels->findAll());
        $unlocked = $this->badges->unlockedAvatars($user, $earned);

        return $this->json([
            'user' => $this->presenter->user($user),
            'stats' => [
                'stars' => $stars,
                'maxStars' => 3 * $total,
                'levelsDone' => \count($mine),
                'levelsTotal' => $total,
                'perfectLevels' => \count(array_filter($mine, static fn (LevelProgress $p) => $p->getStars() === 3)),
                'playerLevel' => $level['level'],
                'xp' => $level,
                'streak' => $this->activity->streak($user),
                'badges' => \count($earned),
                'rank' => $stars > 0 ? $this->progress->countAhead($stars) + 1 : null,
                'players' => $this->progress->countPlayers(),
            ],
            'badges' => $badges,
            'invite' => ['code' => $accounts->inviteCode($user)] + $users->inviteStats($user),
            'avatars' => array_map(
                static fn (string $id, ?string $badge) => ['id' => $id, 'badge' => $badge, 'unlocked' => \in_array($id, $unlocked, true)],
                array_keys(BadgeService::AVATARS),
                BadgeService::AVATARS,
            ),
        ]);
    }

    /** Les meilleurs joueurs (pseudo, couleur, étoiles, badges) + la place du joueur connecté. */
    #[Route('/community/leaderboard', methods: ['GET'])]
    public function leaderboard(#[CurrentUser] User $me, UserRepository $users): JsonResponse
    {
        $rows = $this->progress->leaderboard(self::LEADERBOARD_SIZE);
        $ids = array_map(static fn (array $r) => (int) $r['uid'], $rows);
        $byId = [];
        foreach ($users->findBy(['id' => $ids]) as $u) {
            $byId[$u->getId()] = $u;
        }
        $progressById = $this->progress->findForUsers($ids);
        $this->badges->preload($ids);
        $xp = $this->xp->totals([...$ids, $me->getId()]);

        $players = [];
        $rank = 0;
        $prevStars = null;
        foreach ($rows as $i => $r) {
            // À égalité d'étoiles, même place (comme le rang affiché sur le profil)
            if ((int) $r['stars'] !== $prevStars) {
                $rank = $i + 1;
                $prevStars = (int) $r['stars'];
            }
            $u = $byId[(int) $r['uid']] ?? null;
            if ($u === null) {
                continue;
            }
            $players[] = [
                'rank' => $rank,
                'displayName' => $u->getDisplayName(),
                'avatar' => $u->getAvatar(),
                'guest' => $u->isGuest(),
                'stars' => (int) $r['stars'],
                'levels' => (int) $r['levels'],
                'playerLevel' => $this->xp->playerLevel($xp[$u->getId()] ?? 0),
                'badges' => \count($this->badges->earnedIds($u, $progressById[$u->getId()] ?? [])),
                'me' => $u->getId() === $me->getId(),
            ];
        }

        $myStars = array_sum(array_map(static fn (LevelProgress $p) => $p->getStars(), $this->progress->findForUser($me)));

        return $this->json([
            'players' => $players,
            'me' => [
                'rank' => $myStars > 0 ? $this->progress->countAhead($myStars) + 1 : null,
                'stars' => $myStars,
                'playerLevel' => $this->xp->playerLevel($xp[$me->getId()] ?? 0),
            ],
            'total' => $this->progress->countPlayers(),
        ]);
    }
}
