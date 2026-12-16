<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Événement du mois, réglé par un admin : un nombre de missions à réussir ensemble ou chacun de son côté. */
#[ORM\Entity]
class MonthlyEvent
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** Ex. 2026-12 */
    #[ORM\Column(length: 7, unique: true)]
    private string $month;

    #[ORM\Column]
    private int $goal;

    #[ORM\Column]
    private int $reward;

    /** {"fr": {"name", "story"}, "en": {…}} */
    #[ORM\Column]
    private array $texts;

    public function __construct(string $month) { $this->month = $month; }

    public function getMonth(): string { return $this->month; }
    public function getGoal(): int { return $this->goal; }
    public function getReward(): int { return $this->reward; }
    public function getTexts(): array { return $this->texts; }
    public function update(int $goal, int $reward, array $texts): void
    {
        $this->goal = $goal;
        $this->reward = $reward;
        $this->texts = $texts;
    }
    public function getId(): ?int { return $this->id; }
}
