<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Statistiques de jeu pour les admins : retour des joueurs, missions, modes. Les comptes admin sont toujours exclus. */
final class InsightService
{
    /** Jours de retour observés après l'arrivée. */
    public const DAYS = [1, 3, 7, 14, 30];

    public function __construct(private readonly Connection $db, private readonly GameClock $clock) {}

    /**
     * Rétention par semaine d'arrivée : part des joueurs revenus jouer exactement N jours après leur création.
     * `eligible` : joueurs arrivés depuis assez longtemps pour que leur jour N soit terminé. 0 éligible = trop tôt, pas « 0 % ».
     *
     * @return list<array{week: string, size: int, days: array<int, array{eligible: int, returned: int}>}>
     */
    public function retention(int $days): array
    {
        $since = $this->since($days);
        $users = $this->db->fetchAllKeyValue('SELECT id, DATE(created_at) FROM `user` WHERE admin = 0 AND created_at >= ?', [$since]);
        $active = [];
        foreach ($this->db->fetchAllNumeric(
            'SELECT a.user_id, a.day FROM player_activity a JOIN `user` u ON u.id = a.user_id WHERE u.admin = 0 AND u.created_at >= :s
             UNION SELECT e.user_id, DATE(e.created_at) FROM game_event e JOIN `user` u ON u.id = e.user_id WHERE u.admin = 0 AND u.created_at >= :s',
            ['s' => $since],
        ) as [$id, $day]) {
            $active[$id][$day] = true;
        }

        return self::cohorts($users, $active, $this->clock->today());
    }

    /**
     * @param array<int, string>              $users  joueur => jour d'arrivée (Y-m-d)
     * @param array<int, array<string, true>> $active joueur => jours joués
     */
    public static function cohorts(array $users, array $active, \DateTimeImmutable $today): array
    {
        $now = $today->format('Y-m-d');
        $out = [];
        foreach ($users as $id => $day) {
            $start = new \DateTimeImmutable($day);
            $week = GameClock::monday($start)->format('Y-m-d');
            $out[$week] ??= ['week' => $week, 'size' => 0, 'days' => array_fill_keys(self::DAYS, ['eligible' => 0, 'returned' => 0])];
            ++$out[$week]['size'];
            foreach (self::DAYS as $n) {
                $target = $start->modify("+$n days")->format('Y-m-d');
                if ($target < $now) {
                    ++$out[$week]['days'][$n]['eligible'];
                    $out[$week]['days'][$n]['returned'] += isset($active[$id][$target]) ? 1 : 0;
                }
            }
        }
        krsort($out);

        return array_values($out);
    }

    /** Missions les plus ouvertes, avec réussites, échecs, indices et abandons (en nombre de joueurs, sauf `fails`). */
    public function missions(int $days, int $limit = 100): array
    {
        return array_map(self::ints(...), $this->db->fetchAllAssociative(<<<SQL
            SELECT e.mode, e.ref,
                   COUNT(DISTINCT CASE WHEN e.name = 'level_started' THEN COALESCE(e.user_id, e.session_id) END) AS started,
                   COUNT(DISTINCT CASE WHEN e.name IN ('level_completed', 'infinite_level_completed', 'daily_challenge_completed') THEN e.user_id END) AS completed,
                   SUM(e.name = 'program_failed') AS fails,
                   COUNT(DISTINCT CASE WHEN e.name = 'hint_used' THEN COALESCE(e.user_id, e.session_id) END) AS hints,
                   COUNT(DISTINCT CASE WHEN e.name = 'level_abandoned' THEN COALESCE(e.user_id, e.session_id) END) AS abandoned
            FROM game_event e LEFT JOIN `user` u ON u.id = e.user_id
            WHERE e.created_at >= ? AND e.ref IS NOT NULL AND e.mode IN ('adventure', 'daily') AND COALESCE(u.admin, 0) = 0
            GROUP BY e.mode, e.ref HAVING started > 0 OR completed > 0 ORDER BY started DESC, e.ref LIMIT $limit
            SQL, [$this->since($days)]));
    }

    /** Joueurs distincts par mode. */
    public function modes(int $days): array
    {
        return array_map(self::ints(...), $this->db->fetchAllAssociative(<<<'SQL'
            SELECT a.kind AS mode, COUNT(DISTINCT a.user_id) AS players, COUNT(*) AS wins
            FROM player_activity a JOIN `user` u ON u.id = a.user_id
            WHERE a.created_at >= ? AND u.admin = 0 GROUP BY a.kind ORDER BY players DESC
            SQL, [$this->since($days)]));
    }

    /** Raisons d'échec les plus fréquentes. */
    public function failures(int $days): array
    {
        return array_map(self::ints(...), $this->db->fetchAllAssociative(<<<'SQL'
            SELECT e.detail AS reason, COUNT(*) AS total FROM game_event e LEFT JOIN `user` u ON u.id = e.user_id
            WHERE e.name = 'program_failed' AND e.created_at >= ? AND e.detail IS NOT NULL AND COALESCE(u.admin, 0) = 0
            GROUP BY e.detail ORDER BY total DESC LIMIT 12
            SQL, [$this->since($days)]));
    }

    /** Premier événement enregistré : avant cette date, les compteurs de missions sont absents et non nuls. */
    public function trackedSince(): ?string
    {
        $d = $this->db->fetchOne('SELECT MIN(created_at) FROM game_event');

        return $d ? substr((string) $d, 0, 10) : null;
    }

    private function since(int $days): string
    {
        return $days > 0 ? $this->clock->today()->modify("-$days days")->format('Y-m-d 00:00:00') : '2000-01-01 00:00:00';
    }

    private static function ints(array $row): array
    {
        return array_map(static fn ($v) => \is_string($v) && ctype_digit($v) ? (int) $v : $v, $row);
    }
}
