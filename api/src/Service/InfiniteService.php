<?php

namespace App\Service;

use App\Entity\Puzzle;
use App\Entity\SurvivalRun;
use App\Entity\User;
use App\Exception\ApiException;
use App\Game\Generator\PuzzleGenerator;
use Doctrine\ORM\EntityManagerInterface;

/** Bip Infinite : choix de la famille et de la difficulté selon ce que le joueur connaît déjà, et séries Survie. */
final class InfiniteService
{
    public const MODES = ['classic', 'optimize', 'debug', 'autonomy', 'training'];
    /** Familles qui ont un sens pour chaque mode (les autres modes les prennent toutes). */
    private const MODE_FAMILIES = [
        'optimize' => ['route', 'stairs', 'laser'],
        'autonomy' => ['traps', 'maze', 'code', 'drones', 'lists'],
    ];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleGenerator $generator,
        private readonly PuzzleService $puzzles,
        private readonly GameCatalog $catalog,
        private readonly EventLog $events,
    ) {}

    /** Famille qui travaille une compétence (badge), si le joueur la connaît déjà : de quoi s'exercer autrement que sur la même mission. */
    public const SKILL_FAMILIES = [
        'sequence' => 'route', 'loops' => 'stairs', 'nested_loops' => 'stairs', 'variables' => 'code', 'input' => 'code',
        'conditions' => 'traps', 'nested_conditions' => 'traps', 'algorithms' => 'maze', 'mazes' => 'maze',
        'timing' => 'laser', 'sensors' => 'drones', 'lists' => 'lists',
    ];

    /** @return string[] familles dont la notion a déjà été découverte dans l'aventure */
    public function learned(User $user): array
    {
        $done = array_flip($this->em->getConnection()->fetchFirstColumn('SELECT l.slug FROM level_progress p JOIN level l ON l.id = p.level_id WHERE p.user_id = ?', [$user->getId()]));

        return array_column(array_filter(
            $this->catalog->get('families')['families'],
            static fn (array $f) => $user->isAdmin() || $f['learnedWith'] === null || isset($done[$f['learnedWith']]),
        ), 'id');
    }

    /**
     * Difficulté conseillée par famille : monte après deux réussites à 2 étoiles ou plus au niveau courant,
     * descend après trois missions laissées sans réussite. Le temps passé n'entre pas en compte.
     *
     * @return array<string, array{difficulty: int, solved: int}>
     */
    public function levels(User $user): array
    {
        $rows = $this->em->getConnection()->fetchAllAssociative(<<<'SQL'
            SELECT p.family, p.difficulty, r.stars FROM puzzle p
            LEFT JOIN puzzle_result r ON r.puzzle_id = p.id AND r.user_id = :u
            WHERE p.source = 'infinite' AND p.owner_id = :u ORDER BY p.id
            SQL, ['u' => $user->getId()]);
        $out = [];
        foreach (PuzzleGenerator::FAMILIES as $family) {
            $out[$family] = self::adapt(array_filter($rows, static fn (array $r) => $r['family'] === $family));
        }

        return $out;
    }

    /**
     * @param iterable<array{difficulty: int|string, stars: int|string|null}> $history missions d'une famille, de la plus ancienne à la plus récente (stars null : pas réussie)
     *
     * @return array{difficulty: int, solved: int}
     */
    public static function adapt(iterable $history): array
    {
        $level = 1;
        $good = $bad = $solved = 0;
        foreach ($history as $r) {
            if ($r['stars'] === null) {
                $good = 0;
                if (++$bad === 3) {
                    $level = max(1, $level - 1);
                    $bad = 0;
                }
                continue;
            }
            ++$solved;
            $bad = 0;
            if ((int) $r['difficulty'] >= $level && (int) $r['stars'] >= 2 && ++$good === 2) {
                $level = min(PuzzleGenerator::MAX_DIFFICULTY, $level + 1);
                $good = 0;
            }
        }

        return ['difficulty' => $level, 'solved' => $solved];
    }

    /** @param int $difficulty 0 = adaptée au joueur */
    public function create(User $user, string $mode, ?string $family, int $difficulty): Puzzle
    {
        $allowed = array_values(array_intersect(self::MODE_FAMILIES[$mode] ?? PuzzleGenerator::FAMILIES, $this->learned($user)));
        if ($family !== null ? !\in_array($family, $allowed, true) : !$allowed) {
            throw new ApiException(403, 'family_locked', 'error.family_locked');
        }
        if ($family === null) {
            $last = $this->em->getConnection()->fetchOne("SELECT family FROM puzzle WHERE owner_id = ? AND source = 'infinite' ORDER BY id DESC LIMIT 1", [$user->getId()]);
            // Pas deux fois de suite la même famille quand il y a le choix
            $pool = \count($allowed) > 1 ? array_values(array_diff($allowed, [$last])) : $allowed;
            $family = $pool[random_int(0, \count($pool) - 1)];
        }
        $difficulty = $difficulty ?: $this->levels($user)[$family]['difficulty'];

        return $this->make($user, $family, $mode === 'optimize' ? max(2, $difficulty) : $difficulty, $mode);
    }

    private function make(User $user, string $family, int $difficulty, string $mode): Puzzle
    {
        $puzzle = $this->puzzles->fromGenerated(
            $this->generator->generate($family, $difficulty, random_int(1, 2 ** 31), \in_array($mode, ['debug', 'optimize'], true) ? $mode : null),
            'infinite', $mode, $user,
        );
        $this->em->flush();
        $this->events->log('infinite_level_generated', $user, 'infinite', $puzzle->getCode(), $mode, $puzzle->getDifficulty());

        return $puzzle;
    }

    /* ---------- Survie ---------- */

    public function activeRun(User $user): ?SurvivalRun
    {
        return $this->em->getRepository(SurvivalRun::class)->findOneBy(['user' => $user, 'active' => true], ['id' => 'DESC']);
    }

    public function startSurvival(User $user): SurvivalRun
    {
        $run = $this->activeRun($user);
        if ($run === null) {
            $run = new SurvivalRun($user, $this->survivalPuzzle($user, 0));
            $this->em->persist($run);
            $this->em->flush();
        }

        return $run;
    }

    /** Passe à la mission suivante seulement si la mission en cours est réussie (résultat validé par le serveur). */
    public function advanceSurvival(User $user): SurvivalRun
    {
        $run = $this->activeRun($user) ?? throw new ApiException(404, 'no_survival', 'error.no_survival');
        if ($this->puzzles->resultOf($user, $run->getCurrent()) !== null) {
            $run->advance($this->survivalPuzzle($user, $run->getScore() + 1));
            $this->em->flush();
        }

        return $run;
    }

    public function endSurvival(User $user): SurvivalRun
    {
        $run = $this->activeRun($user) ?? throw new ApiException(404, 'no_survival', 'error.no_survival');
        // Une mission déjà réussie compte, même si le joueur s'arrête avant de demander la suivante
        if ($this->puzzles->resultOf($user, $run->getCurrent()) !== null) {
            $run->advance($run->getCurrent());
        }
        $run->end();
        $this->em->flush();

        return $run;
    }

    public function bestSurvival(User $user): int
    {
        return (int) $this->em->getConnection()->fetchOne('SELECT COALESCE(MAX(score), 0) FROM survival_run WHERE user_id = ?', [$user->getId()]);
    }

    /** Difficulté : +1 toutes les deux missions. */
    private function survivalPuzzle(User $user, int $score): Puzzle
    {
        $learned = $this->learned($user);

        return $this->make($user, $learned[$score % \count($learned)], min(PuzzleGenerator::MAX_DIFFICULTY, 1 + intdiv($score, 2)), 'survival');
    }
}
