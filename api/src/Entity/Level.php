<?php

namespace App\Entity;

use App\Repository\LevelRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Un niveau jouable. Chargé depuis content/*.json par la commande app:content:load.
 *
 * - definition : règles du monde (carte, départ, blocs autorisés, tirages…), utilisées par les simulateurs
 * - content    : textes et aides affichés au joueur (mission, concept, indices, objectifs…)
 */
#[ORM\Entity(repositoryClass: LevelRepository::class)]
#[ORM\UniqueConstraint(columns: ['track', 'position'])]
class Level
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 60, unique: true)]
    private string $slug;

    #[ORM\Column(length: 20)]
    private string $track;

    #[ORM\Column]
    private int $position;

    #[ORM\Column]
    private int $optimalBlocks;

    #[ORM\Column(nullable: true)]
    private ?int $maxBlocks;

    #[ORM\Column(type: Types::JSON)]
    private array $definition;

    #[ORM\Column(type: Types::JSON)]
    private array $content;

    /** Main guide coupée par un admin (réglage gardé par app:content:load) */
    #[ORM\Column(options: ['default' => false])]
    private bool $guideOff = false;

    public function __construct(string $slug)
    {
        $this->slug = $slug;
    }

    public function update(string $track, int $position, int $optimalBlocks, ?int $maxBlocks, array $definition, array $content): void
    {
        $this->track = $track;
        $this->position = $position;
        $this->optimalBlocks = $optimalBlocks;
        $this->maxBlocks = $maxBlocks;
        $this->definition = $definition;
        $this->content = $content;
    }

    public function getId(): ?int { return $this->id; }
    public function getSlug(): string { return $this->slug; }
    public function getTrack(): string { return $this->track; }
    public function getPosition(): int { return $this->position; }
    public function getOptimalBlocks(): int { return $this->optimalBlocks; }
    public function getMaxBlocks(): ?int { return $this->maxBlocks; }
    public function getDefinition(): array { return $this->definition; }
    public function getContent(): array { return $this->content; }
    public function hasGuide(): bool { return isset($this->content['guide']); }
    public function isGuideOff(): bool { return $this->guideOff; }
    public function setGuideOff(bool $off): void { $this->guideOff = $off; }

    /**
     * Contenu affiché au joueur dans une langue : champs communs (num, color, règles des objectifs)
     * + textes de content.i18n.<langue> (anglais si la langue manque).
     */
    public function localizedContent(string $locale): array
    {
        return self::localize($this->guideOff ? array_diff_key($this->content, ['guide' => true]) : $this->content, $locale);
    }

    public static function localize(array $raw, string $locale): array
    {
        $i18n = $raw['i18n'] ?? [];
        $texts = $i18n[$locale] ?? $i18n['en'] ?? [];
        $content = array_diff_key($raw, ['i18n' => true]) + array_diff_key($texts, ['checks' => true, 'guide' => true]);
        $content['checks'] = array_map(
            static fn (array $check, int $i) => ['t' => $texts['checks'][$i] ?? '', 'rule' => $check['rule']],
            $raw['checks'] ?? [],
            array_keys($raw['checks'] ?? []),
        );
        // Main guide : les gestes sont communs, la phrase de chaque étape vient de la langue
        if (isset($raw['guide'])) {
            $content['guide'] = array_map(
                static fn (array $step, int $i) => ['t' => $texts['guide'][$i] ?? ''] + $step,
                $raw['guide'],
                array_keys($raw['guide']),
            );
        }

        return $content;
    }

    /** 3 étoiles = solution optimale, 2 = jusqu'à 2 blocs de plus, sinon 1. */
    public function starsFor(int $blockCount): int
    {
        return self::stars($blockCount, $this->optimalBlocks);
    }

    public static function stars(int $blockCount, int $optimal): int
    {
        return match (true) {
            $blockCount <= $optimal => 3,
            $blockCount <= $optimal + 2 => 2,
            default => 1,
        };
    }
}
