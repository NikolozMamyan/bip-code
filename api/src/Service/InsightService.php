<?php

namespace App\Service;

use App\Entity\Visit;
use Doctrine\DBAL\Connection;

/** Statistiques de jeu pour les admins : retour des joueurs, missions, modes. Les admins et les joueurs écartés dans l'Audience sont toujours exclus. */
final class InsightService
{
    /** Jours de retour observés après l'arrivée. */
    public const DAYS = [1, 3, 7, 14, 30];

    /** SQL (alias u) : ni admin, ni joueur marqué « c'est moi » ou retiré dans l'onglet Audience. */
    private string $counted = 'COALESCE(u.admin, 0) = 0 AND NOT EXISTS (SELECT 1 FROM visit x WHERE x.user_id = u.id AND x.mark IS NOT NULL)';

    public function __construct(private readonly Connection $db, private readonly GameClock $clock, private readonly GameCatalog $catalog) {}

    /**
     * Rétention par semaine d'arrivée : part des joueurs revenus jouer exactement N jours après leur création.
     * `eligible` : joueurs arrivés depuis assez longtemps pour que leur jour N soit terminé. 0 éligible = trop tôt, pas « 0 % ».
     *
     * @return list<array{week: string, size: int, days: array<int, array{eligible: int, returned: int}>}>
     */
    public function retention(int $days): array
    {
        $since = $this->since($days);
        $users = $this->db->fetchAllKeyValue("SELECT id, DATE(created_at) FROM `user` u WHERE {$this->counted} AND created_at >= ?", [$since]);
        $active = [];
        foreach ($this->db->fetchAllNumeric(
            "SELECT a.user_id, a.day FROM player_activity a JOIN `user` u ON u.id = a.user_id WHERE {$this->counted} AND u.created_at >= :s
             UNION SELECT e.user_id, DATE(e.created_at) FROM game_event e JOIN `user` u ON u.id = e.user_id WHERE {$this->counted} AND u.created_at >= :s",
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
            WHERE e.created_at >= ? AND e.ref IS NOT NULL AND e.mode IN ('adventure', 'daily') AND {$this->counted}
            GROUP BY e.mode, e.ref HAVING started > 0 OR completed > 0 ORDER BY started DESC, e.ref LIMIT $limit
            SQL, [$this->since($days)]));
    }

    /**
     * Entonnoir par source : ce que deviennent les visiteurs arrivés pendant la période, jusqu'à aujourd'hui.
     * Une ligne par navigateur, comme dans l'onglet Audience. `eligible7` : joueurs arrivés depuis plus de 7 jours, seuls comptés pour le retour.
     */
    public function sources(int $days): array
    {
        $badge = static fn (string $id) => "SUM(EXISTS (SELECT 1 FROM user_badge b WHERE b.user_id = u.id AND b.badge = '$id'))";

        $state = Visit::STATE;

        return array_map(self::ints(...), $this->db->fetchAllAssociative(<<<SQL
            SELECT v.source, COUNT(*) AS visitors, COUNT(u.id) AS players,
                   SUM(EXISTS (SELECT 1 FROM level_progress p WHERE p.user_id = u.id)) AS won,
                   SUM(u.tutorial_completed_at IS NOT NULL) AS tutorial,
                   COALESCE(SUM(u.guest = 0), 0) AS registered,
                   SUM(EXISTS (SELECT 1 FROM player_activity a WHERE a.user_id = u.id AND a.kind = 'daily')) AS daily,
                   {$badge('station')} AS world1, {$badge('graduate')} AS adventure,
                   COALESCE(SUM(u.created_at < :week), 0) AS eligible7,
                   COALESCE(SUM(u.created_at < :week AND EXISTS (SELECT 1 FROM player_activity a WHERE a.user_id = u.id AND a.day >= DATE(u.created_at) + INTERVAL 7 DAY)), 0) AS back7
            FROM visit v LEFT JOIN `user` u ON u.id = v.user_id
            WHERE v.first_seen_at >= :since AND ($state) IS NULL
            GROUP BY v.source ORDER BY visitors DESC, v.source
            SQL, ['since' => $this->since($days), 'week' => $this->clock->today()->modify('-7 days')->format('Y-m-d 00:00:00')]));
    }

    /**
     * Entonnoir par mode : joueurs qui ont ouvert une mission, réussi, réussi un autre jour aussi, et ceux qui ont un compte.
     * Les duels sont notés « arena » à l'ouverture et « level » à la réussite.
     */
    public function modes(int $days): array
    {
        $since = [$this->since($days)];
        $rows = [];
        foreach ($this->db->fetchAllAssociative(<<<SQL
            SELECT kind AS mode, 0 AS opened, COUNT(*) AS players, SUM(wins) AS wins, SUM(days > 1) AS again, SUM(guest = 0) AS registered
            FROM (SELECT a.kind, a.user_id, u.guest, COUNT(*) AS wins, COUNT(DISTINCT a.day) AS days
                  FROM player_activity a JOIN `user` u ON u.id = a.user_id
                  WHERE a.created_at >= ? AND {$this->counted} GROUP BY a.kind, a.user_id, u.guest) x
            GROUP BY kind
            SQL, $since) as $r) {
            $rows[$r['mode']] = self::ints($r);
        }
        foreach ($this->db->fetchAllKeyValue(<<<SQL
            SELECT IF(e.mode = 'arena', 'level', e.mode), COUNT(DISTINCT e.user_id) FROM game_event e JOIN `user` u ON u.id = e.user_id
            WHERE e.name = 'level_started' AND e.created_at >= ? AND {$this->counted} AND e.mode IN ('adventure', 'daily', 'infinite', 'arena', 'creator', 'lab', 'course')
            GROUP BY e.mode
            SQL, $since) as $mode => $opened) {
            $rows[$mode] = ['mode' => $mode, 'opened' => (int) $opened] + ($rows[$mode] ?? ['players' => 0, 'wins' => 0, 'again' => 0, 'registered' => 0]);
        }
        usort($rows, static fn (array $a, array $b) => [$b['players'], $b['opened']] <=> [$a['players'], $a['opened']]);

        return $rows;
    }

