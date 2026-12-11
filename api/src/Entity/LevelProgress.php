<?php

namespace App\Entity;

use App\Repository\LevelProgressRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** Meilleur résultat d'un joueur sur un niveau (une ligne par joueur et par niveau). */
#[ORM\Entity(repositoryClass: LevelProgressRepository::class)]
#[ORM\UniqueConstraint(columns: ['user_id', 'level_id'])]
class LevelProgress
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
    private Level $level;

    #[ORM\Column(type: Types::SMALLINT)]
    private int $stars = 0;

    #[ORM\Column(type: Types::SMALLINT)]
    private int $bestBlockCount = 0;

    #[ORM\Column(type: Types::JSON)]
    private array $bestProgram = [];

    #[ORM\Column]
    private int $completions = 0;

    #[ORM\Column]
    private \DateTimeImmutable $firstCompletedAt;

    #[ORM\Column]
    private \DateTimeImmutable $updatedAt;

    public function __construct(User $user, Level $level)
    {
        $this->user = $user;
        $this->level = $level;
        $this->firstCompletedAt = $this->updatedAt = new \DateTimeImmutable();
    }

    /** Enregistre une réussite ; retourne true si c'est un nouveau record. */
    public function recordCompletion(int $stars, int $blockCount, array $program): bool
    {
        ++$this->completions;
        $this->updatedAt = new \DateTimeImmutable();
        $better = $this->completions === 1
            || $stars > $this->stars
            || ($stars === $this->stars && $blockCount < $this->bestBlockCount);
        if ($better) {
            $this->stars = $stars;
            $this->bestBlockCount = $blockCount;
            $this->bestProgram = $program;
        }

        return $better;
    }

    /** Fusion d'une progression invité : on garde le meilleur des deux. */
    public function absorb(self $other): void
    {
        $this->completions += $other->completions;
        if ($other->stars > $this->stars || ($other->stars === $this->stars && $other->bestBlockCount < $this->bestBlockCount)) {
            $this->stars = $other->stars;
            $this->bestBlockCount = $other->bestBlockCount;
            $this->bestProgram = $other->bestProgram;
        }
        $this->updatedAt = new \DateTimeImmutable();
        if ($other->firstCompletedAt < $this->firstCompletedAt) {
            $this->firstCompletedAt = $other->firstCompletedAt;
        }
    }

    public function getId(): ?int { return $this->id; }
    public function getUser(): User { return $this->user; }
    public function setUser(User $user): void { $this->user = $user; }
    public function getLevel(): Level { return $this->level; }
    public function getStars(): int { return $this->stars; }
    public function getBestBlockCount(): int { return $this->bestBlockCount; }
    public function getBestProgram(): array { return $this->bestProgram; }
    public function getCompletions(): int { return $this->completions; }
    public function getFirstCompletedAt(): \DateTimeImmutable { return $this->firstCompletedAt; }
    public function getUpdatedAt(): \DateTimeImmutable { return $this->updatedAt; }
}
