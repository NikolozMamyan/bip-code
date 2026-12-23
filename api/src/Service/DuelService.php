<?php

namespace App\Service;

use App\Entity\Duel;
use App\Entity\DuelPlayer;
use App\Entity\LevelProgress;
use App\Entity\Puzzle;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use App\Repository\PuzzleRepository;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\ORM\EntityManagerInterface;

/** Duels et tournois privés : mêmes missions pour tous, classement calculé par le serveur, sans limite de temps. */
final class DuelService
{
    public const MAX_PUZZLES = 5;
    public const MAX_PLAYERS = 50;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleRepository $puzzles,
        private readonly LevelRepository $levels,
        private readonly LevelProgressRepository $progress,
        private readonly PuzzleService $puzzleService,
        private readonly EventLog $events,
    ) {}

    public function find(string $code): Duel
    {
        return $this->em->getRepository(Duel::class)->findOneBy(['code' => strtoupper($code)]) ?? throw new ApiException(404, 'duel_gone', 'error.duel_gone');
    }

    /**
     * On ne défie que sur des missions qu'on a soi-même réussies.
     *
     * @param list<array{level?: string, puzzle?: string}> $items
     */
    public function create(User $owner, array $items): Duel
    {
        return $this->em->wrapInTransaction(function () use ($owner, $items): Duel {
            $puzzles = array_map(fn (array $item) => isset($item['level']) ? $this->copyLevel($owner, $item['level']) : $this->own($owner, (string) ($item['puzzle'] ?? '')), $items);
            $this->em->flush();
            if (\count(array_unique(array_map(static fn (Puzzle $p) => $p->getId(), $puzzles))) !== \count($puzzles)) {
                throw new ApiException(422, 'duel_invalid', 'error.duel_invalid');
            }
            $duel = new Duel($owner, $puzzles);
            $this->em->persist($duel);
            $this->em->persist(new DuelPlayer($duel, $owner));
            $this->em->flush();
            $this->events->log('arena_challenge_created', $owner, 'arena', $duel->getCode(), null, \count($puzzles));

            return $duel;
        });
    }

    private function copyLevel(User $owner, string $slug): Puzzle
    {
        $level = $this->levels->findOneBy(['slug' => $slug]);
        $mine = $level === null ? null : $this->progress->findOneBy(['user' => $owner, 'level' => $level]);
        if (!$mine instanceof LevelProgress) {
            throw new ApiException(422, 'duel_not_solved', 'error.duel_not_solved');
        }
        // Rejouée avec les règles actuelles : le score de départ est exact
        [$clean, $count, $cost] = $this->puzzleService->judge($level->getDefinition(), $level->getMaxBlocks(), $mine->getBestProgram());
        $puzzle = $this->puzzleService->fromLevel($level, $owner, $clean);
        $this->puzzleService->ownResult($owner, $puzzle, $clean, $count, $cost);

        return $puzzle;
    }

    private function own(User $owner, string $code): Puzzle
    {
        $puzzle = $this->puzzleService->find($code);
        // Le défi du jour a son propre classement : ses solutions ne doivent pas circuler. Un parcours ne s'ouvre pas par un duel.
        if (\in_array($puzzle->getSource(), ['daily', 'course'], true) || $this->puzzleService->resultOf($owner, $puzzle) === null) {
            throw new ApiException(422, 'duel_not_solved', 'error.duel_not_solved');
        }

        return $puzzle;
    }

    public function join(Duel $duel, User $user): void
    {
        if ($this->isPlayer($duel, $user)) {
            return;
        }
        $this->em->wrapInTransaction(function () use ($duel, $user): void {
            $db = $this->em->getConnection();
            $db->fetchOne('SELECT id FROM duel WHERE id = ? FOR UPDATE', [$duel->getId()]);
            if ((int) $db->fetchOne('SELECT COUNT(*) FROM duel_player WHERE duel_id = ?', [$duel->getId()]) >= self::MAX_PLAYERS) {
                throw new ApiException(409, 'duel_full', 'error.duel_full');
            }
            $db->executeStatement('INSERT IGNORE INTO duel_player (duel_id, user_id, joined_at) VALUES (?, ?, ?)', [$duel->getId(), $user->getId(), (new \DateTimeImmutable())->format('Y-m-d H:i:s')]);
        });
    }

    public function isPlayer(Duel $duel, User $user): bool
    {
        return $this->em->getRepository(DuelPlayer::class)->count(['duel' => $duel, 'user' => $user]) > 0;
    }

    /** Duel complet : missions, participants classés. Les scores sont visibles, jamais les programmes. */
    public function present(Duel $duel, User $me, string $locale): array
    {
        $puzzles = $this->ordered($duel);
        $scores = $this->scores([$duel->getId() => $duel->getPuzzles()])[$duel->getId()] ?? [];
        $mine = [];
        foreach ($scores as $row) {
            if ($row['uid'] === $me->getId()) {
                $mine = $row['byPuzzle'];
            }
        }

        return [
            'code' => $duel->getCode(),
            'owner' => $duel->getOwner()?->getDisplayName(),
            'mine' => $duel->getOwner() === $me,
            'joined' => $this->isPlayer($duel, $me),
            'createdAt' => $duel->getCreatedAt()->format(\DATE_ATOM),
            'puzzles' => array_map(function (Puzzle $p) use ($locale, $mine): array {
                $full = $this->puzzleService->present($p, $locale);

                return [
                    'code' => $p->getCode(),
                    'name' => $full['content']['name'],
                    'concept' => $full['content']['concept'],
                    'color' => $full['content']['color'],
                    'done' => isset($mine[$p->getId()]) ? ['stars' => $mine[$p->getId()]['stars'], 'blocks' => $mine[$p->getId()]['blocks']] : null,
                ];
            }, $puzzles),
            'players' => array_map(static fn (array $r) => array_diff_key($r, ['uid' => 1, 'byPuzzle' => 1]) + ['me' => $r['uid'] === $me->getId()], $scores),
        ];
    }

    /** Mes duels, du plus récent au plus ancien. */
    public function history(User $me, int $limit = 30): array
    {
        $rows = $this->em->getConnection()->fetchAllAssociative(<<<SQL
            SELECT d.id, d.code, d.puzzles, d.created_at, d.owner_id, u.display_name FROM duel d
            JOIN duel_player p ON p.duel_id = d.id LEFT JOIN `user` u ON u.id = d.owner_id
            WHERE p.user_id = ? ORDER BY d.id DESC LIMIT $limit
            SQL, [$me->getId()]);
        $puzzles = array_column($rows, 'puzzles', 'id');
        $scores = $this->scores(array_map(static fn (string $j) => json_decode($j, true), $puzzles));

        return array_map(static function (array $r) use ($scores, $me): array {
            $list = $scores[$r['id']] ?? [];
            $mine = array_values(array_filter($list, static fn (array $s) => $s['uid'] === $me->getId()))[0] ?? null;

            return [
                'code' => $r['code'],
                'owner' => $r['display_name'],
                'mine' => (int) $r['owner_id'] === $me->getId(),
                'missions' => \count(json_decode($r['puzzles'], true)),
                'players' => \count($list),
                'finished' => \count(array_filter($list, static fn (array $s) => $s['solved'] > 0)),
                'rank' => $mine['rank'] ?? null,
                'createdAt' => str_replace(' ', 'T', $r['created_at']),
            ];
        }, $rows);
    }

    /**
     * Solutions des autres sur une mission réussie. Les regarder fige son propre score de classement.
     */
    public function solutions(Duel $duel, string $code, User $me): array
    {
        $puzzle = $this->puzzleService->find($code);
        if (!$this->isPlayer($duel, $me) || !\in_array($puzzle->getId(), $duel->getPuzzles(), true)) {
            throw new ApiException(404, 'duel_gone', 'error.duel_gone');
        }
        $mine = $this->puzzleService->resultOf($me, $puzzle) ?? throw new ApiException(403, 'duel_solve_first', 'error.duel_solve_first');
        $mine->seeSolutions();
        $this->em->flush();

        return array_map(static fn (array $r) => [
            'displayName' => $r['display_name'],
            'avatar' => $r['avatar'],
            'blocks' => (int) $r['blocks'],
            'cost' => (int) $r['cost'],
            'program' => json_decode($r['program'], true),
            'me' => (int) $r['id'] === $me->getId(),
        ], $this->em->getConnection()->fetchAllAssociative(<<<'SQL'
            SELECT u.id, u.display_name, u.avatar, r.blocks, r.cost, r.program FROM puzzle_result r
            JOIN duel_player p ON p.user_id = r.user_id AND p.duel_id = ? JOIN `user` u ON u.id = r.user_id
            WHERE r.puzzle_id = ? ORDER BY r.blocks, r.cost, r.first_completed_at LIMIT 20
            SQL, [$duel->getId(), $puzzle->getId()]));
    }

    /** @return Puzzle[] dans l'ordre du duel, sans les missions retirées */
    private function ordered(Duel $duel): array
    {
        $byId = [];
        foreach ($this->puzzles->findBy(['id' => $duel->getPuzzles()]) as $p) {
            $byId[$p->getId()] = $p;
        }

        return array_values(array_filter(array_map(static fn (int $id) => $byId[$id] ?? null, $duel->getPuzzles()), static fn (?Puzzle $p) => $p !== null && $p->getStatus() !== 'hidden'));
    }

    /**
     * Classement : missions réussies, puis total de blocs, puis actions de Bip. Le temps passé ne compte pas ; ex æquo au même rang.
     *
     * @param array<int, int[]> $duels duel => puzzles
     *
     * @return array<int, list<array>>
     */
    private function scores(array $duels): array
    {
        if (!$duels) {
            return [];
        }
        $db = $this->em->getConnection();
        $results = [];
        foreach ($db->fetchAllAssociative(
            'SELECT puzzle_id, user_id, stars, ranked_blocks, ranked_cost FROM puzzle_result WHERE ranked_blocks IS NOT NULL AND puzzle_id IN (?) AND user_id IN (SELECT user_id FROM duel_player WHERE duel_id IN (?))',
            [array_values(array_unique(array_merge(...array_values($duels)))), array_keys($duels)],
            [ArrayParameterType::INTEGER, ArrayParameterType::INTEGER],
        ) as $r) {
            $results[$r['user_id']][$r['puzzle_id']] = ['stars' => (int) $r['stars'], 'blocks' => (int) $r['ranked_blocks'], 'cost' => (int) $r['ranked_cost']];
        }
        $out = [];
        foreach ($db->fetchAllAssociative(
            'SELECT p.duel_id, u.id, u.display_name, u.avatar, u.guest FROM duel_player p JOIN `user` u ON u.id = p.user_id WHERE p.duel_id IN (?) ORDER BY p.id',
            [array_keys($duels)], [ArrayParameterType::INTEGER],
        ) as $p) {
            $done = array_intersect_key($results[$p['id']] ?? [], array_flip($duels[$p['duel_id']]));
            $out[$p['duel_id']][] = [
                'uid' => (int) $p['id'],
                'displayName' => $p['display_name'],
                'avatar' => $p['avatar'],
                'guest' => (bool) $p['guest'],
                'solved' => \count($done),
                'blocks' => array_sum(array_column($done, 'blocks')),
                'cost' => array_sum(array_column($done, 'cost')),
                'byPuzzle' => $done,
            ];
        }

        return array_map(self::rank(...), $out);
    }

    /** @param list<array{solved: int, blocks: int, cost: int}> $rows */
    public static function rank(array $rows): array
    {
        $key = static fn (array $r) => [-$r['solved'], $r['blocks'], $r['cost']];
        usort($rows, static fn (array $a, array $b) => $key($a) <=> $key($b));
        foreach ($rows as $i => $r) {
            $tied = $i > 0 && $key($rows[$i - 1]) === $key($r);
            $rows[$i]['rank'] = $r['solved'] === 0 ? null : ($tied ? $rows[$i - 1]['rank'] : $i + 1);
        }

        return $rows;
    }
}
