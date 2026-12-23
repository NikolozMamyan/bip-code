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
use App\Exception\ApiException;
use App\Service\BadgeService;
use App\Service\EntitlementService;
use App\Service\HelpService;
use App\Service\VersusService;
use App\Service\XpService;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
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
        private readonly VersusService $versus,
        private readonly HelpService $help,
    ) {}

    #[Route('/me/profile', methods: ['GET'])]
    public function profile(#[CurrentUser] User $user, LevelRepository $levels, AccountService $accounts, UserRepository $users, EntitlementService $rights): JsonResponse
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
            'founder' => \in_array('founder', $rights->own($user), true),
            'invite' => ['code' => $accounts->inviteCode($user)] + $users->inviteStats($user),
            // Un costume de saison n'apparaît qu'une fois gagné
            'avatars' => array_values(array_filter(array_map(
                static fn (string $id, ?string $badge) => ['id' => $id, 'badge' => $badge, 'unlocked' => \in_array($id, $unlocked, true)],
                array_keys(BadgeService::AVATARS),
                BadgeService::AVATARS,
            ), static fn (array $a) => $a['unlocked'] || (BadgeService::BADGES[$a['badge']]['rule'] ?? '') !== 'course')),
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
                'id' => $u->getId(),
                'challenge' => $this->versus->canBeChallenged($me, $u),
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

    /** Fiche publique d'un joueur : pseudo, apparence, niveau, étoiles, badges, duels. Jamais d'e-mail ni de donnée personnelle. */
    #[Route('/community/players/{id<\d+>}', methods: ['GET'])]
    public function player(int $id, #[CurrentUser] User $me, UserRepository $users, Connection $db, Request $request): JsonResponse
    {
        $u = $users->find($id);
        if ($u === null || $u->isAdmin() || $u->isBot()) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        $mine = $this->progress->findForUser($u);
        $stars = array_sum(array_map(static fn (LevelProgress $p) => $p->getStars(), $mine));
        $duels = $db->fetchAssociative("SELECT
                COALESCE(SUM(winner = IF(player_a_id = :u, 0, 1)), 0) AS wins,
                COALESCE(SUM(winner = IF(player_a_id = :u, 1, 0)), 0) AS losses,
                COALESCE(SUM(winner = 2), 0) AS draws
            FROM versus v WHERE status = 'done' AND winner IS NOT NULL AND (player_a_id = :u OR player_b_id = :u)
                AND NOT EXISTS (SELECT 1 FROM `user` b WHERE b.bot = 1 AND b.id IN (v.player_a_id, v.player_b_id))", ['u' => $u->getId()]);
        $friend = $db->fetchOne('SELECT accepted FROM friendship WHERE (requester_id = :a AND addressee_id = :b) OR (requester_id = :b AND addressee_id = :a)', ['a' => $me->getId(), 'b' => $u->getId()]);

        return $this->json([
            'id' => $u->getId(),
            'displayName' => $u->getDisplayName(),
            'avatar' => $u->getAvatar(),
            'guest' => $u->isGuest(),
            'me' => $u->getId() === $me->getId(),
            'since' => $u->getCreatedAt()->format(\DATE_ATOM),
            'playerLevel' => $this->xp->playerLevel($this->xp->total($u)),
            'stars' => $stars,
            'levelsDone' => \count($mine),
            'perfectLevels' => \count(array_filter($mine, static fn (LevelProgress $p) => $p->getStars() === 3)),
            'rank' => $stars > 0 ? $this->progress->countAhead($stars) + 1 : null,
            'streak' => array_intersect_key($this->activity->streak($u), ['current' => 1, 'best' => 1]),
            'badges' => $this->badges->earnedIds($u, $mine),
            'duels' => array_map('intval', $duels),
            'friend' => $friend === false ? 'none' : ((int) $friend === 1 ? 'friend' : 'pending'),
            'challenge' => $this->versus->canBeChallenged($me, $u),
            'help' => $this->help->offer($me, $u, $request->getLocale()),
        ]);
    }

    /** Demander de l'aide à ce joueur : on reçoit tout de suite le premier bloc de son programme. */
    #[Route('/community/players/{id<\d+>}/help', methods: ['POST'])]
    public function askHelp(int $id, #[CurrentUser] User $me, Request $request): JsonResponse
    {
        return $this->json($this->help->ask($me, $id, $request->getLocale()), 201);
    }

    /** Alertes de l'accueil : aide demandée ou reçue, défis de duel sans réponse. */
    #[Route('/me/alerts', methods: ['GET'])]
    public function alerts(#[CurrentUser] User $me, Request $request): JsonResponse
    {
        return $this->json(['alerts' => $this->help->alerts($me, $request->getLocale())]);
    }

    #[Route('/me/alerts/help/{id<\d+>}', methods: ['POST'])]
    public function closeHelpAlert(int $id, #[CurrentUser] User $me): Response
    {
        $this->help->seen($me, $id);

        return new Response(null, 204);
    }
}
