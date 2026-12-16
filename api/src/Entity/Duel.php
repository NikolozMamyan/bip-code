<?php

namespace App\Entity;

use App\Repository\PuzzleRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** Défi asynchrone partagé par un lien : une mission (duel) ou plusieurs (tournoi privé), les mêmes pour tous. */
#[ORM\Entity]
class Duel
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 12, unique: true)]
    private string $code;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $owner;

    /** @var int[] identifiants des puzzles, dans l'ordre de jeu */
    #[ORM\Column(type: Types::JSON)]
    private array $puzzles;

    /** Version de la règle de classement : missions réussies, puis blocs, puis actions de Bip. */
    #[ORM\Column(type: Types::SMALLINT)]
    private int $scoringVersion = 1;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    /** @param Puzzle[] $puzzles */
    public function __construct(User $owner, array $puzzles)
    {
        $this->code = PuzzleRepository::newCode();
        $this->owner = $owner;
        $this->puzzles = array_map(static fn (Puzzle $p) => $p->getId(), $puzzles);
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getCode(): string { return $this->code; }
    public function getOwner(): ?User { return $this->owner; }
    public function getPuzzles(): array { return $this->puzzles; }
    public function getScoringVersion(): int { return $this->scoringVersion; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}
