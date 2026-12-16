<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Certificat rendu public par son joueur, vérifiable par lien. Le supprimer le rend de nouveau privé. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'badge'])]
class CertificateShare
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 12, unique: true)]
    private string $code;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 40)]
    private string $badge;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(string $code, User $user, string $badge)
    {
        $this->code = $code;
        $this->user = $user;
        $this->badge = $badge;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getCode(): string { return $this->code; }
    public function getUser(): User { return $this->user; }
    public function getBadge(): string { return $this->badge; }
    public function getId(): ?int { return $this->id; }
}
