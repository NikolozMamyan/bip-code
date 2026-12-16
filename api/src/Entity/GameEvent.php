<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Événement de jeu pour les statistiques internes. Ni adresse IP, ni code du joueur, ni texte libre.
 * Catalogue : App\Service\EventLog. Purge : app:analytics:purge.
 */
#[ORM\Entity]
#[ORM\Index(columns: ['name', 'created_at'])]
#[ORM\Index(columns: ['user_id', 'created_at'])]
#[ORM\Index(columns: ['session_id'])]
#[ORM\Index(columns: ['created_at'])]
class GameEvent
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** Identifiant donné par le client : un envoi répété n'est compté qu'une fois. */
    #[ORM\Column(length: 36, unique: true, nullable: true)]
    private ?string $eventId = null;

    #[ORM\Column(length: 40)]
    private string $name;

    /** Compte supprimé : l'événement reste, anonyme. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $user = null;

    #[ORM\Column(length: 36, nullable: true)]
    private ?string $sessionId = null;

    /** adventure, infinite, daily, arena, creator, lab, home, hub */
    #[ORM\Column(length: 20, nullable: true)]
    private ?string $mode = null;

    /** mission concernée (slug ou code) */
    #[ORM\Column(length: 60, nullable: true)]
    private ?string $ref = null;

    /** précision courte et fermée : raison d'échec, langue, appareil… */
    #[ORM\Column(length: 40, nullable: true)]
    private ?string $detail = null;

    /** mesure : durée en secondes, nombre de blocs… */
    #[ORM\Column(nullable: true)]
    private ?int $value = null;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;
}
