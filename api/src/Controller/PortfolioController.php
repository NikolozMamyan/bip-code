<?php

namespace App\Controller;

use App\Entity\CertificateShare;
use App\Entity\LevelProgress;
use App\Entity\Portfolio;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use App\Repository\PuzzleRepository;
use App\Service\ActivityService;
use App\Service\BadgeService;
use App\Service\XpService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Portfolio : compétences, certificats, créations et records sur une page. Privé tant que le joueur ne crée pas son lien. */
#[Route('/api', format: 'json')]
final class PortfolioController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('/me/portfolio', methods: ['GET'])]
    public function mine(#[CurrentUser] User $me): JsonResponse
    {
        return $this->json(['code' => $this->of($me)?->getCode()]);
    }

    #[Route('/me/portfolio', methods: ['PUT'])]
    public function publish(#[CurrentUser] User $me): JsonResponse
    {
        if ($this->of($me) === null) {
            $this->em->persist(new Portfolio(PuzzleRepository::newCode(12), $me));
            $this->em->flush();
        }

        return $this->mine($me);
    }

    #[Route('/me/portfolio', methods: ['DELETE'])]
    public function withdraw(#[CurrentUser] User $me): Response
    {
        if ($portfolio = $this->of($me)) {
            $this->em->remove($portfolio);
            $this->em->flush();
        }

        return new Response(null, 204);
    }

    /** Page publique : ce que le joueur a réussi, sous son nom de jeu. Ni e-mail, ni programme, ni création non validée. */
    #[Route('/portfolios/{code}', methods: ['GET'])]
    public function show(string $code, BadgeService $badges, LevelProgressRepository $progress, LevelRepository $levels, XpService $xp, ActivityService $activity): JsonResponse
    {
        $user = $this->em->getRepository(Portfolio::class)->findOneBy(['code' => strtoupper($code)])?->getUser() ?? throw new ApiException(404, 'portfolio_gone', 'error.portfolio_gone');
        $db = $this->em->getConnection();
        $mine = $progress->findForUser($user);
        $total = $levels->count([]);
        $shared = [];
        foreach ($this->em->getRepository(CertificateShare::class)->findBy(['user' => $user]) as $s) {
            $shared[$s->getBadge()] = $s->getCode();
        }

        return $this->json([
            'player' => $user->getDisplayName(),
            'avatar' => $user->getAvatar(),
            'level' => $xp->playerLevel($xp->total($user)),
            'stars' => array_sum(array_map(static fn (LevelProgress $p) => $p->getStars(), $mine)),
            'maxStars' => 3 * $total,
            'missions' => \count($mine),
            'missionsTotal' => $total,
            'certificates' => array_values(array_map(static fn (array $b) => [
                'badge' => $b['id'], 'earnedAt' => $b['earnedAt'], 'stars' => $b['certificate']['stars'], 'maxStars' => $b['certificate']['maxStars'], 'code' => $shared[$b['id']] ?? null,
            ], array_filter($badges->evaluate($user, $mine), static fn (array $b) => $b['earned'] && isset($b['certificate'])))),
            'creations' => array_map(static fn (array $r) => ['code' => $r['code'], 'name' => $r['name'], 'players' => (int) $r['players']], $db->fetchAllAssociative(<<<'SQL'
                SELECT p.code, JSON_UNQUOTE(JSON_EXTRACT(p.content, '$.i18n.fr.name')) AS name,
                       (SELECT COUNT(*) FROM puzzle_result r WHERE r.puzzle_id = p.id AND r.user_id <> p.owner_id) AS players
                FROM puzzle p WHERE p.owner_id = ? AND p.source = 'creator' AND p.status = 'public' ORDER BY players DESC, p.id DESC LIMIT 12
                SQL, [$user->getId()])),
            'records' => [
                'streak' => $activity->streak($user)['best'],
                'infinite' => (int) $db->fetchOne("SELECT COUNT(*) FROM puzzle_result r JOIN puzzle p ON p.id = r.puzzle_id WHERE r.user_id = ? AND p.source = 'infinite'", [$user->getId()]),
                'survival' => (int) $db->fetchOne('SELECT MAX(score) FROM survival_run WHERE user_id = ?', [$user->getId()]),
            ],
        ]);
    }

    private function of(User $user): ?Portfolio
    {
        return $this->em->getRepository(Portfolio::class)->findOneBy(['user' => $user]);
    }
}
