<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** Concours de création : un thème, des éléments imposés, deux dates et un gagnant choisi par un admin. */
#[ORM\Entity]
class Contest
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** fr et en : name, story */
    #[ORM\Column]
    private array $texts = [];

    /** éléments imposés sur le plateau : crystal, trap, door */
    #[ORM\Column]
    private array $needs = [];

    #[ORM\Column(type: Types::DATE_IMMUTABLE)]
    private \DateTimeImmutable $startsOn;

    /** dernier jour pour participer */
    #[ORM\Column(type: Types::DATE_IMMUTABLE)]
    private \DateTimeImmutable $endsOn;

    /** XP du gagnant */
    #[ORM\Column]
    private int $reward;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?Puzzle $winner = null;

    public function update(array $texts, array $needs, \DateTimeImmutable $startsOn, \DateTimeImmutable $endsOn, int $reward): void
    {
        [$this->texts, $this->needs, $this->startsOn, $this->endsOn, $this->reward] = [$texts, $needs, $startsOn, $endsOn, $reward];
    }

    public function getId(): ?int { return $this->id; }
    public function getTexts(): array { return $this->texts; }
    public function getNeeds(): array { return $this->needs; }
    public function getStartsOn(): \DateTimeImmutable { return $this->startsOn; }
    public function getEndsOn(): \DateTimeImmutable { return $this->endsOn; }
    public function getReward(): int { return $this->reward; }
    public function getWinner(): ?Puzzle { return $this->winner; }
    public function setWinner(Puzzle $winner): void { $this->winner = $winner; }
}
