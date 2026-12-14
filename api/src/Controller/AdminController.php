<?php

namespace App\Controller;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Statistiques d'audience (réservées aux admins) : visiteurs par source et ce qu'ils deviennent.
 * Parcours : prospect (visite) → joueur (compte invité, a lancé le jeu) → a réussi un niveau → inscrit.
 * Les comptes admin sont exclus.
 */
#[IsGranted('ROLE_ADMIN')]
final class AdminController extends AbstractController
{
    private const FROM = <<<'SQL'
        FROM visit v
        LEFT JOIN `user` u ON u.id = v.user_id
        WHERE v.first_seen_at >= :since AND COALESCE(u.admin, 0) = 0
        SQL;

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
        $visitors = $db->fetchAllAssociative(<<<SQL
            SELECT v.source, v.medium, v.campaign, v.referrer, v.device, v.sessions, v.first_seen_at, v.last_seen_at,
                   u.display_name, u.guest, u.registered_at,
                   (SELECT COUNT(*) FROM level_progress p WHERE p.user_id = u.id) AS levels,
                   (SELECT COALESCE(SUM(p.stars), 0) FROM level_progress p WHERE p.user_id = u.id) AS stars
            {$this->from()}
            ORDER BY v.last_seen_at DESC
            LIMIT 300
            SQL, $params);

        $date = static fn (?string $d): ?string => $d === null ? null : (new \DateTimeImmutable($d))->format(\DATE_ATOM);

        return $this->json([
            'days' => $days,
            'totals' => $counts($totals),
            'sources' => array_map(static fn ($r) => ['source' => $r['source']] + $counts($r), $sources),
            'daily' => array_map(static fn ($r) => ['day' => $r['day']] + $counts($r), $daily),
            'visitors' => array_map(static fn ($r) => [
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

    private function from(): string
    {
        return self::FROM;
    }
}
