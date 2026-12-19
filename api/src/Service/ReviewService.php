<?php

namespace App\Service;

use App\Entity\User;
use Doctrine\DBAL\Connection;

/**
 * Révision : quelles missions refaire aujourd'hui, et pourquoi. Des règles fixes, lues dans ce qui est déjà enregistré.
 * Le temps passé ne compte jamais, et trois étoiles trouvées sans indice valent maîtrise, quel que soit le nombre d'essais.
 */
final class ReviewService
{
    private const MAX_ITEMS = 3;
    /** Jours d'événements relus. */
    private const WINDOW = 120;

    /** À partir de combien un signe compte. */
    private const FAILS = 3;
    private const DRAWS = 2;
    /** Échecs sur une mission jamais réussie avant de proposer un entraînement. */
    private const STUCK = 4;

    /** Jours de repos avant de revoir une mission : fragile, réussie mais perfectible, maîtrisée. */
    private const REST_FRAGILE = 1;
    private const REST_LONG = 4;
    private const REST_SOLID = 14;

    public function __construct(private readonly Connection $db, private readonly GameClock $clock, private readonly InfiniteService $infinite, private readonly FeatureFlags $flags) {}

    /** @return array{items: list<array>, next: ?string, done: int} */
    public function forUser(User $user): array
    {
        $levels = $this->db->fetchAllAssociative(
            'SELECT l.slug, l.track, l.position, p.stars, p.updated_at AS at FROM level l LEFT JOIN level_progress p ON p.level_id = l.id AND p.user_id = ? ORDER BY l.track, l.position',
            [$user->getId()],
        );
        $events = $this->db->fetchAllAssociative(
            "SELECT name, ref, detail, value FROM game_event WHERE user_id = ? AND mode = 'adventure' AND ref IS NOT NULL
             AND name IN ('program_failed', 'hint_used', 'level_completed') AND created_at >= ? ORDER BY id",
            [$user->getId(), $this->clock->today()->modify('-'.self::WINDOW.' days')->format('Y-m-d')],
        );
        $paris = new \DateTimeZone(GameClock::TIMEZONE);
        foreach ($levels as &$l) {
            $l['stars'] = (int) $l['stars'];
            $l['day'] = $l['at'] === null ? null : (new \DateTimeImmutable($l['at']))->setTimezone($paris)->format('Y-m-d');
        }

        $review = self::suggest($levels, $events, $this->clock->today());

        return ['items' => self::withExercises($review['items'], $this->flags->isOn('infinite') ? $this->infinite->learned($user) : [])] + $review;
    }

    /**
     * Pour une compétence fragile, une famille d'Infinite qui la travaille sur des missions neuves (une seule fois par famille).
     *
     * @param string[] $learned familles déjà ouvertes au joueur
     */
    public static function withExercises(array $items, array $learned): array
    {
        foreach ($items as &$i) {
            $family = InfiniteService::SKILL_FAMILIES[$i['skill'] ?? ''] ?? null;
            $weak = array_intersect(['draws', 'errors', 'hints', 'skill', 'prepare'], array_column($i['reasons'], 'id'));
            $at = $weak ? array_search($family, $learned, true) : false;
            $i['exercise'] = $at === false ? null : $family;
            if ($at !== false) {
                unset($learned[$at]);
            }
        }

        return $items;
    }

