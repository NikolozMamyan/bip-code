<?php

namespace App\Service;

use App\Entity\User;
use Doctrine\DBAL\Connection;

/** Jours de pratique (une journée compte dès une réussite validée) et objectifs de la semaine. */
final class ActivityService
{
    /** Objectif : 5 jours sur 7. Deux jours de repos sur 7 ne cassent jamais la série. */
    public const REST_DAYS = 2;

    public function __construct(
        private readonly Connection $db,
        private readonly GameClock $clock,
        private readonly GameCatalog $catalog,
    ) {}

    /** @param string[] $tags */
    public function record(User $user, string $kind, string $ref, array $tags): void
    {
        $key = [$user->getId(), $this->clock->today()->format('Y-m-d'), $ref];
        $old = $this->db->fetchOne('SELECT tags FROM player_activity WHERE user_id = ? AND day = ? AND ref = ?', $key);
        if ($old === false) {
            $this->db->executeStatement(
                'INSERT IGNORE INTO player_activity (user_id, day, ref, kind, tags, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                [...$key, $kind, implode(',', array_unique($tags)), (new \DateTimeImmutable())->format('Y-m-d H:i:s')],
            );

            return;
        }
        $all = implode(',', array_unique(array_filter([...explode(',', (string) $old), ...$tags])));
        $this->db->executeStatement('UPDATE player_activity SET tags = ? WHERE user_id = ? AND day = ? AND ref = ?', [$all, ...$key]);
    }

    /** @return array{current: int, best: int, today: bool, restLeft: int, week: int, goal: int, days: string[]} */
    public function streak(User $user): array
    {
        $days = $this->db->fetchFirstColumn('SELECT DISTINCT day FROM player_activity WHERE user_id = ? ORDER BY day', [$user->getId()]);

        return self::computeStreak($days, $this->clock->today());
    }

    /**
     * @param string[] $days jours pratiqués (Y-m-d), triés
     *
     * @return array{current: int, best: int, today: bool, restLeft: int, week: int, goal: int, days: string[]}
     */
    public static function computeStreak(array $days, \DateTimeImmutable $today): array
    {
        $num = static fn (string $d): int => intdiv((int) (new \DateTimeImmutable($d.' UTC'))->format('U'), 86400);
        $now = $num($today->format('Y-m-d'));
        $chain = [];
        $best = 0;
        // Jours manqués sur les 7 jours finissant à $until, sans compter ce qui précède le début de la série
        $missed = static function (array $chain, int $until): int {
            $from = max($chain[0], $until - 6);

            return $until - $from + 1 - \count(array_filter($chain, static fn (int $d) => $d >= $from && $d <= $until));
        };
        foreach (array_map($num, $days) as $d) {
            if ($chain && $missed([...$chain, $d], $d) > self::REST_DAYS) {
                $chain = [];
            }
            $chain[] = $d;
            $best = max($best, \count($chain));
        }
        $rest = self::REST_DAYS;
        $active = \in_array($now, $chain, true);
        if ($chain) {
            $lost = $missed($chain, $active ? $now : $now - 1);
            if ($now - 1 > end($chain) + self::REST_DAYS || $lost > self::REST_DAYS) {
                $chain = [];
            } else {
                $rest = self::REST_DAYS - $lost;
            }
        }
        $monday = GameClock::monday($today)->format('Y-m-d');

        return [
            'current' => \count($chain),
            'best' => $best,
            'today' => $active,
            'restLeft' => $rest,
            'week' => \count(array_filter($days, static fn (string $d) => $d >= $monday)),
            'goal' => 7 - self::REST_DAYS,
            'days' => array_values(array_filter($days, static fn (string $d) => $d >= $today->modify('-41 days')->format('Y-m-d'))),
        ];
    }

    /** L'événement du mois, s'il y en a un : missions différentes réussies par le joueur depuis le 1er. */
    public function monthly(User $user, ?string $locale = null): ?array
    {
        $today = $this->clock->today();
        $row = $this->db->fetchAssociative('SELECT month, goal, reward, texts FROM monthly_event WHERE month = ?', [$today->format('Y-m')]);
        if ($row === false) {
            return null;
        }
        $n = (int) $this->db->fetchOne('SELECT COUNT(DISTINCT ref) FROM player_activity WHERE user_id = ? AND day >= ?', [$user->getId(), $today->format('Y-m-01')]);

        return [
            'month' => $row['month'],
            'current' => min($n, (int) $row['goal']),
            'target' => (int) $row['goal'],
            'completed' => $n >= (int) $row['goal'],
            'reward' => (int) $row['reward'],
        ] + ($locale === null ? [] : GameCatalog::texts(['i18n' => json_decode($row['texts'], true)], $locale));
    }

    /** L'expédition de la semaine : la même pour tous, choisie à tour de rôle dans le catalogue. */
    public function expedition(User $user, ?string $locale = null): array
    {
        $today = $this->clock->today();
        $monday = GameClock::monday($today);
        $all = $this->catalog->get('expeditions')['expeditions'];
        $template = $all[intdiv((int) (new \DateTimeImmutable($monday->format('Y-m-d').' UTC'))->format('U'), 7 * 86400) % \count($all)];
        $rows = $this->db->fetchFirstColumn('SELECT tags FROM player_activity WHERE user_id = ? AND day >= ?', [$user->getId(), $monday->format('Y-m-d')]);
        $tags = array_map(static fn (string $t) => explode(',', $t), $rows);
        $objectives = array_map(static function (array $o) use ($tags): array {
            $n = $o['tag'] === 'any' ? \count($tags) : \count(array_filter($tags, static fn (array $t) => \in_array($o['tag'], $t, true)));

            return ['tag' => $o['tag'], 'current' => min($n, $o['count']), 'target' => $o['count']];
        }, $template['objectives']);

        return [
            'id' => $template['id'],
            'week' => GameClock::week($today),
            'endsAt' => (new \DateTimeImmutable($monday->modify('+7 days')->format('Y-m-d'), new \DateTimeZone(GameClock::TIMEZONE)))->format(\DATE_ATOM),
            'objectives' => $objectives,
            'completed' => !array_filter($objectives, static fn (array $o) => $o['current'] < $o['target']),
            'reward' => $this->catalog->get('progression')['xp']['expedition'],
        ] + ($locale === null ? [] : GameCatalog::texts($template, $locale));
    }
}
