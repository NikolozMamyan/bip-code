<?php

namespace App\Service;

use App\Entity\Friendship;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\UserRepository;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\ORM\EntityManagerInterface;

/** Amis par code et classements de la communauté (admins toujours exclus). */
final class SocialService
{
    public const MAX_FRIENDS = 100;
    /** Tableau => score par joueur. */
    private const BOARDS = [
        'weekly' => 'SELECT user_id, SUM(amount) AS score FROM xp_event WHERE created_at >= :monday AND kind <> \'course\' GROUP BY user_id',
        'infinite' => "SELECT r.user_id, COUNT(*) AS score FROM puzzle_result r JOIN puzzle p ON p.id = r.puzzle_id WHERE p.source = 'infinite' GROUP BY r.user_id",
        'perfect' => 'SELECT user_id, SUM(n) AS score FROM (SELECT user_id, COUNT(*) AS n FROM level_progress WHERE stars = 3 GROUP BY user_id UNION ALL SELECT r.user_id, COUNT(*) FROM puzzle_result r JOIN puzzle p ON p.id = r.puzzle_id WHERE r.stars = 3 AND p.source <> \'course\' AND (p.owner_id IS NULL OR p.owner_id <> r.user_id OR p.source = \'infinite\') GROUP BY r.user_id) x GROUP BY user_id',
        'stars' => 'SELECT user_id, SUM(stars) AS score FROM level_progress GROUP BY user_id',
    ];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserRepository $users,
        private readonly GameClock $clock,
    ) {}

    public static function boards(): array
    {
        return array_keys(self::BOARDS);
    }

    /** Envoie une demande, ou accepte celle que l'autre avait déjà envoyée. */
    public function request(User $me, string $code): void
    {
        $other = $this->users->findOneBy(['inviteCode' => strtoupper(trim($code))]);
        if ($other === null || $other === $me) {
            throw new ApiException(404, 'friend_not_found', 'error.friend_not_found');
        }
        $repo = $this->em->getRepository(Friendship::class);
        $theirs = $repo->findOneBy(['requester' => $other, 'addressee' => $me]);
        if ($theirs !== null) {
            $theirs->accept();
        } elseif ($repo->findOneBy(['requester' => $me, 'addressee' => $other]) === null) {
            if ($repo->count(['requester' => $me]) >= self::MAX_FRIENDS) {
                throw new ApiException(409, 'friends_full', 'error.friends_full');
            }
            $this->em->persist(new Friendship($me, $other));
        }
        $this->em->flush();
    }

    public function accept(User $me, int $id): void
    {
        $f = $this->em->find(Friendship::class, $id);
        if ($f === null || $f->getAddressee() !== $me) {
            throw new ApiException(404, 'friend_not_found', 'error.friend_not_found');
        }
        $f->accept();
        $this->em->flush();
    }

    /** Refuse une demande, l'annule ou retire un ami (des deux côtés). */
    public function remove(User $me, int $id): void
    {
        $f = $this->em->find(Friendship::class, $id);
        if ($f === null || ($f->getAddressee() !== $me && $f->getRequester() !== $me)) {
            throw new ApiException(404, 'friend_not_found', 'error.friend_not_found');
        }
        $this->em->remove($f);
        $this->em->flush();
    }

    /** @return array{friends: list<array>, received: list<array>, sent: int} */
    public function overview(User $me): array
    {
        $rows = $this->em->getConnection()->fetchAllAssociative(<<<'SQL'
            SELECT f.id, f.accepted, f.addressee_id = :me AS received, u.display_name, u.avatar
            FROM friendship f JOIN `user` u ON u.id = IF(f.requester_id = :me, f.addressee_id, f.requester_id)
            WHERE f.requester_id = :me OR f.addressee_id = :me ORDER BY u.display_name
            SQL, ['me' => $me->getId()]);
        $pick = static fn (callable $keep) => array_values(array_map(
            static fn (array $r) => ['id' => (int) $r['id'], 'displayName' => $r['display_name'], 'avatar' => $r['avatar']],
            array_filter($rows, $keep),
        ));

        return [
            'friends' => $pick(static fn (array $r) => $r['accepted']),
            'received' => $pick(static fn (array $r) => !$r['accepted'] && $r['received']),
            // Le nom d'un joueur n'est montré à l'autre qu'une fois la demande acceptée
            'sent' => \count(array_filter($rows, static fn (array $r) => !$r['accepted'] && !$r['received'])),
        ];
    }

    /** @return array{entries: list<array>, me: ?array} */
    public function board(string $board, User $me, bool $friends, int $limit = 50): array
    {
        $sql = self::BOARDS[$board] ?? throw new ApiException(404, 'not_found', 'error.not_found');
        $db = $this->em->getConnection();
        $params = [];
        $types = [];
        if ($board === 'weekly') {
            $params['monday'] = $this->clock->startOf(GameClock::monday($this->clock->today()))->format('Y-m-d H:i:s');
        }
        $only = '';
        $mates = array_map(intval(...), $db->fetchFirstColumn('SELECT IF(requester_id = :me, addressee_id, requester_id) FROM friendship WHERE accepted = 1 AND (requester_id = :me OR addressee_id = :me)', ['me' => $me->getId()]));
        if ($friends) {
            $params['ids'] = [$me->getId(), ...$mates];
            $types['ids'] = ArrayParameterType::INTEGER;
            $only = 'AND u.id IN (:ids)';
        }
        $ranked = "SELECT u.id, u.display_name, u.avatar, u.guest, u.challenge_from, s.score, RANK() OVER (ORDER BY s.score DESC) AS place FROM ($sql) s JOIN `user` u ON u.id = s.user_id WHERE u.admin = 0 AND s.score > 0 $only";
        // « Défier » (duel coup par coup) : seulement si son réglage le permet
        $entry = static fn (array $r) => [
            'id' => (int) $r['id'],
            'challenge' => (int) $r['id'] !== $me->getId() && ($r['challenge_from'] === 'everyone' || ($r['challenge_from'] === 'friends' && \in_array((int) $r['id'], $mates, true))),
            'rank' => (int) $r['place'],
            'displayName' => $r['display_name'],
            'avatar' => $r['avatar'],
            'guest' => (bool) $r['guest'],
            'score' => (int) $r['score'],
            'me' => (int) $r['id'] === $me->getId(),
        ];
        $mine = $db->fetchAssociative("SELECT * FROM ($ranked) t WHERE t.id = :mine", $params + ['mine' => $me->getId()], $types);

        return [
            'entries' => array_map($entry, $db->fetchAllAssociative("$ranked ORDER BY place, u.id LIMIT $limit", $params, $types)),
            'me' => $mine === false ? null : $entry($mine),
        ];
    }
}
