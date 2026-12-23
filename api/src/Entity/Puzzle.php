<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use App\Repository\PuzzleRepository;
use Doctrine\ORM\Mapping as ORM;

/**
 * Une mission hors parcours : générée (Infinite, défi du jour), copiée d'un niveau (duel) ou créée par un joueur.
 * La définition est figée à la création : un défi partagé reste exactement le même, quelles que soient les versions suivantes.
 */
#[ORM\Entity(repositoryClass: PuzzleRepository::class)]
#[ORM\Index(columns: ['source', 'created_at'])]
class Puzzle
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** Identifiant public, non devinable. */
    #[ORM\Column(length: 12, unique: true)]
    private string $code;

    /** infinite, daily, level, creator, course */
    #[ORM\Column(length: 12)]
    private string $source;

    /** mode Infinite : classic, optimize, debug, autonomy, survival, training */
    #[ORM\Column(length: 12, nullable: true)]
    private ?string $mode = null;

    /** famille du générateur : textes dans content/catalog/families.json */
    #[ORM\Column(length: 20, nullable: true)]
    private ?string $family = null;

    #[ORM\Column(type: Types::SMALLINT)]
    private int $difficulty = 1;

    #[ORM\Column(type: Types::BIGINT, nullable: true)]
    private ?int $seed = null;

    #[ORM\Column(type: Types::SMALLINT, nullable: true)]
    private ?int $generatorVersion = null;

    #[ORM\Column(type: Types::SMALLINT)]
    private int $engineVersion;

    #[ORM\Column]
    private int $optimalBlocks;

    #[ORM\Column(nullable: true)]
    private ?int $maxBlocks = null;

    #[ORM\Column(type: Types::JSON)]
    private array $definition;

    /** Solution validée par le serveur ; jamais envoyée aux joueurs. */
    #[ORM\Column(type: Types::JSON)]
    private array $reference;

    /** Textes propres (niveau copié ou création) ; null : textes de la famille. */
    #[ORM\Column(type: Types::JSON, nullable: true)]
    private ?array $content = null;

    /** Joueur pour qui la mission a été générée, ou créateur. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $owner = null;

    /** Créations : private (par lien), pending (proposée à la bibliothèque), public (validée par un admin), hidden (retirée) */
    #[ORM\Column(length: 10, options: ['default' => 'private'])]
    private string $status = 'private';

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(string $code, string $source, array $definition, array $reference, int $optimalBlocks, ?int $maxBlocks, int $engineVersion)
    {
        $this->code = $code;
        $this->source = $source;
        $this->definition = $definition;
        $this->reference = $reference;
        $this->optimalBlocks = $optimalBlocks;
        $this->maxBlocks = $maxBlocks;
        $this->engineVersion = $engineVersion;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function generated(string $family, int $difficulty, int $seed, int $generatorVersion, ?string $mode): void
    {
        $this->family = $family;
        $this->difficulty = $difficulty;
        $this->seed = $seed;
        $this->generatorVersion = $generatorVersion;
        $this->mode = $mode;
    }

    /** Mission de parcours, relue depuis content/ : seule source dont la définition peut changer. */
    public function revise(array $definition, array $reference, int $optimalBlocks, ?int $maxBlocks, array $content, int $engineVersion): void
    {
        $this->definition = $definition;
        $this->reference = $reference;
        $this->optimalBlocks = $optimalBlocks;
        $this->maxBlocks = $maxBlocks;
        $this->content = $content;
        $this->engineVersion = $engineVersion;
    }

    public function getId(): ?int { return $this->id; }
    public function getCode(): string { return $this->code; }
    public function getSource(): string { return $this->source; }
    public function getMode(): ?string { return $this->mode; }
    public function getFamily(): ?string { return $this->family; }
    public function getDifficulty(): int { return $this->difficulty; }
    public function getSeed(): ?int { return $this->seed; }
    public function getGeneratorVersion(): ?int { return $this->generatorVersion; }
    public function getEngineVersion(): int { return $this->engineVersion; }
    public function getOptimalBlocks(): int { return $this->optimalBlocks; }
    public function getMaxBlocks(): ?int { return $this->maxBlocks; }
    public function getDefinition(): array { return $this->definition; }
    public function getReference(): array { return $this->reference; }
    public function getContent(): ?array { return $this->content; }
    public function setContent(?array $content): void { $this->content = $content; }
    public function getOwner(): ?User { return $this->owner; }
    public function setOwner(?User $owner): void { $this->owner = $owner; }
    public function getStatus(): string { return $this->status; }
    public function setStatus(string $status): void { $this->status = $status; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}
