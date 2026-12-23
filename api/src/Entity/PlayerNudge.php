<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Invité signalé à l'admin, et message « sauvegarde ta partie » qui l'attend dans le jeu.
 * Pas dans AccountService::OWNED : une fois la partie rangée dans un compte, il n'y a plus rien à demander.
 */
#[ORM\Entity]
class PlayerNudge
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\OneToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** Dernier jour où l'admin a été prévenu qu'il joue */
    #[ORM\Column(type: Types::DATE_IMMUTABLE, nullable: true)]
    private ?\DateTimeImmutable $alertedOn = null;

    /** Dernier message envoyé par l'admin */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $askedAt = null;

    /** Le joueur y a répondu (null : à montrer) */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $seenAt = null;

    public function __construct(User $user)
    {
        $this->user = $user;
    }
}
