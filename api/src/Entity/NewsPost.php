<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** « Quoi de neuf » : nouvelle écrite par un admin, envoyée aux joueurs qui ont accepté les e-mails, à leur rythme (NewsMail). */
#[ORM\Entity]
class NewsPost
{
    /** Écrans du jeu où le bouton peut mener. */
    public const SCREENS = ['home', 'play', 'map', 'daily', 'infinite', 'arena', 'creator', 'lab', 'profile'];
    /** Illustrations proposées (api/assets/mail). */
    public const HEROES = ['news', 'expedition', 'weekend', 'daily', 'duel', 'gift', 'idea', 'recap', 'heart', 'hello'];

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** {"fr": {"title", "body", "button"}, "en": {…}} */
    #[ORM\Column(type: Types::JSON)]
    private array $texts = [];

    #[ORM\Column(length: 20)]
    private string $hero = 'news';

    #[ORM\Column(length: 20)]
    private string $screen = 'home';

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    /** null : brouillon. */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $publishedAt = null;

    /** Envoi arrêté par un admin : plus personne ne la reçoit. */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $stoppedAt = null;

    public function __construct() { $this->createdAt = new \DateTimeImmutable(); }

    public function getId(): ?int { return $this->id; }
    public function getTexts(): array { return $this->texts; }
    public function getHero(): string { return $this->hero; }
    public function getScreen(): string { return $this->screen; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
    public function getPublishedAt(): ?\DateTimeImmutable { return $this->publishedAt; }
    public function getStoppedAt(): ?\DateTimeImmutable { return $this->stoppedAt; }
    public function publish(): void { $this->publishedAt ??= new \DateTimeImmutable(); }
    public function stop(): void { $this->stoppedAt ??= new \DateTimeImmutable(); }

    public function update(array $texts, string $hero, string $screen): void
    {
        $this->texts = $texts;
        $this->hero = $hero;
        $this->screen = $screen;
    }
}
