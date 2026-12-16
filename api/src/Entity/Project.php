<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Programme gardé par le joueur dans le Labo. Privé : jamais montré à un autre joueur. */
#[ORM\Entity]
class Project
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 10, unique: true)]
    private string $code;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 40)]
    private string $name;

    /** terrain de jeu (web/src/hub/lab.ts) */
    #[ORM\Column(length: 20)]
    private string $terrain;

    #[ORM\Column]
    private array $program = [];

    #[ORM\Column]
    private \DateTimeImmutable $updatedAt;

    public function __construct(string $code, User $user, string $name, string $terrain)
    {
        $this->code = $code;
        $this->user = $user;
        $this->name = $name;
        $this->terrain = $terrain;
        $this->updatedAt = new \DateTimeImmutable();
    }

    public function getCode(): string { return $this->code; }
    public function getUser(): User { return $this->user; }
    public function getName(): string { return $this->name; }
    public function getTerrain(): string { return $this->terrain; }
    public function getProgram(): array { return $this->program; }
    public function getUpdatedAt(): \DateTimeImmutable { return $this->updatedAt; }
    public function rename(string $name): void { $this->name = $name; }
    public function save(array $program): void
    {
        $this->program = $program;
        $this->updatedAt = new \DateTimeImmutable();
    }
    public function getId(): ?int { return $this->id; }
}