    /**
     * @param list<array{slug: string, track: string, stars: int, day: ?string}>              $levels toutes les missions, dans l'ordre ; `day` : dernière réussite, null si jamais réussie
     * @param list<array{name: string, ref: string, detail: ?string, value: int|string|null}> $events du plus ancien au plus récent
     */
    public static function suggest(array $levels, array $events, \DateTimeImmutable $today): array
    {
        $signals = self::signals($events);
        $done = $fragile = [];
        foreach ($levels as $i => $l) {
            if ($l['day'] === null) {
                continue;
            }
            $s = $signals[$l['slug']] ?? self::NOTHING;
            $alone = $l['stars'] === 3 && $s['hints'] === 0;
            $reasons = $alone ? [] : array_filter([
                'draws' => $s['draws'] >= self::DRAWS ? $s['draws'] : 0,
                'errors' => $s['fails'] >= self::FAILS ? $s['fails'] : 0,
                'hints' => $s['hints'],
            ]);
            $skill = self::skill($l['slug']);
            if ($reasons && $skill !== null) {
                $fragile[$skill] = ($fragile[$skill] ?? 0) + 1;
            }
            $days = max(0, (int) (new \DateTimeImmutable($l['day']))->diff($today)->format('%r%a'));
            $done[$l['slug']] = $l + ['order' => $i, 'skill' => $skill, 'days' => $days, 'reasons' => $reasons,
                'rest' => $reasons ? self::REST_FRAGILE : ($l['stars'] < 3 ? self::REST_LONG : self::REST_SOLID)];
        }

        $items = [];
        $next = null;
        foreach ($done as $slug => $l) {
            if ($l['days'] < $l['rest']) {
                $due = $today->modify('+'.($l['rest'] - $l['days']).' days')->format('Y-m-d');
                $next = $next === null ? $due : min($next, $due);
                continue;
            }
            $score = min(8, $l['reasons']['errors'] ?? 0) / 4 + 2 * \count($l['reasons']) + ($l['reasons']['hints'] ?? 0) / 2 + (3 - $l['stars']) / 2 + min(60, $l['days']) / 15;
            $reasons = [];
            foreach ($l['reasons'] as $id => $n) {
                $reasons[] = ['id' => $id, 'n' => $n];
            }
            if ($l['reasons'] && ($fragile[$l['skill']] ?? 0) >= 2) {
                $score += 1;
                $reasons[] = ['id' => 'skill', 'n' => $fragile[$l['skill']]];
            }
            if (!$l['reasons'] && $l['stars'] < 3) {
                $reasons[] = ['id' => 'shorter', 'n' => $l['stars']];
            }
            if ($l['days'] >= self::REST_SOLID) {
                $reasons[] = ['id' => 'old', 'n' => $l['days']];
            }
            $items[$slug] = self::item($l, $score, $reasons);
        }

        // Bloqué sur une mission : s'entraîner d'abord sur la plus proche déjà réussie de la même compétence
        foreach ($levels as $i => $l) {
            $fails = $signals[$l['slug']]['fails'] ?? 0;
            if ($l['day'] !== null || $fails < self::STUCK) {
                continue;
            }
            $near = null;
            foreach ($done as $d) {
                if ($d['days'] >= 1 && $d['order'] < $i && self::shareSkill($d['slug'], $l['slug'])) {
                    $near = $d;
                }
            }
            if ($near) {
                $items[$near['slug']] = self::item($near, 100 + $i, [['id' => 'prepare', 'n' => $fails, 'for' => $l['slug']], ...\array_slice($items[$near['slug']]['reasons'] ?? [], 0, 1)]);
            }
        }

        return ['items' => self::pick($items), 'next' => $items ? null : $next, 'done' => \count($done)];
    }

    private const NOTHING = ['fails' => 0, 'draws' => 0, 'hints' => 0];

    /**
     * Difficultés rencontrées depuis l'avant-dernière réussite : refaire une mission sans accroc efface les anciennes.
     *
     * @return array<string, array{fails: int, draws: int, hints: int}>
     */
    private static function signals(array $events): array
    {
        $last = $current = [];
        foreach ($events as $e) {
            $ref = $e['ref'];
            $current[$ref] ??= self::NOTHING;
            if ($e['name'] === 'level_completed') {
                $last[$ref] = $current[$ref];
                $current[$ref] = self::NOTHING;
            } elseif ($e['name'] === 'hint_used') {
                $current[$ref]['hints'] = max($current[$ref]['hints'], (int) $e['value'], 1);
            } else {
                ++$current[$ref][$e['detail'] === 'partial' ? 'draws' : 'fails'];
            }
        }
        $out = [];
        foreach ($current as $ref => $c) {
            $l = $last[$ref] ?? self::NOTHING;
            $out[$ref] = ['fails' => $c['fails'] + $l['fails'], 'draws' => $c['draws'] + $l['draws'], 'hints' => max($c['hints'], $l['hints'])];
        }

        return $out;
    }

    /** Les plus utiles d'abord, une par compétence tant que c'est possible. */
    private static function pick(array $items): array
    {
        uasort($items, static fn (array $a, array $b) => $b['score'] <=> $a['score'] ?: strcmp($a['level'], $b['level']));
        $first = $rest = $skills = [];
        foreach ($items as $i) {
            unset($i['score']);
            if ($i['skill'] !== null && isset($skills[$i['skill']])) {
                $rest[] = $i;
            } else {
                $first[] = $i;
                $skills[$i['skill'] ?? ''] = true;
            }
        }

        return \array_slice([...$first, ...$rest], 0, self::MAX_ITEMS);
    }

    private static function item(array $l, float $score, array $reasons): array
    {
        return ['level' => $l['slug'], 'track' => $l['track'], 'stars' => $l['stars'], 'skill' => $l['skill'], 'reasons' => $reasons, 'score' => $score];
    }

    /** Compétence (badge) travaillée par une mission : celle dont elle fait gagner le badge, sinon la première où elle compte. */
    private static function skill(string $slug): ?string
    {
        $related = null;
        foreach (BadgeService::BADGES as $id => $b) {
            if ($b['kind'] === 'skill') {
                if (\in_array($slug, $b['levels'], true)) {
                    return $id;
                }
                if (\in_array($slug, $b['related'], true)) {
                    $related ??= $id;
                }
            }
        }

        return $related;
    }

    private static function shareSkill(string $a, string $b): bool
    {
        foreach (BadgeService::BADGES as $badge) {
            if ($badge['kind'] === 'skill' && \in_array($a, $badge['related'], true) && \in_array($b, $badge['related'], true)) {
                return true;
            }
        }

        return false;
    }
}
