<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Une réussite validée par le serveur, au plus une ligne par jour et par mission.
 * Sert à la régularité (jours pratiqués) et aux expéditions (objectifs par étiquette). Écrit en SQL par ActivityService.
 */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'day', 'ref'])]
class PlayerActivity
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** Jour de jeu (fuseau de GameClock). */
    #[ORM\Column(type: Types::DATE_IMMUTABLE)]
    private \DateTimeImmutable $day;

    /** adventure, infinite, daily, duel, community */
    #[ORM\Column(length: 20)]
    private string $kind;

    /** slug du niveau ou code du puzzle */
    #[ORM\Column(length: 60)]
    private string $ref;

    /** étiquettes séparées par des virgules : loop, cond, var, multi, perfect, record, debug… */
    #[ORM\Column(length: 160)]
    private string $tags;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;
}
