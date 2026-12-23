<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Famille d'un compte parent. L'enfant la rejoint lui-même avec le code. */
#[ORM\Entity]
class Family
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\OneToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $owner;

    #[ORM\Column(length: 10, unique: true)]
    private string $code;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(User $owner, string $code)
    {
        $this->owner = $owner;
        $this->code = $code;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getOwner(): User { return $this->owner; }
    public function getCode(): string { return $this->code; }
}
