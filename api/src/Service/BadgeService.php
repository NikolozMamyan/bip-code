<?php

namespace App\Service;

use App\Entity\Level;
use App\Entity\LevelProgress;
use App\Entity\User;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use App\Repository\UserRepository;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Symfony\Contracts\Service\ResetInterface;

/**
 * Badges et certificats, calculés à partir de la progression validée par le serveur
 * (programmes rejoués) : rien n'est stocké côté client, impossible de se les attribuer.
 * Un badge gagné est noté dans user_badge : il reste acquis même si sa règle change ou si des niveaux s'ajoutent.
 * Les noms, descriptions et le code Python des certificats sont dans les traductions du web.
 */
final class BadgeService implements ResetInterface
{
    /**
     * skill     : compétence apprise, avec certificat. Gagné quand les niveaux `levels` sont réussis ;
     *             le certificat récapitule les étoiles des niveaux `related`.
     * milestone : étape (premier niveau, parcours fini, étoiles…).
     * final     : toute l'aventure, avec un certificat qui récapitule les étoiles de chaque monde.
     */
    public const BADGES = [
        'first_win' => ['kind' => 'milestone', 'rule' => 'levels_done', 'count' => 1],
        'sequence' => ['kind' => 'skill', 'levels' => ['w1-quai'], 'related' => ['tuto-pas', 'tuto-virage', 'w1-quai']],
        'variables' => ['kind' => 'skill', 'levels' => ['tuto-variables'], 'related' => ['tuto-variables', 'w1-code', 'w1-feu', 'w1-coeur']],
        'conditions' => ['kind' => 'skill', 'levels' => ['tuto-conditions'], 'related' => ['tuto-conditions', 'w1-feu', 'w1-sinueux', 'w1-pieges']],
        'loops' => ['kind' => 'skill', 'levels' => ['tuto-boucles'], 'related' => ['tuto-boucles', 'w1-conduits', 'w1-plateformes', 'w1-gardes']],
        'algorithms' => ['kind' => 'skill', 'levels' => ['tuto-defi'], 'related' => ['tuto-defi', 'w1-labyrinthe', 'w1-pieges', 'w1-coeur']],
        'tutorial' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'tutorial'],
        'input' => ['kind' => 'skill', 'levels' => ['w1-code'], 'related' => ['w1-code', 'w1-coeur']],
        'nested_loops' => ['kind' => 'skill', 'levels' => ['w1-gardes'], 'related' => ['w1-gardes', 'w1-conduits']],
        'mazes' => ['kind' => 'skill', 'levels' => ['w1-labyrinthe'], 'related' => ['w1-labyrinthe', 'w1-sinueux', 'w1-pieges']],
        'nested_conditions' => ['kind' => 'skill', 'levels' => ['w1-sinueux'], 'related' => ['w1-sinueux', 'w1-pieges', 'w1-coeur']],
        'station' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'world1'],
        'sensors' => ['kind' => 'skill', 'levels' => ['f-capteur'], 'related' => ['f-capteur', 'f-patrouille', 'f-gardiens', 'f-decollage']],
        'timing' => ['kind' => 'skill', 'levels' => ['f-tourelle'], 'related' => ['f-tourelle', 'f-relais']],
        'foundry' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'world2'],
        'functions' => ['kind' => 'skill', 'levels' => ['e-appel'], 'related' => ['e-appel', 'e-cristaux', 'e-escaliers', 'e-capteur', 'e-detour', 'e-marches', 'e-profondeurs', 'z-fonction', 'a-traduire', 'e-coeur']],
        'echo' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'echo'],
        'lists' => ['kind' => 'skill', 'levels' => ['l-message'], 'related' => ['l-liste', 'l-message', 'l-case', 'l-ajout', 'l-envers', 'l-cle', 'l-coeur']],
        'cargo' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'cargo'],
        'math' => ['kind' => 'skill', 'levels' => ['z-moins'], 'related' => ['z-mesure', 'z-moins', 'z-double', 'z-moitie', 'z-somme']],
        'comparisons' => ['kind' => 'skill', 'levels' => ['z-compare'], 'related' => ['z-compare', 'z-tour', 'z-miroir']],
        'zenith' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'zenith'],
        'best' => ['kind' => 'skill', 'levels' => ['a-grand'], 'related' => ['a-compter', 'a-grand', 'a-court', 'a-direction']],
        'choices' => ['kind' => 'skill', 'levels' => ['a-carrefour'], 'related' => ['a-moitie', 'a-carrefour', 'a-coeur']],
        'dedale' => ['kind' => 'milestone', 'rule' => 'track_done', 'track' => 'dedale'],
        'graduate' => ['kind' => 'final', 'rule' => 'adventure_done'],
        'perfect_tutorial' => ['kind' => 'milestone', 'rule' => 'track_perfect', 'track' => 'tutorial'],
        'perfect_station' => ['kind' => 'milestone', 'rule' => 'track_perfect', 'track' => 'world1'],
        'stars_15' => ['kind' => 'milestone', 'rule' => 'stars', 'count' => 15],
        'stars_30' => ['kind' => 'milestone', 'rule' => 'stars', 'count' => 30],
        'stars_all' => ['kind' => 'milestone', 'rule' => 'stars_all'],
        'saved' => ['kind' => 'milestone', 'rule' => 'registered'],
        'ambassador' => ['kind' => 'milestone', 'rule' => 'invites', 'count' => 1],
        // Une mission réussie après 10 jours sans jouer : le cadeau de retour annoncé par e-mail (NewsMail)
        'comeback' => ['kind' => 'milestone', 'rule' => 'comeback', 'days' => 10],
        'recruiter' => ['kind' => 'milestone', 'rule' => 'invites', 'count' => 3],
        // Saisons (offre Famille) : montrés seulement une fois gagnés, pour ne rien réclamer à ceux qui n'ont pas l'offre
        'comets' => ['kind' => 'milestone', 'rule' => 'course', 'prefix' => 'COMETE', 'count' => 6],
    ];

    /** Apparences de Bip (couleurs puis costumes) : null = disponible tout de suite, sinon le badge qui la débloque. */
    public const AVATARS = [
        'lime' => null,
        'sky' => null,
        'coral' => 'first_win',
        'violet' => 'loops',
        'gold' => 'tutorial',
        'mint' => 'mazes',
        'pink' => 'stars_30',
        'silver' => 'station',
        'rainbow' => 'stars_all',
        'cat' => null,
        'astro' => 'sequence',
        'dj' => 'conditions',
        'ninja' => 'input',
        'wizard' => 'algorithms',
        'pirate' => 'nested_loops',
        'king' => 'perfect_tutorial',
        'golden' => 'perfect_station',
        'diver' => 'stars_15',
        'dragon' => 'foundry',
        'ghost' => 'echo',
        'knight' => 'cargo',
        'mecha' => 'zenith',
        'samurai' => 'dedale',
        'party' => 'ambassador',
        'neon' => 'recruiter',
        'hero' => 'comeback',
        'comet' => 'comets',
    ];

    /**
     * Autres teintes d'un costume, offertes avec lui (« ninja-blue », 20 caractères au plus).
     * Mêmes identifiants que COSTUMES (web/src/hub/avatars.ts) ; chaque apparence a son image dans assets/mail.
     */
    public const TINTS = [
        'cat' => ['tabby', 'night'],
        'astro' => ['orange', 'comet'],
        'dj' => ['laser', 'acid'],
        'ninja' => ['blue', 'shadow'],
        'wizard' => ['forest', 'ember'],
        'pirate' => ['navy', 'ghostship'],
        'king' => ['ice', 'rose'],
        'golden' => ['rosegold', 'platinum'],
        'diver' => ['coral', 'lagoon'],
        'dragon' => ['lava', 'frost'],
        'ghost' => ['slime', 'dusk'],
        'knight' => ['royal', 'dark'],
        'mecha' => ['crimson', 'stealth'],
        'samurai' => ['indigo', 'jade'],
        'party' => ['ocean', 'fiesta'],
        'neon' => ['magenta', 'matrix'],
        'hero' => ['jade', 'midnight'],
        'comet' => ['ice', 'solar'],
    ];

    public function __construct(
        private readonly LevelRepository $levels,
        private readonly LevelProgressRepository $progress,
        private readonly UserRepository $users,
        private readonly Connection $db,
    ) {}

    /** @var array<int, array<string, string>> badges acquis (badge => date) par joueur */
    private array $owned = [];

    public function reset(): void
    {
        $this->owned = [];
        $this->tracksCache = null;
    }

    /** Charge en une requête les badges acquis de plusieurs joueurs. @param int[] $userIds */
    public function preload(array $userIds): void
    {
        $missing = array_values(array_diff($userIds, array_keys($this->owned)));
        if (!$missing) {
            return;
        }
        $this->owned += array_fill_keys($missing, []);
        foreach ($this->db->fetchAllAssociative('SELECT user_id, badge, earned_at FROM user_badge WHERE user_id IN (?)', [$missing], [ArrayParameterType::INTEGER]) as $r) {
            $this->owned[(int) $r['user_id']][$r['badge']] = $r['earned_at'];
        }
    }

    /** Note comme acquis les badges gagnés. Retourne les badges évalués. */
    public function secure(User $user, ?array $mine = null): array
    {
        $badges = $this->evaluate($user, $mine);
        foreach ($badges as $b) {
            if ($b['earned'] && !isset($this->owned[$user->getId()][$b['id']])) {
                $at = (new \DateTimeImmutable($b['earnedAt'] ?? 'now'))->format('Y-m-d H:i:s');
                $this->db->executeStatement('INSERT IGNORE INTO user_badge (user_id, badge, earned_at) VALUES (?, ?, ?)', [$user->getId(), $b['id'], $at]);
                $this->owned[$user->getId()][$b['id']] = $at;
            }
        }

        return $badges;
    }

    /**
     * Tous les badges du catalogue pour ce joueur, avec date d'obtention et avancement.
     *
     * @param LevelProgress[]|null $mine progression déjà chargée (sinon lue en base)
     */
    public function evaluate(User $user, ?array $mine = null): array
    {
        $mine ??= $this->progress->findForUser($user);
        $bySlug = [];
        foreach ($mine as $p) {
            $bySlug[$p->getLevel()->getSlug()] = $p;
        }
        $tracks = $this->tracks();
        $maxStars = 3 * array_sum(array_map('count', $tracks));
        $stars = array_sum(array_map(static fn (LevelProgress $p) => $p->getStars(), $mine));
        $latest = static fn (array $ps) => $ps ? max(array_map(static fn (LevelProgress $p) => $p->getUpdatedAt(), $ps)) : null;

        $out = [];
        $invites = null;
        $this->preload([$user->getId()]);
        $owned = $this->owned[$user->getId()];
        foreach (self::BADGES as $id => $b) {
            if (($b['rule'] ?? '') === 'course' && !isset($owned[$id])) {
                continue;
            }
            [$current, $target, $at] = match ($b['rule'] ?? 'skill') {
                'skill' => $this->levelsRule($b['levels'], $bySlug),
                'levels_done' => [min(\count($mine), $b['count']), $b['count'], $mine ? min(array_map(static fn (LevelProgress $p) => $p->getFirstCompletedAt(), $mine)) : null],
                'track_done' => $this->levelsRule(array_map(static fn (Level $l) => $l->getSlug(), $tracks[$b['track']] ?? []), $bySlug),
                'adventure_done' => $this->levelsRule(array_merge(...array_map(static fn (array $ls) => array_map(static fn (Level $l) => $l->getSlug(), $ls), array_values($tracks))), $bySlug),
                'track_perfect' => $this->perfectRule($tracks[$b['track']] ?? [], $bySlug),
                'stars' => [min($stars, $b['count']), $b['count'], $latest($mine)],
                'stars_all' => [$stars, $maxStars, $latest($mine)],
                'registered' => [$user->isGuest() ? 0 : 1, 1, $user->getRegisteredAt()],
                'comeback' => isset($owned[$id]) ? [1, 1, new \DateTimeImmutable($owned[$id])] : $this->comebackRule($user, $b['days']),
                'course' => [$b['count'], $b['count'], null],
                'invites' => [min($invites ??= $this->users->inviteStats($user)['active'], $b['count']), $b['count'], null],
            };
            $earned = $target > 0 && $current >= $target;
            if (!$earned && isset($owned[$id])) {
                [$earned, $current, $at] = [true, $target, new \DateTimeImmutable($owned[$id])];
            }
            $badge = [
                'id' => $id,
                'kind' => $b['kind'],
                'earned' => $earned,
                'earnedAt' => $earned ? $at?->format(\DATE_ATOM) : null,
                'progress' => ['current' => $current, 'target' => $target],
            ];
            if ($b['kind'] === 'skill') {
                $badge['certificate'] = $this->certificate($b['related'], $bySlug);
            } elseif ($b['kind'] === 'final') {
                $badge['certificate'] = ['levels' => [], 'worlds' => self::worlds($tracks, $bySlug), 'stars' => $stars, 'maxStars' => $maxStars];
            }
            $out[] = $badge;
        }

        return $out;
    }

    /** Note comme acquis le badge d'une saison dont toutes les missions sont réussies. */
    public function secureCourses(User $user): void
    {
        $this->preload([$user->getId()]);
        foreach (self::BADGES as $id => $b) {
            if (($b['rule'] ?? '') !== 'course' || isset($this->owned[$user->getId()][$id])) {
                continue;
            }
            $done = (int) $this->db->fetchOne("SELECT COUNT(*) FROM puzzle_result r JOIN puzzle p ON p.id = r.puzzle_id WHERE r.user_id = ? AND p.source = 'course' AND p.code LIKE ?", [$user->getId(), $b['prefix'].'%']);
            if ($done >= $b['count']) {
                $at = (new \DateTimeImmutable())->format('Y-m-d H:i:s');
                $this->db->executeStatement('INSERT IGNORE INTO user_badge (user_id, badge, earned_at) VALUES (?, ?, ?)', [$user->getId(), $id, $at]);
                $this->owned[$user->getId()][$id] = $at;
            }
        }
    }

    /** @return string[] identifiants des badges obtenus */
    public function earnedIds(User $user, ?array $mine = null): array
    {
        return array_column(array_filter($this->evaluate($user, $mine), static fn (array $b) => $b['earned']), 'id');
    }

    /** @return string[] apparences de Bip que le joueur peut choisir, teintes comprises */
    public function unlockedAvatars(User $user, ?array $earned = null): array
    {
        $earned ??= $this->earnedIds($user);

        $ids = [];
        foreach (self::AVATARS as $id => $badge) {
            if ($badge === null || \in_array($badge, $earned, true)) {
                array_push($ids, $id, ...array_map(static fn (string $tint) => "$id-$tint", self::TINTS[$id] ?? []));
            }
        }

        return $ids;
    }

    /** @var array<string, Level[]>|null */
    private ?array $tracksCache = null;

    /** @return array<string, Level[]> */
    private function tracks(): array
    {
        if ($this->tracksCache !== null) {
            return $this->tracksCache;
        }
        $tracks = [];
        foreach ($this->levels->findBy([], ['track' => 'ASC', 'position' => 'ASC']) as $l) {
            $tracks[$l->getTrack()][] = $l;
        }

        return $this->tracksCache = $tracks;
    }

    private function levelsRule(array $slugs, array $bySlug): array
    {
        $done = array_values(array_filter(array_map(static fn (string $s) => $bySlug[$s] ?? null, $slugs)));
        $at = $done ? max(array_map(static fn (LevelProgress $p) => $p->getFirstCompletedAt(), $done)) : null;

        return [\count($done), \count($slugs), $at];
    }

    /** Premier retour après assez de jours sans réussite ; les réussites d'avant player_activity (V1) comptent aussi. */
    private function comebackRule(User $user, int $days): array
    {
        $played = $this->db->fetchFirstColumn(<<<'SQL'
            SELECT DATE(created_at) AS day FROM `user` WHERE id = :u
            UNION SELECT day FROM player_activity WHERE user_id = :u
            UNION SELECT DATE(first_completed_at) FROM level_progress WHERE user_id = :u
            UNION SELECT DATE(updated_at) FROM level_progress WHERE user_id = :u
            ORDER BY day
            SQL, ['u' => $user->getId()]);
        foreach (\array_slice($played, 1) as $i => $day) {
            if ((new \DateTimeImmutable($played[$i]))->diff(new \DateTimeImmutable($day))->days >= $days) {
                return [1, 1, new \DateTimeImmutable($day)];
            }
        }

        return [0, 1, null];
    }

    /** @param Level[] $levels */
    private function perfectRule(array $levels, array $bySlug): array
    {
        $perfect = array_values(array_filter(array_map(static fn (Level $l) => $bySlug[$l->getSlug()] ?? null, $levels), static fn (?LevelProgress $p) => $p?->getStars() === 3));
        $at = $perfect ? max(array_map(static fn (LevelProgress $p) => $p->getUpdatedAt(), $perfect)) : null;

        return [\count($perfect), \count($levels), $at];
    }

    /** Étoiles par monde, pour le certificat final. @param array<string, Level[]> $tracks */
    private static function worlds(array $tracks, array $bySlug): array
    {
        return array_map(static fn (string $id, array $levels) => [
            'id' => $id,
            'stars' => array_sum(array_map(static fn (Level $l) => isset($bySlug[$l->getSlug()]) ? $bySlug[$l->getSlug()]->getStars() : 0, $levels)),
            'maxStars' => 3 * \count($levels),
        ], array_keys($tracks), $tracks);
    }

    /** Récapitulatif d'une compétence : niveaux liés, étoiles obtenues. Les noms sont traduits côté web à partir du slug. */
    private function certificate(array $related, array $bySlug): array
    {
        $levels = array_map(static fn (string $s) => ['slug' => $s, 'stars' => isset($bySlug[$s]) ? $bySlug[$s]->getStars() : 0], $related);

        return [
            'levels' => $levels,
            'stars' => array_sum(array_column($levels, 'stars')),
            'maxStars' => 3 * \count($levels),
        ];
    }
}
