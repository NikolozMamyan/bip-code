<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** Meilleur résultat d'un joueur sur un puzzle : moins de blocs, puis moins d'actions de Bip. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'puzzle_id'])]
#[ORM\Index(columns: ['puzzle_id', 'ranked_blocks', 'ranked_cost'])]
class PuzzleResult
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Puzzle $puzzle;

    #[ORM\Column(type: Types::SMALLINT)]
    private int $stars = 0;

    #[ORM\Column]
    private int $blocks = 0;

    #[ORM\Column]
    private int $cost = 0;

    #[ORM\Column(type: Types::JSON)]
    private array $program = [];

    /** Score retenu pour le classement : figé quand la période du défi est finie (null : hors classement). */
    #[ORM\Column(nullable: true)]
    private ?int $rankedBlocks = null;

    #[ORM\Column(nullable: true)]
    private ?int $rankedCost = null;

    /** A regardé les solutions des autres : son score de classement ne bouge plus. */
    #[ORM\Column(options: ['default' => false])]
    private bool $solutionsSeen = false;

    #[ORM\Column]
    private int $completions = 0;

    #[ORM\Column]
    private \DateTimeImmutable $firstCompletedAt;

    #[ORM\Column]
    private \DateTimeImmutable $updatedAt;

    public function __construct(User $user, Puzzle $puzzle)
    {
        $this->user = $user;
        $this->puzzle = $puzzle;
        $this->firstCompletedAt = $this->updatedAt = new \DateTimeImmutable();
    }

    /** Retourne true si c'est un nouveau record. */
    public function record(int $stars, int $blocks, int $cost, array $program, bool $ranked): bool
    {
        ++$this->completions;
        $this->updatedAt = new \DateTimeImmutable();
        $better = $this->completions === 1 || [$blocks, $cost] < [$this->blocks, $this->cost];
        if ($better) {
            [$this->stars, $this->blocks, $this->cost, $this->program] = [$stars, $blocks, $cost, $program];
        }
        if ($ranked && !$this->solutionsSeen && ($this->rankedBlocks === null || [$blocks, $cost] < [$this->rankedBlocks, $this->rankedCost])) {
            [$this->rankedBlocks, $this->rankedCost] = [$blocks, $cost];
        }

        return $better;
    }

    public function seeSolutions(): void { $this->solutionsSeen = true; }
    public function hasSeenSolutions(): bool { return $this->solutionsSeen; }
    public function getUser(): User { return $this->user; }
    public function getPuzzle(): Puzzle { return $this->puzzle; }
    public function getStars(): int { return $this->stars; }
    public function getBlocks(): int { return $this->blocks; }
    public function getCost(): int { return $this->cost; }
    public function getProgram(): array { return $this->program; }
    public function getCompletions(): int { return $this->completions; }
    public function getFirstCompletedAt(): \DateTimeImmutable { return $this->firstCompletedAt; }
}
