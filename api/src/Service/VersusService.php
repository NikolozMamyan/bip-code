<?php

namespace App\Service;

use App\Entity\User;
use App\Entity\Versus;
use App\Exception\ApiException;
use App\Game\Duel;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Duel coup par coup : un bloc par tour, ajouté au programme de son Bip. Même règle que web/src/game/versus.ts.
 * Un coup qui fait perdre Bip (mur, drone…) est annulé et le tour passe. Si le joueur 0 sort le premier,
 * le joueur 1 a une dernière chance au même nombre de coups : s'il sort aussi, match nul.
 */
final class VersusService
{
    public const MAX_OPEN = 5;
    public const BOT_NAME = 'Bip-Bot';
    /** Défis lancés par leur nom (classement, amis) : 5 par jour au plus, pour qu'aucun joueur ne soit inondé. */
    public const CHALLENGES_PER_DAY = 5;
    public const CHALLENGE_FROM = ['everyone', 'friends', 'nobody'];
    /** Sans coup pendant 3 jours, celui qui devait jouer perd. */
    public const DEADLINE = '+3 days';
    /** Vu il y a moins de 12 s : en ligne (l'écran se rafraîchit toutes les 2 s). */
    private const ONLINE = 12;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly GameCatalog $catalog,
        private readonly EventLog $events,
    ) {}

    public function find(string $code): Versus
    {
        $v = $this->em->getRepository(Versus::class)->findOneBy(['code' => strtoupper($code)]) ?? throw new ApiException(404, 'versus_gone', 'error.versus_gone');
        $this->expire($v);

        return $v;
    }

    /** Duel d'entraînement contre Bip-Bot, robot de niveau facile présenté comme tel. */
    public function againstBot(User $me): Versus
    {
        $bot = $this->em->getRepository(User::class)->findOneBy(['bot' => true]);
        if ($bot === null) {
            $bot = new User(self::BOT_NAME);
            $bot->markBot();
            $bot->setAvatar('mecha');
            $bot->setChallengeFrom('nobody');
            $this->em->persist($bot);
            $this->em->flush();
        }

        return $this->between($me, $bot) ?? $this->open($me, null, $bot, 'bot');
    }

    /** Duel par lien : le premier qui l'ouvre devient l'adversaire. */
    public function create(User $owner, ?string $map = null): Versus
    {
        return $this->open($owner, $map, null, null);
    }

    /**
     * Défi lancé par son nom : seulement si le joueur l'accepte (réglage « qui peut me défier »), 5 par jour au plus.
     * S'ils ont déjà un duel en cours, c'est celui-là qui est rendu.
     */
    public function challenge(User $me, int $id): Versus
    {
        $target = $this->em->find(User::class, $id);
        if ($target === null || !$this->canBeChallenged($me, $target)) {
            throw new ApiException(403, 'versus_refused', 'error.versus_refused');
        }
        $sent = (int) $this->em->getConnection()->fetchOne("SELECT COUNT(*) FROM game_event WHERE user_id = ? AND name = 'arena_challenge_created' AND mode = 'versus' AND detail = 'invite' AND created_at > ?",
            [$me->getId(), (new \DateTimeImmutable('-24 hours'))->format('Y-m-d H:i:s')]);
        if ($sent >= self::CHALLENGES_PER_DAY) {
            throw new ApiException(429, 'versus_daily', 'error.versus_daily');
        }

        return $this->between($me, $target) ?? $this->open($me, null, $target, 'invite');
    }

    /** Revanche contre l'adversaire d'un duel fini (même s'il n'accepte plus les défis d'inconnus : il vient de jouer contre lui). */
    public function rematch(Versus $v, User $me): Versus
    {
        $seat = $this->seat($v, $me);
        $other = $seat === 0 ? $v->getPlayerB() : $v->getPlayerA();
        if ($v->getStatus() === Versus::DONE && $other?->isBot()) {
            return $this->againstBot($me);
        }
        if ($v->getStatus() !== Versus::DONE || $other === null || $other->getChallengeFrom() === 'nobody') {
            throw new ApiException(409, 'versus_refused', 'error.versus_refused');
        }

        return $this->between($me, $other) ?? $this->open($me, null, $other, 'rematch');
    }

    /** Peut-on lui proposer un duel ? Ni soi-même, ni un admin, et selon son réglage. */
    public function canBeChallenged(User $me, User $target): bool
    {
        return $target->getId() !== $me->getId() && !$target->isAdmin() && $this->canChallenge($me, $target);
    }

    /** Réglage du joueur, et amitié s'il ne veut que ses amis. */
    public function canChallenge(User $me, User $target): bool
    {
        return match ($target->getChallengeFrom()) {
            'everyone' => true,
            'friends' => (bool) $this->em->getConnection()->fetchOne('SELECT 1 FROM friendship WHERE accepted = 1 AND ((requester_id = :a AND addressee_id = :b) OR (requester_id = :b AND addressee_id = :a))', ['a' => $me->getId(), 'b' => $target->getId()]),
            default => false,
        };
    }

    public function setChallengeFrom(User $me, mixed $who): void
    {
        if (!\in_array($who, self::CHALLENGE_FROM, true)) {
            throw new ApiException(422, 'versus_invalid', 'error.versus_invalid');
        }
        $me->setChallengeFrom($who);
        $this->em->flush();
    }

    private function open(User $owner, ?string $map, ?User $invited, ?string $detail): Versus
    {
        // Contre Bip-Bot, le duel commence aussitôt : ce n'est pas un défi en attente
        $open = $invited?->isBot() ? 0 : $this->em->getRepository(Versus::class)->count(['playerA' => $owner, 'status' => Versus::OPEN]);
        if ($open >= self::MAX_OPEN) {
            throw new ApiException(409, 'versus_too_many', 'error.versus_too_many');
        }
        $ids = array_column($this->catalog->get('versus')['maps'], 'id');
        if ($map !== null && !\in_array($map, $ids, true)) {
            throw new ApiException(422, 'versus_invalid', 'error.versus_invalid');
        }
        $v = new Versus($owner, $map ?? $ids[array_rand($ids)], $invited);
        // Bip-Bot accepte tout de suite
        if ($invited?->isBot()) {
            $v->join($invited);
        }
        $this->em->persist($v);
        $this->em->flush();
        $this->events->log('arena_challenge_created', $owner, 'versus', $v->getCode(), $detail);

        return $v;
    }

    /** Duel encore ouvert ou en cours entre ces deux joueurs. */
    private function between(User $a, User $b): ?Versus
    {
        return $this->em->createQuery('SELECT v FROM App\Entity\Versus v WHERE v.status <> :done AND ((v.playerA = :a AND v.playerB = :b) OR (v.playerA = :b AND v.playerB = :a))')
            ->setParameters(['done' => Versus::DONE, 'a' => $a, 'b' => $b])->setMaxResults(1)->getOneOrNullResult();
    }

    /** Rejoindre par le lien, ou accepter le défi reçu. */
    public function join(Versus $v, User $user): void
    {
        if ($v->seatOf($user) === 0 || ($v->seatOf($user) === 1 && $v->getStatus() !== Versus::OPEN)) {
            return;
        }
        $this->em->wrapInTransaction(function () use ($v, $user): void {
            $this->lock($v);
            if ($v->getStatus() !== Versus::OPEN || ($v->getPlayerB() !== null && $v->getPlayerB()->getId() !== $user->getId())) {
                throw new ApiException(409, 'versus_full', 'error.versus_full');
            }
            $v->join($user);
        });
    }

    /** @param array<string, mixed> $input bloc envoyé par le client : {k, n?} */
    public function play(Versus $v, User $user, array $input): void
    {
        $this->em->wrapInTransaction(function () use ($v, $user, $input): void {
            $this->lock($v);
            $seat = $this->seat($v, $user);
            if ($v->getStatus() !== Versus::PLAYING) {
                throw new ApiException(409, 'versus_over', 'error.versus_over');
            }
            if ($v->turn() !== $seat) {
                throw new ApiException(409, 'versus_not_your_turn', 'error.versus_not_your_turn');
            }
            $map = $this->map($v->getMap());
            $block = $this->block($input, \count($v->getMoves()));
            [$state] = Duel::replay($map, $v->getMoves(), 0);
            [$state] = Duel::play($map, $state, $seat, $block);
            $v->addMove($seat, $block);
            if ($end = Duel::outcome($state, \count($v->getMoves()))) {
                $v->finish(...$end);
            }
            // Contre Bip-Bot, il répond aussitôt
            $other = $seat === 0 ? $v->getPlayerB() : $v->getPlayerA();
            if ($v->getStatus() === Versus::PLAYING && $other?->isBot()) {
                $reply = ['id' => 'v'.\count($v->getMoves())] + Duel::botMove($map, $state, 1 - $seat, random_int(0, 99));
                [$state] = Duel::play($map, $state, 1 - $seat, $reply);
                $v->addMove(1 - $seat, $reply);
                if ($end = Duel::outcome($state, \count($v->getMoves()))) {
                    $v->finish(...$end);
                }
            }
            if ($v->getStatus() === Versus::DONE) {
                $this->events->log('arena_challenge_completed', $user, 'versus', $v->getCode(), $v->getEnding(), \count($v->getMoves()));
            }
        });
    }

    public function forfeit(Versus $v, User $user): void
    {
        $this->em->wrapInTransaction(function () use ($v, $user): void {
            $this->lock($v);
            $seat = $this->seat($v, $user);
            if ($v->getStatus() === Versus::OPEN) {
                $v->finish(null, $seat === 0 ? 'cancel' : 'declined');
            } elseif ($v->getStatus() === Versus::PLAYING) {
                $v->finish(1 - $seat, 'forfeit');
            }
        });
    }

    /** Le joueur regarde le duel : il est « en ligne » pour l'autre. Écrit au plus toutes les 5 s. */
    public function touch(Versus $v, User $user): void
    {
        $seat = $v->seatOf($user);
        $seen = $seat === 0 ? $v->getSeenA() : $v->getSeenB();
        if ($seat !== null && $v->getStatus() !== Versus::DONE && (!$seen || $seen < new \DateTimeImmutable('-5 seconds'))) {
            $v->seen($seat);
            $this->em->flush();
        }
    }

    public function present(Versus $v, User $me, string $locale): array
    {
        $map = $this->map($v->getMap());
        $online = new \DateTimeImmutable('-'.self::ONLINE.' seconds');
        $player = static fn (?User $u, ?\DateTimeImmutable $seen) => $u ? [
            'displayName' => $u->getDisplayName(),
            'avatar' => $u->getAvatar(),
            'me' => $u->getId() === $me->getId(),
            'online' => $u->isBot() || ($seen !== null && $seen > $online),
            'bot' => $u->isBot(),
        ] : null;
        $moves = $v->getMoves();
        [$state, $replay] = Duel::replay($map, $moves);

        return [
            'code' => $v->getCode(),
            'status' => $v->getStatus(),
            'seat' => $v->seatOf($me),
            'turn' => $v->turn(),
            'winner' => $v->getWinner(),
            'ending' => $v->getEnding(),
            'map' => ['id' => $map['id'], 'color' => $map['color']] + GameCatalog::texts($map, $locale) + ['grid' => $map['grid'], 'bases' => $map['bases'], 'gems' => Duel::gems($map)],
            'state' => Duel::snapshot($state),
            'replay' => $replay,
            'lives' => Duel::LIVES,
            'zapRange' => Duel::ZAP_RANGE,
            'maxMove' => Duel::MAX_MOVE,
            'maxTurns' => Duel::MAX_TURNS,
            'players' => [$player($v->getPlayerA(), $v->getSeenA()), $player($v->getPlayerB(), $v->getSeenB())],
            'moves' => $moves,
            'deadline' => $v->getStatus() === Versus::PLAYING ? $v->getUpdatedAt()->modify(self::DEADLINE)->format(\DATE_ATOM) : null,
            'createdAt' => $v->getCreatedAt()->format(\DATE_ATOM),
        ];
    }

    /** Mes duels coup par coup : ceux où c'est à moi d'abord, puis du plus récent au plus ancien. */
    public function list(User $me, string $locale, int $limit = 20): array
    {
        $rows = $this->em->createQuery('SELECT v FROM App\Entity\Versus v WHERE (v.playerA = :me OR v.playerB = :me) AND (v.ending IS NULL OR v.ending NOT IN (:hidden) OR (v.ending = :declined AND v.playerA = :me)) ORDER BY v.updatedAt DESC')
            ->setParameters(['me' => $me, 'hidden' => ['cancel', 'declined'], 'declined' => 'declined'])->setMaxResults($limit)->getResult();
        // Un duel dont la carte a été retirée du catalogue ne s'affiche plus
        $ids = array_column($this->catalog->get('versus')['maps'], 'id');
        $rows = array_values(array_filter($rows, static fn (Versus $v) => \in_array($v->getMap(), $ids, true)));
        $items = array_map(function (Versus $v) use ($me, $locale): array {
            $this->expire($v);
            $seat = $v->seatOf($me);
            $other = $seat === 0 ? $v->getPlayerB() : $v->getPlayerA();
            $map = $this->map($v->getMap());

            return [
                'code' => $v->getCode(),
                'status' => $v->getStatus(),
                'map' => GameCatalog::texts($map, $locale)['name'] ?? $map['id'],
                'color' => $map['color'],
                'opponent' => $other ? ['displayName' => $other->getDisplayName(), 'avatar' => $other->getAvatar(), 'bot' => $other->isBot()] : null,
                'myTurn' => $v->getStatus() === Versus::PLAYING && $v->turn() === $seat,
                'invited' => $v->getStatus() === Versus::OPEN && $seat === 1,
                'result' => match (true) {
                    $v->getStatus() !== Versus::DONE => null,
                    $v->getWinner() === null => 'declined',
                    $v->getWinner() === Versus::DRAW => 'draw',
                    default => $v->getWinner() === $seat ? 'win' : 'lose',
                },
                'moves' => \count($v->getMoves()),
                'updatedAt' => $v->getUpdatedAt()->format(\DATE_ATOM),
            ];
        }, $rows);
        usort($items, static fn (array $a, array $b) => [$b['invited'], $b['myTurn']] <=> [$a['invited'], $a['myTurn']]);

        return $items;
    }

    /** Délai dépassé : celui qui devait jouer perd. */
    private function expire(Versus $v): void
    {
        if ($v->getStatus() === Versus::PLAYING && $v->getUpdatedAt()->modify(self::DEADLINE) < new \DateTimeImmutable()) {
            $v->finish(1 - $v->turn(), 'timeout');
            $this->em->flush();
        }
    }

    private function lock(Versus $v): void
    {
        $this->em->getConnection()->fetchOne('SELECT id FROM versus WHERE id = ? FOR UPDATE', [$v->getId()]);
        $this->em->refresh($v);
    }

    private function seat(Versus $v, User $user): int
    {
        return $v->seatOf($user) ?? throw new ApiException(403, 'versus_not_player', 'error.versus_not_player');
    }

    /** Carte de l'arène (content/catalog/versus.json). */
    private function map(string $id): array
    {
        foreach ($this->catalog->get('versus')['maps'] as $m) {
            if ($m['id'] === $id) {
                return $m;
            }
        }
        throw new ApiException(404, 'versus_gone', 'error.versus_gone');
    }

    /** Un seul bloc : avancer de 1 à 3 cases, tourner ou zapper. */
    private function block(array $input, int $index): array
    {
        $k = $input['k'] ?? null;
        $n = $input['n'] ?? 1;
        $turn = $input['t'] ?? null;
        if (!\is_string($k) || !\in_array($k, Duel::BLOCKS, true) || !\is_int($n) || $n < 1 || $n > ($k === 'move' ? Duel::MAX_MOVE : 1)
            || ($turn !== null && ($k !== 'move' || !\in_array($turn, ['left', 'right'], true)))) {
            throw new ApiException(422, 'versus_invalid', 'error.versus_invalid');
        }

        // Avancer, puis tourner si on veut (t : left ou right)
        return ['id' => "v$index", 'k' => $k] + ($k === 'move' ? ['n' => $n] + ($turn ? ['t' => $turn] : []) : []);
    }
}
