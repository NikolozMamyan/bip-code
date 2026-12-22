<?php

namespace App\Service;

use App\Entity\Level;
use App\Entity\NewsPost;
use App\Entity\User;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use App\Repository\UserRepository;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * E-mails d'animation, seulement aux joueurs qui ont coché la case (`user.news_opt_in_at`). Lancé toutes les heures par `app:mail:send`.
 *
 * Événements : `world` (monde terminé), `news` (nouvelle écrite par un admin), `recap` (dimanche, s'il a joué dans la semaine).
 * Envies de revenir : `welcome` (lendemain de l'inscription), `streak` (dernier jour pour garder sa série), `almost` (1 ou 2 missions
 * avant la fin d'un monde), `stuck` (mission ratée au moins 3 fois : ce qui a bloqué, l'idée à retenir, un indice), `reminder1` à `reminder5` (absence),
 * `gift` (à la place du troisième rappel, tant que le costume de retour n'est pas gagné), et des rendez-vous : `expedition` (lundi), `daily` (mercredi),
 * `bug` (vendredi : un programme cassé à réparer), `weekend` (samedi).
 *
 * Rythme : `user.news_per_week` au plus sur 7 jours, un par jour, deux jours entre deux envies de revenir, à l'heure où le joueur joue
 * d'habitude. Après le dernier rappel, plus rien tant qu'il ne revient pas. Jamais la solution d'une mission.
 *
 * Alertes de jeu (ALERTS), avec leur propre accord (`user.alerts_opt_in_at`) et hors de ce rythme : `versus` (un joueur le défie en duel coup par coup),
 * `turn` (l'adversaire a joué et il n'est pas revenu voir), `duel` (quelqu'un relève son défi), `helpAsked` (on lui demande de l'aide),
 * `friendAsked` et `friendAccepted`. Elles partent dès le passage suivant, de 8 h à 21 h, une de chaque type par jour au plus.
 */
final class NewsMail
{
    public const ALERTS = ['versus', 'turn', 'duel', 'helpAsked', 'friendAsked', 'friendAccepted'];
    /** Jours sans visite avant chaque rappel. */
    public const REMINDER_DAYS = [2, 5, 10, 20, 40];
    /** Échecs sur la mission en cours avant d'envoyer un coup de pouce ; à partir du second nombre, un deuxième indice. */
    private const STUCK_AFTER = [3, 6];
    /** Une nouvelle part pendant 10 jours, puis elle n'est plus fraîche ; jamais à ceux qui ont reçu le dernier rappel. */
    public const NEWS_DAYS = 10;
    /** Rendez-vous de la semaine : seulement à ceux venus depuis moins de 20 jours. */
    private const WEEKLY_MAX_DAYS = 20;
    /** Heures d'envoi (Paris) : de 8 h à 21 h, 17 h tant qu'on ne connaît pas ses habitudes. */
    public const FIRST_HOUR = 8;
    public const LAST_HOUR = 21;
    private const DEFAULT_HOUR = 17;
    /** Sur les 300 e-mails par jour de l'offre gratuite Brevo, on garde de la place pour les mots de passe oubliés et les inscriptions. */
    private const PER_DAY_ALL = 220;
    /** Duel coup par coup : on laisse 20 minutes aux joueurs en ligne avant d'écrire, et une alerte vieille de 3 jours n'est plus envoyée. */
    private const ARENA_QUIET = '-20 minutes';
    private const ALERT_MAX = '-3 days';

    /** @var array<string, Level[]> */
    private array $tracks = [];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserRepository $users,
        private readonly LevelRepository $levels,
        private readonly LevelProgressRepository $progress,
        private readonly GameCatalog $catalog,
        private readonly ActivityService $activity,
        private readonly WeeklyBug $bug,
        private readonly FeatureFlags $flags,
        private readonly MailSender $sender,
        private readonly TranslatorInterface $translator,
        #[Autowire('%kernel.secret%')] private readonly string $secret,
    ) {}

    /**
     * @param bool $anyHour ne pas attendre l'heure habituelle de chaque joueur
     *
     * @return array<string, int> e-mails envoyés, par type
     */
    public function sendDue(\DateTimeImmutable $now, bool $anyHour = false): array
    {
        $db = $this->em->getConnection();
        $at = static fn (string $ago) => $now->modify($ago)->format('Y-m-d H:i:s');
        $left = self::PER_DAY_ALL - (int) $db->fetchOne('SELECT COUNT(*) FROM mail_log WHERE sent_at > ?', [$at('-24 hours')]);
        $sent = $this->sendAlerts($now, $anyHour, $left);
        $left -= array_sum($sent);
        $rows = $db->fetchAllAssociative(<<<'SQL'
            SELECT u.id, u.news_per_week AS max, COUNT(m.id) AS week, MAX(m.sent_at) AS last,
                   MAX(IF(m.kind IN ('world', 'news', 'recap'), NULL, m.sent_at)) AS last_nudge
            FROM `user` u LEFT JOIN mail_log m ON m.user_id = u.id AND m.sent_at > ? AND m.kind NOT IN (?)
            WHERE u.news_opt_in_at IS NOT NULL AND u.email IS NOT NULL AND u.guest = 0
            GROUP BY u.id, u.news_per_week ORDER BY last
            SQL, [$at('-7 days'), self::ALERTS], [1 => ArrayParameterType::STRING]);
        foreach ($rows as $row) {
            if ($left <= 0) {
                break;
            }
            if ($row['week'] >= $row['max'] || ($row['last'] !== null && $row['last'] > $at('-20 hours'))) {
                continue;
            }
            $user = $this->users->find($row['id']);
            if ($user !== null) {
                $mail = $anyHour || $this->isHisHour($user, $now)
                    ? $this->due($user, $now, $row['last_nudge'] === null || $row['last_nudge'] <= $at('-44 hours'))
                    : null;
                if ($mail !== null && $this->deliver($user, $now, ...$mail)) {
                    $sent[$mail[0]] = ($sent[$mail[0]] ?? 0) + 1;
                    --$left;
                }
            }
            $this->em->clear();
            $this->tracks = [];
        }

        return $sent;
    }

    /** @return array<string, int> alertes envoyées, par type */
    private function sendAlerts(\DateTimeImmutable $now, bool $anyHour, int $left): array
    {
        if (!$this->flags->isOn('arena') || (!$anyHour && !$this->isDaytime($now))) {
            return [];
        }
        $db = $this->em->getConnection();
        // Dates de la base : dans le fuseau du serveur
        $server = new \DateTimeZone(date_default_timezone_get());
        $today = $now->setTimezone(new \DateTimeZone(GameClock::TIMEZONE))->setTime(0, 0)->setTimezone($server)->format('Y-m-d H:i:s');
        $sent = [];
        foreach ($db->fetchFirstColumn('SELECT id FROM `user` WHERE alerts_opt_in_at IS NOT NULL AND email IS NOT NULL AND guest = 0 ORDER BY id') as $id) {
            $user = $this->users->find($id);
            $last = $db->fetchAllKeyValue('SELECT kind, MAX(sent_at) FROM mail_log WHERE user_id = ? AND kind IN (?) GROUP BY kind', [$id, self::ALERTS], [1 => ArrayParameterType::STRING]);
            foreach ($user === null ? [] : self::ALERTS as $kind) {
                if ($left <= 0) {
                    return $sent;
                }
                if (($last[$kind] ?? '') >= $today) {
                    continue;
                }
                $mail = $this->alert($user, $now->setTimezone($server), $kind, $last[$kind] ?? '');
                if ($mail !== null && $this->deliver($user, $now, $kind, ...$mail)) {
                    $sent[$kind] = ($sent[$kind] ?? 0) + 1;
                    --$left;
                }
            }
            $this->em->clear();
        }

        return $sent;
    }

    /** Joueurs qui recevraient une nouvelle publiée maintenant. */
    public function audience(\DateTimeImmutable $now): int
    {
        return (int) $this->em->getConnection()->fetchOne('SELECT COUNT(*) FROM `user` WHERE news_opt_in_at IS NOT NULL AND email IS NOT NULL AND guest = 0 AND COALESCE(last_seen_at, registered_at) > ?',
            [$now->modify('-'.max(self::REMINDER_DAYS).' days')->format('Y-m-d H:i:s')]);
    }

    /** Lien de désinscription en un clic, sans connexion : identifiant du joueur signé avec le secret de l'application. */
    public function unsubscribeToken(User $user, bool $alerts = false): string
    {
        $id = $user->getUserIdentifier();

        return $id.'.'.$this->signature($alerts ? 'alerts' : 'news', $id);
    }

    private function signature(string $list, string $id): string
    {
        return substr(hash_hmac('sha256', $list.'-unsubscribe:'.$id, $this->secret), 0, 32);
    }

    /** Le jeton dit aussi quels e-mails arrêter : ceux d'animation ou les alertes de jeu. */
    public function unsubscribe(string $token): bool
    {
        [$id, $sig] = array_pad(explode('.', $token, 2), 2, '');
        $alerts = hash_equals($this->signature('alerts', $id), $sig);
        if (!$alerts && !hash_equals($this->signature('news', $id), $sig)) {
            return false;
        }
        $user = $this->users->findOneByIdentifier($id);
        if ($user !== null) {
            $alerts ? $user->setAlertsOptIn(false) : $user->setNewsOptIn(false);
            $this->em->flush();
        }

        return true;
    }

    /**
     * Mise en page d'un e-mail à partir de données simples (celles d'un joueur, ou d'exemple pour l'aperçu).
     *
     * @param array{name: string, avatar: string, world?: array, mission?: array, done?: int, total?: int, days?: bool[], streak?: int, stats?: int[], expedition?: array, rival?: string, duel?: string} $d
     *
     * @return array{params: array<string, string|int>, screen: string, hero: string, blocks: array<int, array>}
     */
    public function compose(string $kind, string $lang, array $d): array
    {
        $params = ['%name%' => $d['name'], '%world%' => $d['world']['name'] ?? '', '%mission%' => $d['mission']['name'] ?? $d['help'] ?? '', '%streak%' => $d['streak'] ?? 0,
            '%rival%' => $d['rival'] ?? '', '%map%' => $d['versus']['map'] ?? '', '%expedition%' => $d['expedition']['name'] ?? '', '%left%' => ($d['total'] ?? 0) - ($d['done'] ?? 0), '%missions%' => $d['stats'][0] ?? 0];
        $t = fn (string $key, array $p = []) => $this->translator->trans("mail.$key", $p + $params, null, $lang);
        if (isset($d['post'])) {
            $text = $d['post']['texts'][$lang];
            $params += ['%title%' => $text['title'], '%text%' => $text['body'], '%button%' => $text['button'], '%intro%' => mb_strimwidth(strtok($text['body'], "\n"), 0, 110, '…')];
        }
        $mission = isset($d['mission']) ? ['mission', $d['mission']['name'], $d['world']['name'], $t('missionOf', ['%n%' => $d['done'] + 1, '%total%' => $d['total'], '%concept%' => $d['mission']['concept']]), $d['world']['color'], $d['avatar'], $d['done'], $d['total']] : null;
        $hint = isset($d['mission']['hint']) ? ['hint', $t('hint', ['%hint%' => $d['mission']['hint']])] : null;
        $play = isset($d['mission']) ? 'play/'.$d['mission']['slug'] : 'home';
        $days = isset($d['days']) ? ['days', $t('week'), array_map(null, explode(' ', $t('weekdays')), $d['days'])] : null;
        $list = fn (array $items) => ['list', array_map(static fn (array $i) => [$i[1], $t("$kind.$i[0].title"), $t("$kind.$i[0].text")], $items)];

        [$screen, $hero, $blocks] = match ($kind) {
            'world' => ['map', 'win-'.$d['world']['id'], [$mission === null ? null : $this->nextWorld($mission, $d, $t)]],
            'duel' => ['duel/'.$d['duel'], 'duel', []],
            'versus' => ['versus/'.$d['versus']['code'], 'duel', [['board', $t('versus.board'), $d['versus']['rows']]]],
            'turn' => ['versus/'.$d['versus']['code'], 'duel', [['board', $t('turn.board'), $d['versus']['rows']]]],
            'helpAsked' => ['home', 'idea', []],
            'friendAsked' => ['community', 'hello', []],
            'friendAccepted' => ['community', 'heart', []],
            'recap' => [$play, 'recap', [['stats', array_values(array_filter([[$d['stats'][0], $t('stat.missions'), '#B6F36B'], [$d['stats'][1], $t('stat.stars'), '#FFD25E'], [$d['streak'], $t('stat.streak'), '#FF9A4D']], static fn (array $s) => $s[0] > 0))], $days, $mission]],
            'welcome' => [$play, 'hello', [$mission, $list([['daily', '🎯'], ['skins', '🎨'], ['python', '🐍']])]],
            'streak' => ['daily', 'streak', [$days]],
            'stuck' => [$play, 'stuck', [['list', $this->help($d, $t)], $mission]],
            'almost' => [$play, 'go-'.$d['world']['id'], [$mission, $hint]],
            'reminder1' => [$play, 'go-'.$d['world']['id'], [$mission, $hint]],
            'reminder2' => [$play, 'idea', [$hint, $mission]],
            'reminder3' => [$play, 'sleep', [$mission]],
            'gift' => [$play, 'gift', [$mission]],
            'reminder4' => [$play, 'lost', [$mission, $hint]],
            'reminder5' => [$play, 'heart', [$mission]],
            'expedition' => ['home', 'expedition', [['goals', $d['expedition']['name'], $d['expedition']['story'], array_map(fn (array $o) => [$t('tag.'.$o['tag']), $o['current'], $o['target']], $d['expedition']['objectives']), '#B9A6FF']]],
            'news' => [$d['post']['screen'], $d['post']['hero'], []],
            'bug' => ['puzzle/'.$d['bug']['code'], 'bug', [
                ['board', $t('bug.board', ['%dir%' => $t('dir.'.$d['bug']['dir'])]).(str_contains(implode('', $d['bug']['map']), 'c') ? ' '.$t('bug.crystals') : ''), $d['bug']['map']],
                ['code', $t('bug.program'), self::lines($d['bug']['program'], $t)],
                ['hint', $t('outcome', ['%why%' => $t('bug.'.(\in_array($d['bug']['reason'], ['void', 'notOnExit'], true) ? $d['bug']['reason'] : 'other'))])],
            ]],
            'daily' => ['daily', 'daily', [$list([['beginner', '🟢'], ['intermediate', '🟡'], ['advanced', '🔴']])]],
            'weekend' => ['home', 'weekend', [$list([['duel', '⚔️'], ['infinite', '♾️'], ['creator', '🛠️']])]],
        };

        return ['params' => $params, 'screen' => $screen, 'hero' => $hero, 'blocks' => array_values(array_filter($blocks))];
    }

    /** Le programme en blocs colorés, avec les mots du jeu. @return list<array{0: string, 1: int, 2: string}> */
    private static function lines(array $program, \Closure $t, int $depth = 0): array
    {
        $out = [];
        foreach ($program as $b) {
            $out[] = [$t('block.'.$b['k'], ['%n%' => $b['n'] ?? 1]), $depth, ['move' => '#B6F36B', 'jump' => '#FFD25E', 'repeat' => '#FF9A7E'][$b['k']] ?? '#5FD3FF'];
            array_push($out, ...self::lines($b['body'] ?? [], $t, $depth + 1));
        }

        return $out;
    }

    /**
     * Comprendre pourquoi Bip bloque, sans la réponse : le troisième indice de chaque mission est la solution, il n'est jamais envoyé.
     *
     * @return list<array{0: string, 1: string, 2: string}>
     */
    private function help(array $d, \Closure $t): array
    {
        $why = $t('why.'.$d['stuck']['reason']);
        $m = $d['mission'];

        return array_values(array_filter([
            ['🔍', $t('stuck.why'), str_starts_with($why, 'mail.') ? $t('why.other') : $why],
            ($m['idea'] ?? null) ? ['💡', $t('stuck.idea', ['%title%' => $m['idea'][0]]), $m['idea'][1]] : null,
            ($m['hint'] ?? null) ? ['👉', $t('stuck.try'), $m['hint']] : null,
            ($m['hint2'] ?? null) && $d['stuck']['fails'] >= self::STUCK_AFTER[1] ? ['➕', $t('stuck.then'), $m['hint2']] : null,
        ]));
    }

    /** Échecs récents sur la mission en cours, et la raison du dernier (événement « program_failed » du jeu). @return array{fails: int, reason: string} */
    private function stuckOn(User $user, string $slug, \DateTimeImmutable $now): array
    {
        $reasons = $this->em->getConnection()->fetchFirstColumn(
            "SELECT detail FROM game_event WHERE user_id = ? AND name = 'program_failed' AND mode = 'adventure' AND ref = ? AND created_at > ? ORDER BY id DESC LIMIT 50",
            [$user->getId(), $slug, $now->modify('-14 days')->format('Y-m-d H:i:s')],
        );

        return ['fails' => \count($reasons), 'reason' => $reasons[0] ?? 'other'];
    }

    /** « Bravo » : la mission suivante appartient au monde d'après, avec sa couleur. */
    private function nextWorld(array $mission, array $d, \Closure $t): array
    {
        $mission[2] = $t('nextWorld', ['%next%' => $d['next']['name']]);
        $mission[4] = $d['next']['color'];

        return $mission;
    }

    /** @return array{0: string, 1: string, 2: array}|null type, référence, données pour compose() */
    private function due(User $user, \DateTimeImmutable $now, bool $nudge): ?array
    {
        $paris = $now->setTimezone(new \DateTimeZone(GameClock::TIMEZONE));
        $today = new \DateTimeImmutable($paris->format('Y-m-d'));
        $lang = $user->getLocale() ?? 'fr';
        $data = ['name' => $user->getDisplayName(), 'avatar' => $user->getAvatar()];
        $done = [];
        foreach ($this->progress->findForUser($user) as $p) {
            $done[$p->getLevel()->getId()] = $p->getFirstCompletedAt();
        }
        $since = max($user->getNewsOptInAt(), $now->modify('-7 days'));
        $finished = null;
        foreach ($this->catalog->get('worlds')['worlds'] as $w) {
            $track = $this->tracks[$w['id']] ??= $this->levels->findTrack($w['id']);
            $last = end($track);
            if (!$last) {
                continue;
            }
            $world = ['id' => $w['id'], 'color' => $w['color'], 'name' => $w['i18n'][$lang]['name'] ?? $w['i18n']['fr']['name']];
            $end = $done[$last->getId()] ?? null;
            if ($end !== null && $end >= $since && $finished === null && !$this->logged($user, 'world', $w['id'])) {
                $finished = $world;
            }
            if ($end === null && !isset($data['mission'])) {
                foreach ($track as $level) {
                    if (!isset($done[$level->getId()])) {
                        $text = $level->getContent()['i18n'][$lang] ?? $level->getContent()['i18n']['fr'];
                        $data += ['world' => $world, 'total' => \count($track), 'done' => \count(array_filter($track, static fn (Level $l) => isset($done[$l->getId()]))),
                            'mission' => ['slug' => $level->getSlug(), 'name' => $text['name'], 'concept' => $text['concept'] ?? '', 'hint' => $text['hints'][0] ?? null,
                                'hint2' => \count($text['hints'] ?? []) > 2 ? $text['hints'][1] : null, 'idea' => isset($text['conceptText']) ? [$text['conceptTitle'], $text['conceptText']] : null]];
                        break;
                    }
                }
            }
        }
        if ($finished !== null) {
            return ['world', $finished['id'], ['next' => $data['world'] ?? null, 'world' => $finished] + $data];
        }

        $db = $this->em->getConnection();
        $seen = $user->getLastSeenAt() ?? $user->getRegisteredAt() ?? $now;
        $away = (int) floor(($now->getTimestamp() - $seen->getTimestamp()) / 86400);
        if ($away < max(self::REMINDER_DAYS)) {
            $posts = $this->em->createQuery('SELECT p FROM '.NewsPost::class.' p WHERE p.publishedAt > :since AND p.publishedAt <= :now AND p.stoppedAt IS NULL ORDER BY p.id DESC')
                ->setParameters(['since' => max($user->getNewsOptInAt(), $now->modify('-'.self::NEWS_DAYS.' days')), 'now' => $now])->setMaxResults(1)->getResult();
            if ($posts && !$this->logged($user, 'news', (string) $posts[0]->getId())) {
                return ['news', (string) $posts[0]->getId(), ['post' => ['texts' => $posts[0]->getTexts(), 'hero' => $posts[0]->getHero(), 'screen' => $posts[0]->getScreen()]] + $data];
            }
        }

        $week = GameClock::week($today);
        $monday = GameClock::monday($today);
        $played = $db->fetchFirstColumn('SELECT DISTINCT day FROM player_activity WHERE user_id = ? AND day <= ? ORDER BY day', [$user->getId(), $today->format('Y-m-d')]);
        $streak = ActivityService::computeStreak($played, $today);
        $data['streak'] = $streak['current'];
        $data['days'] = array_map(static fn (int $i) => \in_array($monday->modify("+$i days")->format('Y-m-d'), $played, true), range(0, 6));
        $dow = (int) $paris->format('N');
        if ($dow === 7 && $streak['week'] > 0 && (int) $paris->format('G') >= self::DEFAULT_HOUR && !$this->logged($user, 'recap', $week)) {
            $range = [$user->getId(), $monday->format('Y-m-d')];
            $stars = $db->fetchOne('SELECT COALESCE(SUM(p.stars), 0) FROM level_progress p WHERE p.user_id = ? AND p.first_completed_at >= ?', $range);

            return ['recap', $week, ['stats' => [(int) $db->fetchOne('SELECT COUNT(DISTINCT ref) FROM player_activity WHERE user_id = ? AND day >= ?', $range), (int) $stars]] + $data];
        }

        // Venu aujourd'hui : rien à lui rappeler
        if (!$nudge || $seen->setTimezone($paris->getTimezone())->format('Y-m-d') === $paris->format('Y-m-d')) {
            return null;
        }
        $next = isset($data['mission']);
        $registered = $user->getRegisteredAt();
        $step = \count(array_filter(self::REMINDER_DAYS, static fn (int $d) => $away >= $d));
        $active = $away < self::WEEKLY_MAX_DAYS;
        $data['stuck'] = $next ? $this->stuckOn($user, $data['mission']['slug'], $now) : ['fails' => 0, 'reason' => 'other'];
        // Le cadeau n'est promis qu'une fois l'absence assez longue pour le gagner (BadgeService, « comeback »)
        $gift = $step === array_search(BadgeService::BADGES['comeback']['days'], self::REMINDER_DAYS, true) + 1 && !$db->fetchOne("SELECT 1 FROM user_badge WHERE user_id = ? AND badge = 'comeback'", [$user->getId()]);
        $reminder = $gift ? 'gift' : "reminder$step";
        $weekly = $active && ($step === 0 || $this->logged($user, $reminder, $seen->format('Y-m-d')));
        $candidates = [
            ['welcome', 'once', $next && $done === [] && $registered !== null && $registered > $now->modify('-3 days')],
            ['streak', $week, $this->flags->isOn('daily') && $streak['current'] >= 3 && !$streak['today'] && $streak['restLeft'] === 0],
            ['stuck', $data['mission']['slug'] ?? '', $active && $data['stuck']['fails'] >= self::STUCK_AFTER[0]],
            ['almost', $data['world']['id'] ?? '', $next && $active && $data['done'] > 0 && $data['total'] - $data['done'] <= 2],
            [$reminder, $seen->format('Y-m-d'), $next && $step > 0],
            ['expedition', $week, $weekly && $dow === 1 && $this->flags->isOn('expeditions')],
            ['daily', $week, $weekly && $dow === 3 && $this->flags->isOn('daily')],
            ['bug', $week, $weekly && $dow === 5 && $this->flags->isOn('infinite')],
            ['weekend', $week, $weekly && $dow === 6 && $streak['week'] === 0 && $this->flags->isOn('arena') && $this->flags->isOn('infinite') && $this->flags->isOn('creator')],
        ];
        foreach ($candidates as [$kind, $ref, $wanted]) {
            if ($wanted && !$this->logged($user, $kind, $ref)) {
                return [$kind, $ref, match ($kind) {
                    'expedition' => ['expedition' => $this->activity->expedition($user, $lang)],
                    'bug' => ['bug' => $this->bug->show($this->bug->of($today))],
                    default => [],
                } + $data];
            }
        }

        return null;
    }

    /**
     * Alerte de jeu due pour ce type. Pour un ami ou une aide, seul ce qui est arrivé depuis la dernière alerte du même type compte :
     * plusieurs demandes le même jour donnent un seul e-mail, le reste se voit dans le jeu.
     *
     * @return array{0: string, 1: array}|null référence, données pour compose()
     */
    private function alert(User $user, \DateTimeImmutable $now, string $kind, string $last): ?array
    {
        $since = max($user->getAlertsOptInAt(), $now->modify(self::ALERT_MAX))->format('Y-m-d H:i:s');
        $p = ['u' => $user->getId(), 'since' => \in_array($kind, ['versus', 'turn', 'duel'], true) ? $since : max($since, $last)];
        $sql = match ($kind) {
            'versus' => <<<'SQL'
                SELECT v.code AS ref, v.code, v.map, a.display_name AS rival
                FROM versus v JOIN `user` a ON a.id = v.player_a_id
                WHERE v.status = 'open' AND v.player_b_id = :u AND a.bot = 0 AND v.updated_at > :since AND v.updated_at < :quiet
                ORDER BY v.updated_at DESC LIMIT 5
                SQL,
            'turn' => <<<'SQL'
                SELECT CONCAT(v.code, ':', JSON_LENGTH(v.moves)) AS ref, v.code, v.map, IF(v.player_a_id = :u, b.display_name, a.display_name) AS rival
                FROM versus v JOIN `user` a ON a.id = v.player_a_id JOIN `user` b ON b.id = v.player_b_id
                WHERE v.status = 'playing' AND a.bot = 0 AND b.bot = 0 AND v.updated_at > :since AND v.updated_at < :quiet
                  AND ((v.player_a_id = :u AND JSON_LENGTH(v.moves) % 2 = 0 AND (v.seen_a IS NULL OR v.seen_a < v.updated_at))
                    OR (v.player_b_id = :u AND JSON_LENGTH(v.moves) % 2 = 1 AND (v.seen_b IS NULL OR v.seen_b < v.updated_at)))
                ORDER BY v.updated_at DESC LIMIT 5
                SQL,
            // Une fois par duel : un tournoi à 30 joueurs n'envoie pas 30 e-mails
            'duel' => <<<'SQL'
                SELECT d.code AS ref, d.code AS duel, u.display_name AS rival
                FROM duel d JOIN duel_player p ON p.duel_id = d.id AND p.user_id <> d.owner_id JOIN `user` u ON u.id = p.user_id
                WHERE d.owner_id = :u AND p.joined_at > :since
                  AND NOT EXISTS (SELECT 1 FROM mail_log m WHERE m.user_id = d.owner_id AND m.kind = 'duel' AND m.ref = d.code)
                ORDER BY p.id DESC LIMIT 1
                SQL,
            'helpAsked' => <<<'SQL'
                SELECT r.id AS ref, r.level_id AS level, u.display_name AS rival
                FROM help_request r JOIN `user` u ON u.id = r.asker_id
                WHERE r.helper_id = :u AND r.helper_seen_at IS NULL AND r.created_at >= :since
                ORDER BY r.id DESC LIMIT 1
                SQL,
            // Une demande d'aide envoie aussi une demande d'ami : un seul e-mail pour les deux
            'friendAsked' => <<<'SQL'
                SELECT f.id AS ref, u.display_name AS rival
                FROM friendship f JOIN `user` u ON u.id = f.requester_id
                WHERE f.addressee_id = :u AND f.accepted = 0 AND f.created_at >= :since
                  AND NOT EXISTS (SELECT 1 FROM help_request h WHERE h.asker_id = f.requester_id AND h.helper_id = f.addressee_id)
                ORDER BY f.id DESC LIMIT 1
                SQL,
            'friendAccepted' => <<<'SQL'
                SELECT f.id AS ref, u.display_name AS rival
                FROM friendship f JOIN `user` u ON u.id = f.addressee_id
                WHERE f.requester_id = :u AND f.accepted = 1 AND f.accepted_at >= :since
                ORDER BY f.accepted_at DESC, f.id DESC LIMIT 1
                SQL,
        };
        if ($kind === 'versus' || $kind === 'turn') {
            $p['quiet'] = $now->modify(self::ARENA_QUIET)->format('Y-m-d H:i:s');
        }
        $lang = $user->getLocale() ?? 'fr';
        foreach ($this->em->getConnection()->fetchAllAssociative($sql, $p) as $r) {
            if (!$this->logged($user, $kind, (string) $r['ref'])) {
                return [(string) $r['ref'], ['name' => $user->getDisplayName(), 'avatar' => $user->getAvatar(), 'rival' => $r['rival']]
                    + (isset($r['map']) ? ['versus' => $this->versusMap($r['code'], $r['map'], $lang)] : [])
                    + (isset($r['duel']) ? ['duel' => $r['duel']] : [])
                    + (isset($r['level']) ? ['help' => $this->levels->find($r['level'])?->localizedContent($lang)['name'] ?? ''] : [])];
            }
        }

        return null;
    }

    /** Nom de la carte et son dessin pour l'e-mail : Bip (R) au départ, les drones (x) à leur première case. */
    public function versusMap(string $code, string $id, string $lang): array
    {
        foreach ($this->catalog->get('versus')['maps'] as $m) {
            if ($m['id'] === $id) {
                $rows = str_replace('G', 'c', $m['grid']);
                foreach ($m['drones'] ?? [] as $d) {
                    $rows[$d['from'][1]][$d['from'][0]] = 'x';
                }
                foreach ($m['bases'] as [$x, $y]) {
                    $rows[$y][$x] = 'R';
                }

                return ['code' => $code, 'map' => GameCatalog::texts($m, $lang)['name'] ?? $id, 'rows' => $rows];
            }
        }

        return ['code' => $code, 'map' => $id, 'rows' => []];
    }

    private function isDaytime(\DateTimeImmutable $now): bool
    {
        $hour = (int) $now->setTimezone(new \DateTimeZone(GameClock::TIMEZONE))->format('G');

        return $hour >= self::FIRST_HOUR && $hour < self::LAST_HOUR;
    }

    /** L'heure où il réussit le plus de missions depuis deux mois (Paris), et tout le reste de la journée si ce passage est manqué. */
    private function isHisHour(User $user, \DateTimeImmutable $now): bool
    {
        $paris = new \DateTimeZone(GameClock::TIMEZONE);
        $count = [];
        foreach ($this->em->getConnection()->fetchFirstColumn('SELECT created_at FROM player_activity WHERE user_id = ? AND created_at > ?', [$user->getId(), $now->modify('-60 days')->format('Y-m-d H:i:s')]) as $at) {
            $h = (int) (new \DateTimeImmutable($at))->setTimezone($paris)->format('G');
            $count[$h] = ($count[$h] ?? 0) + 1;
        }
        arsort($count);
        $best = max(self::FIRST_HOUR, min(self::LAST_HOUR - 2, array_key_first($count) ?? self::DEFAULT_HOUR));
        $hour = (int) $now->setTimezone($paris)->format('G');

        return $hour >= $best && $hour < self::LAST_HOUR;
    }

    private function logged(User $user, string $kind, string $ref): bool
    {
        return (bool) $this->em->getConnection()->fetchOne('SELECT 1 FROM mail_log WHERE user_id = ? AND kind = ? AND ref = ?', [$user->getId(), $kind, $ref]);
    }

    /** Noté avant l'envoi (deux passages en même temps n'envoient pas deux fois), retiré si l'envoi échoue. */
    private function deliver(User $user, \DateTimeImmutable $now, string $kind, string $ref, array $data): bool
    {
        $db = $this->em->getConnection();
        if ($db->executeStatement('INSERT IGNORE INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, ?, ?, ?)', [$user->getId(), $kind, $ref, $now->format('Y-m-d H:i:s')]) === 0) {
            return false;
        }
        $lang = $user->getLocale() ?? 'fr';
        $mail = $this->compose($kind, $lang, $data);
        $token = $this->unsubscribeToken($user, \in_array($kind, self::ALERTS, true));
        $ok = $this->sender->send(
            (string) $user->getEmail(), $kind, $mail['params'], $this->sender->link($mail['screen'], $kind), $lang,
            $this->sender->link('unsubscribe/'.$token), $this->sender->apiUrl('/mail/unsubscribe?token='.rawurlencode($token)), $mail['hero'], $mail['blocks'],
        );
        if (!$ok) {
            $db->executeStatement('DELETE FROM mail_log WHERE user_id = ? AND kind = ? AND ref = ?', [$user->getId(), $kind, $ref]);
        }

        return $ok;
    }
}