    /** Raisons d'échec les plus fréquentes. */
    public function failures(int $days): array
    {
        return array_map(self::ints(...), $this->db->fetchAllAssociative(<<<SQL
            SELECT e.detail AS reason, COUNT(*) AS total FROM game_event e LEFT JOIN `user` u ON u.id = e.user_id
            WHERE e.name = 'program_failed' AND e.created_at >= ? AND e.detail IS NOT NULL AND {$this->counted}
            GROUP BY e.detail ORDER BY total DESC LIMIT 12
            SQL, [$this->since($days)]));
    }

    /**
     * Toutes les missions de l'aventure, monde par monde, avec les joueurs actifs sur la période :
     * d'abord ceux qui ne l'ont pas encore réussie, puis les autres. Essais = programmes lancés, échecs = programmes ratés
     * (événements gardés 400 jours) ; une réussite vient de level_progress, gardée pour toujours.
     *
     * @return list<array{track: string, name: string, levels: list<array<string, mixed>>}>
     */
    public function board(int $days, string $locale): array
    {
        $since = $this->since($days);
        $players = [];
        foreach ($this->db->fetchAllAssociative(<<<SQL
            SELECT e.ref, u.id, u.display_name AS name, u.guest,
                   SUM(e.name = 'program_executed') AS runs, SUM(e.name = 'program_failed') AS fails, MAX(e.created_at) AS last
            FROM game_event e JOIN `user` u ON u.id = e.user_id
            WHERE e.mode = 'adventure' AND e.ref IS NOT NULL AND e.name IN ('level_started', 'program_executed', 'program_failed')
              AND e.created_at >= ? AND {$this->counted}
            GROUP BY e.ref, u.id, u.display_name, u.guest
            SQL, [$since]) as $r) {
            $players[$r['ref']][$r['id']] = [
                'name' => $r['name'], 'registered' => !$r['guest'], 'won' => false, 'stars' => 0,
                'runs' => (int) $r['runs'], 'fails' => (int) $r['fails'], 'last' => (string) $r['last'],
            ];
        }
        foreach ($this->db->fetchAllAssociative(<<<SQL
            SELECT l.slug AS ref, u.id, u.display_name AS name, u.guest, p.stars, p.updated_at AS last
            FROM level_progress p JOIN level l ON l.id = p.level_id JOIN `user` u ON u.id = p.user_id WHERE {$this->counted}
            SQL) as $r) {
            $p = $players[$r['ref']][$r['id']] ?? null;
            if ($p === null && $r['last'] < $since) {
                continue;
            }
            $p ??= ['name' => $r['name'], 'registered' => !$r['guest'], 'runs' => 0, 'fails' => 0, 'last' => ''];
            $players[$r['ref']][$r['id']] = ['won' => true, 'stars' => (int) $r['stars'], 'last' => max($p['last'], (string) $r['last'])] + $p;
        }

        $levels = [];
        foreach ($this->db->fetchAllAssociative('SELECT slug, track, content, guide_off FROM level ORDER BY track, position') as $l) {
            $content = json_decode((string) $l['content'], true);
            $list = array_values($players[$l['slug']] ?? []);
            usort($list, static fn (array $a, array $b) => [$a['won'], $b['last']] <=> [$b['won'], $a['last']]);
            $won = \count(array_filter($list, static fn (array $p) => $p['won']));
            $levels[$l['track']][] = [
                'slug' => $l['slug'],
                'num' => $content['num'] ?? '',
                'name' => GameCatalog::texts($content, $locale)['name'] ?? $l['slug'],
                // null : mission sans main guide
                'guide' => isset($content['guide']) ? !$l['guide_off'] : null,
                'playing' => \count($list) - $won,
                'won' => $won,
                'players' => $list,
            ];
        }

        $out = [];
        foreach ($this->catalog->get('worlds')['worlds'] as $w) {
            if (isset($levels[$w['id']])) {
                $out[] = ['track' => $w['id'], 'name' => GameCatalog::texts($w, $locale)['name'] ?? $w['id'], 'levels' => $levels[$w['id']]];
                unset($levels[$w['id']]);
            }
        }
        // Parcours absent du catalogue (anciens niveaux) : montré à la fin sous son identifiant
        foreach ($levels as $track => $list) {
            $out[] = ['track' => $track, 'name' => $track, 'levels' => $list];
        }

        return $out;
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
