<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Demande d'ami par code, puis amitié une fois acceptée par l'autre joueur. Aucune messagerie. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['requester_id', 'addressee_id'])]
class Friendship
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $requester;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $addressee;

    #[ORM\Column]
    private bool $accepted = false;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    /** Vide pour les amitiés acceptées avant le 2026-12-22. */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $acceptedAt = null;

    public function __construct(User $requester, User $addressee)
    {
        $this->requester = $requester;
        $this->addressee = $addressee;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getRequester(): User { return $this->requester; }
    public function getAddressee(): User { return $this->addressee; }
    public function isAccepted(): bool { return $this->accepted; }
    public function accept(): void
    {
        if (!$this->accepted) {
            $this->accepted = true;
            $this->acceptedAt = new \DateTimeImmutable();
        }
    }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}
