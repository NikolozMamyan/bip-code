<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Suite de créations choisies par un joueur, à jouer dans l'ordre. Se partage par lien. */
#[ORM\Entity]
class PuzzleCollection
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 10, unique: true)]
    private string $code;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $owner;

    #[ORM\Column(length: 40)]
    private string $name;

    /** @var int[] puzzles, dans l'ordre */
    #[ORM\Column]
    private array $puzzles;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(string $code, User $owner, string $name, array $puzzles)
    {
        $this->code = $code;
        $this->owner = $owner;
        $this->createdAt = new \DateTimeImmutable();
        $this->update($name, $puzzles);
    }

    public function update(string $name, array $puzzles): void
    {
        $this->name = $name;
        $this->puzzles = $puzzles;
    }

    public function getId(): ?int { return $this->id; }
    public function getCode(): string { return $this->code; }
    public function getOwner(): User { return $this->owner; }
    public function getName(): string { return $this->name; }
    public function getPuzzles(): array { return $this->puzzles; }
}
