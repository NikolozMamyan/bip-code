<?php

namespace App\Service;

use App\Entity\Puzzle;
use App\Entity\User;
use App\Exception\ApiException;
use App\Game\Simulator;
use App\Repository\PuzzleRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Parcours de l'offre Famille (« Vrai Python », saisons), écrits dans content/catalog/courses.json.
 * Leurs missions sont des puzzles, hors de l'aventure : ni étoiles, ni cristaux, ni classement, ni badge existant n'en dépendent.
 * Une mission réussie reste ouverte, même quand l'offre s'arrête.
 */
final class CourseService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleRepository $puzzles,
        private readonly GameCatalog $catalog,
        private readonly EntitlementService $rights,
        private readonly FeatureFlags $flags,
    ) {}

    /** Crée ou met à jour les missions ; les résultats des joueurs restent. Retourne leur nombre. */
    public function sync(): int
    {
        $n = 0;
        foreach ($this->catalog->get('courses')['courses'] as $course) {
            foreach ($course['missions'] as $m) {
                $puzzle = $this->puzzles->findOneBy(['code' => $m['code']]);
                if ($puzzle === null) {
                    $puzzle = new Puzzle($m['code'], 'course', $m['definition'], $m['reference'], $m['optimalBlocks'], $m['maxBlocks'], Simulator::ENGINE_VERSION);
                    $this->em->persist($puzzle);
                }
                $puzzle->revise($m['definition'], $m['reference'], $m['optimalBlocks'], $m['maxBlocks'], $m['content'], Simulator::ENGINE_VERSION);
                ++$n;
            }
        }
        $this->em->flush();

        return $n;
    }

    /** Parcours et avancement du joueur. `access` : le joueur a l'offre. */
    public function overview(User $user, string $locale): array
    {
        $this->flags->require('courses');
        $stars = $this->stars($user);
        $plans = $this->rights->plans($user);

        return array_map(function (array $c) use ($user, $locale, $stars, $plans): array {
            $access = $user->isAdmin() || \in_array($c['plan'], $plans, true);

            return [
                'id' => $c['id'], 'color' => $c['color'], 'written' => $c['written'], 'free' => $c['free'], 'avatar' => $c['avatar'], 'access' => $access,
                ...GameCatalog::texts($c, $locale),
                'missions' => array_map(fn (array $m, int $i) => [
                    'code' => $m['code'],
                    'name' => GameCatalog::texts($m['content'], $locale)['name'],
                    'concept' => GameCatalog::texts($m['content'], $locale)['concept'],
                    'stars' => $stars[$m['code']] ?? 0,
                    'paid' => $i >= $c['free'],
                    'open' => $this->isOpen($c, $i, $stars, $access),
                ], $c['missions'], array_keys($c['missions'])),
            ];
        }, $this->catalog->get('courses')['courses']);
    }

    /** Refuse une mission de parcours que le joueur n'a pas encore le droit d'ouvrir. */
    public function check(User $user, Puzzle $puzzle): void
    {
        [$c, $i] = $this->locate($puzzle);
        $this->flags->require('courses');
        if ($user->isAdmin()) {
            return;
        }
        $stars = $this->stars($user);
        if (!$this->isOpen($c, $i, $stars, true)) {
            throw new ApiException(403, 'level_locked', 'error.level_locked');
        }
        if (!$this->isOpen($c, $i, $stars, \in_array($c['plan'], $this->rights->plans($user), true))) {
            throw new ApiException(403, 'course_locked', 'error.course_locked');
        }
    }

    /** Place d'une mission dans son parcours, pour l'écran de jeu. */
    public function describe(Puzzle $puzzle, string $locale): array
    {
        [$c, $i] = $this->locate($puzzle);

        return ['id' => $c['id'], 'name' => GameCatalog::texts($c, $locale)['name'], 'num' => $i + 1, 'total' => \count($c['missions']), 'next' => $c['missions'][$i + 1]['code'] ?? null];
    }

    /** @return array{0: array, 1: int} */
    private function locate(Puzzle $puzzle): array
    {
        foreach ($this->catalog->get('courses')['courses'] as $c) {
            $i = array_search($puzzle->getCode(), array_column($c['missions'], 'code'), true);
            if ($i !== false) {
                return [$c, $i];
            }
        }
        throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
    }

    /** @param array<string, int> $stars */
    private function isOpen(array $course, int $i, array $stars, bool $access): bool
    {
        $codes = array_column($course['missions'], 'code');

        return isset($stars[$codes[$i]]) || (($i === 0 || isset($stars[$codes[$i - 1]])) && ($access || $i < $course['free']));
    }

    /** @return array<string, int> étoiles par mission réussie */
    private function stars(User $user): array
    {
        return array_map(intval(...), $this->em->getConnection()->fetchAllKeyValue(
            "SELECT p.code, r.stars FROM puzzle_result r JOIN puzzle p ON p.id = r.puzzle_id WHERE r.user_id = ? AND p.source = 'course'", [$user->getId()]));
    }
}
