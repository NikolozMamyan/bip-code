<?php

namespace App\Service;

use App\Entity\Level;
use App\Entity\LevelProgress;
use App\Entity\User;
use App\Exception\ApiException;
use App\Game\ProgramValidator;
use App\Game\Simulator;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Enregistre la réussite d'un niveau. Le client n'est jamais cru sur parole :
 * le programme est rejoué ici dans tous les tirages du niveau et les étoiles sont calculées par le serveur.
 */
final class ProgressService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly LevelRepository $levels,
        private readonly LevelProgressRepository $progress,
        private readonly ProgramValidator $validator,
        private readonly Simulator $simulator,
        private readonly BadgeService $badges,
    ) {}

    public function complete(User $user, Level $level, array $program): array
    {
        $track = $this->levels->findTrack($level->getTrack());
        $mine = [];
        foreach ($this->progress->findForUser($user, $level->getTrack()) as $p) {
            $mine[$p->getLevel()->getId()] = $p;
        }

        if (!$user->isAdmin() && (!$this->isUnlocked($level, $track, $mine) || !$this->requiredTrackDone($user, $level))) {
            throw new ApiException(403, 'level_locked', 'error.level_locked');
        }

        [$clean, $count] = $this->validator->validate($level, $program);
        if ($level->getMaxBlocks() !== null && $count > $level->getMaxBlocks()) {
            throw new ApiException(422, 'too_many_blocks', 'error.too_many_blocks', [], ['%count%' => $count, '%max%' => $level->getMaxBlocks()]);
        }
        $result = $this->simulator->runAllWorlds($level->getDefinition(), $clean);
        if (!$result->success) {
            throw new ApiException(422, 'simulation_failed', 'error.simulation_failed');
        }

        $before = $this->badges->earnedIds($user, $this->progress->findForUser($user));
        $stars = $level->starsFor($count);
        $entry = $mine[$level->getId()] ?? null;
        $firstTime = $entry === null;
        if ($firstTime) {
            $entry = new LevelProgress($user, $level);
            $this->em->persist($entry);
            $mine[$level->getId()] = $entry;
        }
        $newBest = $entry->recordCompletion($stars, $count, $clean);

        $trackCompleted = \count($mine) === \count($track);
        if ($trackCompleted && $level->getTrack() === 'tutorial') {
            $user->markTutorialCompleted();
        }
        $this->em->flush();
        $newBadges = array_values(array_diff($this->badges->earnedIds($user, $this->progress->findForUser($user)), $before));

        return [
            'newBadges' => $newBadges,
            'stars' => $stars,
            'blockCount' => $count,
            'firstCompletion' => $firstTime,
            'newBest' => $newBest,
            'trackCompleted' => $trackCompleted,
            'totalStars' => array_sum(array_map(static fn (LevelProgress $p) => $p->getStars(), $mine)),
        ];
    }

    /** Premier niveau d'un monde : le parcours indiqué par definition.requires (ex. le tutoriel) doit être terminé. */
    private function requiredTrackDone(User $user, Level $level): bool
    {
        $required = $level->getDefinition()['requires'] ?? null;
        if (!\is_string($required)) {
            return true;
        }

        // Progression linéaire : le dernier niveau réussi suffit (des niveaux ajoutés plus tard au parcours ne rebloquent personne)
        $track = $this->levels->findTrack($required);
        $last = end($track);
        if (!$last) {
            return true;
        }
        foreach ($this->progress->findForUser($user, $required) as $p) {
            if ($p->getLevel()->getId() === $last->getId()) {
                return true;
            }
        }

        return false;
    }

    /** @param Level[] $track @param array<int, LevelProgress> $mine */
    public function isUnlocked(Level $level, array $track, array $mine): bool
    {
        foreach ($track as $i => $l) {
            if ($l->getId() === $level->getId()) {
                if ($i === 0 || isset($mine[$track[$i - 1]->getId()])) {
                    return true;
                }
                // Déjà plus loin dans le parcours (niveau inséré après coup) : rien ne se rebloque
                foreach (\array_slice($track, $i) as $later) {
                    if (isset($mine[$later->getId()])) {
                        return true;
                    }
                }

                return false;
            }
        }

        return false;
    }
}
