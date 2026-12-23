<?php

namespace App\Service;

use App\Entity\User;

/**
 * Point de passage unique après une réussite validée : activité du jour, XP, série, expédition.
 * À appeler dans la transaction qui enregistre le résultat.
 */
final class RewardService
{
    public function __construct(
        private readonly XpService $xp,
        private readonly ActivityService $activity,
        private readonly GameCatalog $catalog,
        private readonly FeatureFlags $flags,
        private readonly EventLog $events,
        private readonly CrystalService $crystals,
    ) {}

    /** Un seul enregistrement à la fois par joueur. */
    public function lock(User $user): void
    {
        $this->xp->lock($user);
    }

    /**
     * @param string[] $tags
     * @param list<array{0: string, 1: string, 2: int, 3?: int|null}> $gains [type, clé, XP, plafond du jour]
     *
     * @param string[] $newBadges badges gagnés avec cette réussite : un monde terminé rapporte des cristaux
     *
     * @return array{xp: array, crystals: int, streak: array, expedition: ?array, items: list<array{kind: string, amount: int}>}
     */
    public function success(User $user, string $kind, string $ref, array $tags, array $gains, array $newBadges = []): array
    {
        $this->xp->lock($user);
        $before = $this->xp->total($user);
        $crystals = $this->crystals->earned($user);
        $config = $this->catalog->get('progression');
        $items = [];
        $give = function (string $kind, string $key, int $amount, ?int $cap = null) use ($user, &$items): bool {
            $got = $this->xp->award($user, $kind, $key, $amount, $cap);
            if ($got) {
                $items[$kind] = ($items[$kind] ?? 0) + $got;
            }

            return $got > 0;
        };
        foreach ($gains as $gain) {
            $give(...$gain);
        }
        $this->activity->record($user, $kind, $ref, $tags);

        $streak = $this->activity->streak($user);
        foreach ($config['xp']['streak'] as $days => $amount) {
            if ($streak['current'] >= (int) $days) {
                $give('streak', "streak:$days", $amount);
            }
        }
        $expedition = null;
        if ($this->flags->isOn('expeditions')) {
            $expedition = $this->activity->expedition($user);
            if ($expedition['completed'] && $give('expedition', "expedition:{$expedition['week']}", $config['xp']['expedition'])) {
                $this->events->log('weekly_expedition_completed', $user, 'hub', $expedition['id']);
                $expedition['justCompleted'] = true;
            }
        }
        $monthly = $this->activity->monthly($user);
        if ($monthly !== null && $monthly['completed']) {
            $give('monthly', "monthly:{$monthly['month']}", $monthly['reward']);
        }
        $total = $this->xp->total($user);
        $level = $this->xp->level($total);

        return [
            'xp' => ['gained' => $total - $before, 'levelUp' => $level['level'] > $this->xp->playerLevel($before)] + $level,
            // Cachés tant que l'atelier, où ils se dépensent, est éteint
            'crystals' => $this->flags->isOn('home')
                ? $this->crystals->earned($user) - $crystals + $config['crystals']['world'] * \count(array_intersect($newBadges, $config['crystals']['worldBadges']))
                : 0,
            'items' => array_map(static fn (string $k, int $n) => ['kind' => $k, 'amount' => $n], array_keys($items), $items),
            'streak' => array_diff_key($streak, ['days' => 1]),
            'expedition' => $expedition,
        ];
    }

    /** Étiquettes d'un programme réussi, pour les objectifs d'expédition. @return string[] */
    public static function tags(array $definition, array $program, int $stars, ?int $maxBlocks): array
    {
        $kinds = [];
        $walk = static function (array $list) use (&$walk, &$kinds): void {
            foreach ($list as $b) {
                $kinds[$b['k']] = true;
                foreach (['body', 'then', 'other'] as $br) {
                    $walk($b[$br] ?? []);
                }
            }
        };
        $walk($program);

        return array_keys(array_filter([
            'loop' => isset($kinds['repeat']) || isset($kinds['loopwhile']) || isset($kinds['foreach']),
            'cond' => isset($kinds['cond']),
            'var' => (bool) array_intersect_key($kinds, array_flip(['setvar', 'read', 'calc', 'setr'])),
            'multi' => \count($definition['worlds'] ?? []) > 1,
            'perfect' => $stars === 3,
            'limited' => $maxBlocks !== null,
            'debug' => isset($definition['starter']),
        ]));
    }
}
