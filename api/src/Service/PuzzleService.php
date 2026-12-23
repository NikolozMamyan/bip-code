<?php

namespace App\Service;

use App\Entity\DailyChallenge;
use App\Entity\Level;
use App\Entity\Puzzle;
use App\Entity\PuzzleResult;
use App\Entity\User;
use App\Exception\ApiException;
use App\Game\Generator\GeneratedPuzzle;
use App\Game\Generator\PuzzleGenerator;
use App\Game\ProgramValidator;
use App\Game\Simulator;
use App\Repository\PuzzleRepository;
use Doctrine\ORM\EntityManagerInterface;

/** Missions hors parcours : création, forme publique et enregistrement des réussites (rejouées par le serveur). */
final class PuzzleService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleRepository $puzzles,
        private readonly ProgramValidator $validator,
        private readonly Simulator $simulator,
        private readonly RewardService $rewards,
        private readonly GameCatalog $catalog,
        private readonly GameClock $clock,
        private readonly EventLog $events,
        private readonly BadgeService $badges,
    ) {}

    public function find(string $code): Puzzle
    {
        $puzzle = $this->puzzles->findOneBy(['code' => strtoupper($code)]);

        return $puzzle !== null && $puzzle->getStatus() !== 'hidden' ? $puzzle : throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
    }

    /** Prépare une mission générée (sans flush). */
    public function fromGenerated(GeneratedPuzzle $g, string $source, ?string $mode, ?User $owner): Puzzle
    {
        $puzzle = new Puzzle(PuzzleRepository::newCode(), $source, $g->definition, $g->reference, $g->optimalBlocks, $g->maxBlocks, Simulator::ENGINE_VERSION);
        $puzzle->generated($g->family, $g->difficulty, $g->seed, PuzzleGenerator::VERSION, $mode);
        $puzzle->setOwner($owner);
        $this->em->persist($puzzle);

        return $puzzle;
    }

    /** Copie figée d'un niveau du parcours : un duel garde exactement la même mission, même si le niveau change ensuite (sans flush). */
    public function fromLevel(Level $level, User $owner, array $program): Puzzle
    {
        $puzzle = new Puzzle(PuzzleRepository::newCode(), 'level', $level->getDefinition(), $program, $level->getOptimalBlocks(), $level->getMaxBlocks(), Simulator::ENGINE_VERSION);
        $scenes = array_column($this->catalog->get('worlds')['worlds'], 'scene', 'id');
        $puzzle->setContent($level->getContent() + ['scene' => $scenes[$level->getTrack()] ?? $level->getTrack()]);
        $puzzle->setOwner($owner);
        $this->em->persist($puzzle);

        return $puzzle;
    }

    /** Enregistre la solution de l'auteur, déjà validée : ni XP ni activité (sans flush). */
    public function ownResult(User $owner, Puzzle $puzzle, array $clean, int $count, int $cost): void
    {
        $result = new PuzzleResult($owner, $puzzle);
        $result->record(Level::stars($count, $puzzle->getOptimalBlocks()), $count, $cost, $clean, true);
        $this->em->persist($result);
    }

    /** Même forme qu'un niveau du parcours : les clients affichent tout avec le même écran. */
    public function present(Puzzle $puzzle, string $locale, ?PuzzleResult $mine = null): array
    {
        $family = $puzzle->getFamily() === null ? null : $this->catalog->family($puzzle->getFamily());

        return [
            'slug' => $puzzle->getCode(),
            'track' => $family['scene'] ?? $puzzle->getContent()['scene'] ?? 'world1',
            'position' => 1,
            'optimalBlocks' => $puzzle->getOptimalBlocks(),
            'maxBlocks' => $puzzle->getMaxBlocks(),
            'definition' => $puzzle->getDefinition(),
            'content' => $puzzle->getContent() !== null ? Level::localize($puzzle->getContent(), $locale) : $this->familyContent($puzzle, $family ?? [], $locale),
            'source' => $puzzle->getSource(),
            'mode' => $puzzle->getMode(),
            'family' => $puzzle->getFamily(),
            'difficulty' => $puzzle->getDifficulty(),
            'author' => $puzzle->getSource() === 'creator' ? $puzzle->getOwner()?->getDisplayName() : null,
            'result' => $mine === null ? null : [
                'stars' => $mine->getStars(),
                'blocks' => $mine->getBlocks(),
                'cost' => $mine->getCost(),
                'program' => $mine->getProgram(),
                'completions' => $mine->getCompletions(),
            ],
        ];
    }

    public function resultOf(User $user, Puzzle $puzzle): ?PuzzleResult
    {
        return $this->em->getRepository(PuzzleResult::class)->findOneBy(['user' => $user, 'puzzle' => $puzzle]);
    }

    private function familyContent(Puzzle $puzzle, array $family, string $locale): array
    {
        $t = GameCatalog::texts($family, $locale);
        $content = [
            'num' => (string) $puzzle->getDifficulty(),
            'color' => $family['color'],
            'name' => $t['names'][(int) $puzzle->getSeed() % \count($t['names'])],
            'checks' => array_map(static fn (string $text, array $rule) => ['t' => $text, 'rule' => $rule], $t['checks'], $family['rules']),
        ] + $t;
        unset($content['names']);
        if ($puzzle->getMode() === 'debug') {
            $all = $this->catalog->get('families')['debug'];
            $debug = $all[$locale] ?? $all['en'];
            $content['name'] = $debug['prefix'].$content['name'];
            $content['intro'] = $debug['intro'];
            $content['mission'] = $debug['mission'].' '.$content['mission'];
        }

        return $content;
    }

    /**
     * Rejoue un programme dans tous les tirages.
     *
     * @return array{0: array, 1: int, 2: int} programme nettoyé, blocs, coût
     */
    public function judge(array $definition, ?int $maxBlocks, array $program): array
    {
        [$clean, $count] = $this->validator->validate($definition, $program);
        if ($maxBlocks !== null && $count > $maxBlocks) {
            throw new ApiException(422, 'too_many_blocks', 'error.too_many_blocks', [], ['%count%' => $count, '%max%' => $maxBlocks]);
        }
        $run = $this->simulator->runAllWorlds($definition, $clean);
        if (!$run->success) {
            throw new ApiException(422, 'simulation_failed', 'error.simulation_failed');
        }

        return [$clean, $count, $run->cost];
    }

    public function complete(User $user, Puzzle $puzzle, array $program): array
    {
        [$clean, $count, $cost] = $this->judge($puzzle->getDefinition(), $puzzle->getMaxBlocks(), $program);

        return $this->em->wrapInTransaction(function () use ($user, $puzzle, $clean, $count, $cost): array {
            // Deux envois simultanés du même joueur passent l'un après l'autre
            $this->rewards->lock($user);
            $result = $this->resultOf($user, $puzzle);
            $first = $result === null;
            if ($first) {
                $result = new PuzzleResult($user, $puzzle);
                $this->em->persist($result);
            }
            $source = $puzzle->getSource();
            $daily = $source === 'daily' ? $this->em->getRepository(DailyChallenge::class)->findOneBy(['puzzle' => $puzzle]) : null;
            $onTime = $daily !== null && $daily->getDay()->format('Y-m-d') === $this->clock->today()->format('Y-m-d');
            $stars = Level::stars($count, $puzzle->getOptimalBlocks());
            $newBest = $result->record($stars, $count, $cost, $clean, $daily === null || $onTime);
            $this->em->flush();

            $xp = $this->catalog->get('progression')['xp'];
            $code = $puzzle->getCode();
            $gains = match (true) {
                $onTime => [['daily', 'daily:'.$daily->getDay()->format('Y-m-d').':'.$daily->getTier(), $xp['daily'][$daily->getTier()]]],
                $source === 'infinite', $source === 'daily' => [['infinite', "puzzle:$code", $xp['infinite'][$puzzle->getDifficulty() - 1], $xp['infiniteDailyCap']]],
                // Sa propre mission ne rapporte rien à son auteur
                \in_array($source, ['level', 'creator'], true) && $puzzle->getOwner() !== $user => [['duel', "puzzle:$code", $xp['duel'], $xp['duelDailyCap']]],
                $source === 'course' => [['course', "puzzle:$code", $xp['course']]],
                default => [],
            };
            // Un défi d'archive ne compte pas comme « défi du jour » dans les expéditions
            $tags = [...RewardService::tags($puzzle->getDefinition(), $clean, $stars, $puzzle->getMaxBlocks()), $daily !== null && !$onTime ? 'archive' : $source];
            if ($newBest && !$first) {
                $tags[] = 'record';
            }
            $badges = [];
            if ($source === 'course') {
                $before = $this->badges->earnedIds($user);
                $this->badges->secureCourses($user);
                $badges = array_values(array_diff($this->badges->earnedIds($user), $before));
            }
            $rewards = $this->rewards->success($user, $source, $code, $tags, $gains);
            match ($source) {
                'daily' => $this->events->log('daily_challenge_completed', $user, 'daily', $code, $daily?->getTier(), $count),
                'infinite' => $this->events->log('infinite_level_completed', $user, 'infinite', $code, $puzzle->getMode(), $count),
                default => $this->events->log('level_completed', $user, \in_array($source, ['creator', 'course'], true) ? $source : 'arena', $code, $first ? 'first' : 'replay', $count),
            };

            return [
                'stars' => $stars,
                'blockCount' => $count,
                'cost' => $cost,
                'firstCompletion' => $first,
                'newBest' => $newBest,
                'best' => ['blocks' => $result->getBlocks(), 'cost' => $result->getCost()],
                'newBadges' => $badges,
                'rewards' => $rewards,
            ];
        });
    }

    /**
     * Classement d'un puzzle : blocs puis actions de Bip ; ex æquo au même rang, admins exclus. Le temps passé ne compte pas.
     *
     * @return array{entries: list<array>, total: int, me: ?array}
     */
    public function ranking(Puzzle $puzzle, User $me, int $limit = 50): array
    {
        $rows = $this->em->getConnection()->fetchAllAssociative(<<<'SQL'
            SELECT u.id, u.display_name, u.avatar, u.guest, r.ranked_blocks AS blocks, r.ranked_cost AS cost,
                   RANK() OVER (ORDER BY r.ranked_blocks, r.ranked_cost) AS place
            FROM puzzle_result r JOIN `user` u ON u.id = r.user_id
            WHERE r.puzzle_id = ? AND r.ranked_blocks IS NOT NULL AND u.admin = 0
            ORDER BY place, r.first_completed_at
            SQL, [$puzzle->getId()]);
        $all = array_map(static fn (array $r) => [
            'rank' => (int) $r['place'],
            'displayName' => $r['display_name'],
            'avatar' => $r['avatar'],
            'guest' => (bool) $r['guest'],
            'blocks' => (int) $r['blocks'],
            'cost' => (int) $r['cost'],
            'me' => (int) $r['id'] === $me->getId(),
        ], $rows);

        return [
            'entries' => \array_slice($all, 0, $limit),
            'total' => \count($all),
            'me' => array_values(array_filter($all, static fn (array $r) => $r['me']))[0] ?? null,
        ];
    }
}
