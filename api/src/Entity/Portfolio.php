<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Portfolio rendu public par son joueur : un lien, calculé à chaque lecture. Le supprimer le rend de nouveau privé. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id'])]
class Portfolio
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

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(string $code, User $user)
    {
        $this->code = $code;
        $this->user = $user;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getCode(): string { return $this->code; }
    public function getUser(): User { return $this->user; }
    public function getId(): ?int { return $this->id; }
}
