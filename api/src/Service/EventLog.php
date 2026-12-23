<?php

namespace App\Service;

use App\Entity\User;
use Doctrine\DBAL\Connection;

/**
 * Catalogue et écriture des événements de jeu. Les réussites et les récompenses viennent toujours du serveur ;
 * le client n'envoie que ce que lui seul voit (missions ouvertes, échecs, indices, vues).
 */
final class EventLog
{
    /** Acceptés depuis le client (POST /api/events). */
    public const CLIENT = [
        'session_started', 'session_ended', 'tutorial_started', 'level_started', 'level_abandoned', 'program_executed', 'program_failed',
        'hint_used', 'python_view_opened', 'python_program_executed', 'daily_challenge_started', 'certificate_generated',
        'certificate_downloaded', 'certificate_shared', 'arena_challenge_shared', 'creator_level_played', 'premium_interest_viewed',
    ];
    /** Écrits par le serveur seulement. */
    public const SERVER = [
        'account_created', 'guest_created', 'referral_completed', 'tutorial_completed', 'level_completed', 'daily_challenge_completed',
        'weekly_expedition_completed', 'infinite_level_generated', 'infinite_level_completed', 'arena_challenge_created',
        'arena_challenge_completed', 'creator_level_created', 'creator_level_published', 'cosmetic_equipped', 'shop_purchase', 'premium_interest_clicked',
        'checkout_started', 'purchase_completed', 'subscription_started', 'subscription_cancelled',
    ];

    public function __construct(private readonly Connection $db) {}

    public function log(string $name, ?User $user, ?string $mode = null, ?string $ref = null, ?string $detail = null, ?int $value = null, ?string $sessionId = null, ?string $eventId = null): void
    {
        $this->db->executeStatement(
            'INSERT IGNORE INTO game_event (event_id, name, user_id, session_id, mode, ref, detail, value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$eventId, $name, $user?->getId(), $sessionId, $mode, $ref, $detail, $value, (new \DateTimeImmutable())->format('Y-m-d H:i:s')],
        );
    }
}
