<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Une série Survie : des missions de plus en plus dures, interrompable et reprise où elle en était. */
#[ORM\Entity]
#[ORM\Index(columns: ['user_id', 'active'])]
class SurvivalRun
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
    private Puzzle $current;

    /** Missions réussies dans cette série. */
    #[ORM\Column]
    private int $score = 0;

    #[ORM\Column]
    private bool $active = true;

    #[ORM\Column]
    private \DateTimeImmutable $startedAt;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $endedAt = null;

    public function __construct(User $user, Puzzle $first)
    {
        $this->user = $user;
        $this->current = $first;
        $this->startedAt = new \DateTimeImmutable();
    }

    public function advance(Puzzle $next): void
    {
        ++$this->score;
        $this->current = $next;
    }

    public function end(): void
    {
        $this->active = false;
        $this->endedAt = new \DateTimeImmutable();
    }

    public function getCurrent(): Puzzle { return $this->current; }
    public function getScore(): int { return $this->score; }
    public function isActive(): bool { return $this->active; }
}
