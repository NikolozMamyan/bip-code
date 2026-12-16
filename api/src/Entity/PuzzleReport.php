<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Signalement d'une création par un joueur (un seul par joueur et par création). */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['puzzle_id', 'user_id'])]
class PuzzleReport
{
    public const REASONS = ['name', 'broken', 'other'];

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Puzzle $puzzle;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 12)]
    private string $reason;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(Puzzle $puzzle, User $user, string $reason)
    {
        $this->puzzle = $puzzle;
        $this->user = $user;
        $this->reason = $reason;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getReason(): string { return $this->reason; }
}
