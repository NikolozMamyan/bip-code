<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** Le défi d'un jour pour un palier : le même puzzle pour tout le monde. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['day', 'tier'])]
class DailyChallenge
{
    public const TIERS = ['beginner', 'intermediate', 'advanced'];

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(type: Types::DATE_IMMUTABLE)]
    private \DateTimeImmutable $day;

    #[ORM\Column(length: 12)]
    private string $tier;

    #[ORM\OneToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Puzzle $puzzle;

    public function __construct(\DateTimeImmutable $day, string $tier, Puzzle $puzzle)
    {
        $this->day = $day;
        $this->tier = $tier;
        $this->puzzle = $puzzle;
    }

    public function getDay(): \DateTimeImmutable { return $this->day; }
    public function getTier(): string { return $this->tier; }
    public function getPuzzle(): Puzzle { return $this->puzzle; }
}
