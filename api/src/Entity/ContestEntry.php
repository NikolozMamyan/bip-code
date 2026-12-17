<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Participation à un concours : une création par joueur. Elle n'est montrée qu'une fois validée par un admin. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['contest_id', 'user_id'])]
class ContestEntry
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Contest $contest;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Puzzle $puzzle;

    public function __construct(Contest $contest, User $user, Puzzle $puzzle)
    {
        $this->contest = $contest;
        $this->user = $user;
        $this->puzzle = $puzzle;
    }

    public function getId(): ?int { return $this->id; }
    public function getContest(): Contest { return $this->contest; }
    public function getUser(): User { return $this->user; }
    public function getPuzzle(): Puzzle { return $this->puzzle; }
    public function setPuzzle(Puzzle $puzzle): void { $this->puzzle = $puzzle; }
}
