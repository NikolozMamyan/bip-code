<?php

namespace App\Controller;

use App\Entity\Visit;
use App\Exception\ApiException;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Statistiques d'audience (réservées aux admins) : visiteurs par source et ce qu'ils deviennent.
 * Parcours : prospect (visite) → joueur (compte invité, a lancé le jeu) → a réussi un niveau → inscrit.
 * Pas comptés : l'admin (« c'est moi »), les visiteurs retirés et les robots, voir Visit::STATE.
 */
#[IsGranted('ROLE_ADMIN')]
final class AdminController extends AbstractController
{
    private const JOIN = 'FROM visit v LEFT JOIN `user` u ON u.id = v.user_id';
    private const FROM = self::JOIN.' WHERE v.first_seen_at >= :since AND ('.Visit::STATE.') IS NULL';

    /** Robots probables d'avant la détection des gestes : ordinateur, sans source ni compte, passé une seule fois. */
    private const OLD_BOTS = "human IS NULL AND mark IS NULL AND user_id IS NULL AND sessions = 1 AND device = 'desktop' AND source = 'direct'";

    private const COUNTS = <<<'SQL'
        COUNT(*) AS visitors,
        COUNT(u.id) AS players,
        SUM(CASE WHEN EXISTS (SELECT 1 FROM level_progress p WHERE p.user_id = u.id) THEN 1 ELSE 0 END) AS played,
        SUM(CASE WHEN u.guest = 0 THEN 1 ELSE 0 END) AS registered
        SQL;

    #[Route('/api/admin/stats', methods: ['GET'], format: 'json')]
    public function stats(Connection $db, #[MapQueryParameter] int $days = 30): JsonResponse
    {
        $since = $days > 0 ? (new \DateTimeImmutable("-{$days} days"))->setTime(0, 0) : new \DateTimeImmutable('2000-01-01');
        $params = ['since' => $since->format('Y-m-d H:i:s')];
        $counts = static fn (array $r): array => [
            'visitors' => (int) $r['visitors'],
            'players' => (int) $r['players'],
            'played' => (int) $r['played'],
            'registered' => (int) $r['registered'],
        ];

        $totals = $db->fetchAssociative('SELECT '.self::COUNTS.' '.self::FROM, $params);
        $sources = $db->fetchAllAssociative('SELECT v.source, '.self::COUNTS.' '.self::FROM.' GROUP BY v.source ORDER BY visitors DESC', $params);
        $daily = $db->fetchAllAssociative('SELECT DATE(v.first_seen_at) AS day, '.self::COUNTS.' '.self::FROM.' GROUP BY day ORDER BY day', $params);
        $online = (new \DateTimeImmutable('-'.Visit::ONLINE_SECONDS.' seconds'))->format('Y-m-d H:i:s');
        [$join, $state] = [self::JOIN, Visit::STATE];
        // Vus pendant la période, même arrivés avant ; les écartés à part, pour qu'une vague de robots ne remplisse pas la liste
        $list = static fn (string $which): array => $db->fetchAllAssociative(<<<SQL
            SELECT v.id, ($state) AS state, COALESCE(u.admin, 0) AS admin, v.last_seen_at >= :online AS online, v.source, v.medium, v.campaign, v.referrer, v.device, v.sessions, v.first_seen_at, v.last_seen_at,
                   u.display_name, u.guest, u.registered_at,
                   (SELECT COUNT(*) FROM level_progress p WHERE p.user_id = u.id) AS levels,
                   (SELECT COALESCE(SUM(p.stars), 0) FROM level_progress p WHERE p.user_id = u.id) AS stars
            $join
            WHERE v.last_seen_at >= :since AND $which
            ORDER BY v.last_seen_at DESC
            LIMIT 300
            SQL, $params + ['online' => $online]);
        $visitors = [...$list("COALESCE(($state), 'me') = 'me'"), ...$list("($state) IN ('bot', 'hidden')")];

        $date = static fn (?string $d): ?string => $d === null ? null : (new \DateTimeImmutable($d))->format(\DATE_ATOM);

        return $this->json([
            'days' => $days,
            'totals' => $counts($totals),
            'sources' => array_map(static fn ($r) => ['source' => $r['source']] + $counts($r), $sources),
            'daily' => array_map(static fn ($r) => ['day' => $r['day']] + $counts($r), $daily),
            'online' => (int) $db->fetchOne("SELECT COUNT(*) $join WHERE v.last_seen_at >= ? AND ($state) IS NULL", [$online]),
            'oldBots' => (int) $db->fetchOne('SELECT COUNT(*) FROM visit WHERE '.self::OLD_BOTS),
            'visitors' => array_map(static fn ($r) => [
                'id' => (int) $r['id'],
                'state' => $r['state'],
                'admin' => (bool) $r['admin'],
                'online' => (bool) $r['online'],
                'source' => $r['source'],
                'medium' => $r['medium'],
                'campaign' => $r['campaign'],
                'referrer' => $r['referrer'],
                'device' => $r['device'],
                'sessions' => (int) $r['sessions'],
                'firstSeenAt' => $date($r['first_seen_at']),
                'lastSeenAt' => $date($r['last_seen_at']),
                'status' => $r['display_name'] === null ? 'prospect' : ((int) $r['guest'] === 1 ? 'player' : 'registered'),
                'displayName' => $r['display_name'],
                'registeredAt' => $date($r['registered_at']),
                'levels' => (int) $r['levels'],
                'stars' => (int) $r['stars'],
            ], $visitors),
        ]);
    }

    /** « C'est moi » (affiché, pas compté), retirer, ou remettre dans les statistiques (null). Ne touche jamais au compte du joueur. */
    #[Route('/api/admin/visits/{id<\d+>}', methods: ['PATCH'], format: 'json')]
    public function mark(int $id, Request $request, Connection $db): JsonResponse
    {
        $body = $request->toArray();
        $mark = $body['mark'] ?? null;
        if (!\array_key_exists('mark', $body) || !\in_array($mark, ['me', 'hidden', null], true)) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        $visit = $db->fetchAssociative('SELECT user_id, mark FROM visit WHERE id = ?', [$id]);
        if ($visit === false) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        // Remettre un robot, c'est dire qu'il est humain
        $db->executeStatement('UPDATE visit SET mark = ?, human = IF(?, 1, human) WHERE id = ?', [$mark, $mark === null ? 1 : 0, $id]);
        // « C'est moi » vaut pour tous les appareils du même compte
        if ($visit['user_id'] !== null && $mark === 'me') {
            $db->executeStatement("UPDATE visit SET mark = 'me' WHERE user_id = ? AND mark IS NULL", [$visit['user_id']]);
        } elseif ($visit['user_id'] !== null && $visit['mark'] === 'me') {
            $db->executeStatement("UPDATE visit SET mark = NULL WHERE user_id = ? AND mark = 'me'", [$visit['user_id']]);
        }

        return $this->json(['id' => $id, 'mark' => $mark]);
    }

    /** Écarte les anciens robots probables ; un vrai visiteur parmi eux est recompté dès son prochain geste sur le site. */
    #[Route('/api/admin/visits/bots', methods: ['POST'], format: 'json')]
    public function sweepBots(Connection $db): JsonResponse
    {
        return $this->json(['count' => $db->executeStatement('UPDATE visit SET human = 0 WHERE '.self::OLD_BOTS)]);
    }
}
