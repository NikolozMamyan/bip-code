<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/**
 * Un visiteur du site (un navigateur), avec la source de sa première arrivée.
 * Il devient « joueur » quand un compte (invité ou inscrit) lui est rattaché.
 */
#[ORM\Entity]
#[ORM\Index(columns: ['first_seen_at'])]
class Visit
{
    /** Délai sans signal (envoyé chaque minute, page visible) au-delà duquel un visiteur n'est plus en ligne. */
    public const ONLINE_SECONDS = 150;

    /**
     * SQL (alias v : visit, u : user) : pourquoi un visiteur n'est pas compté — 'me', 'hidden' ou 'bot' ; NULL s'il est compté.
     * Robot : jamais un geste (souris, doigt, clavier) et aucun compte.
     */
    public const STATE = "CASE WHEN v.mark IS NOT NULL THEN v.mark WHEN u.admin = 1 THEN 'me' WHEN v.human = 0 AND v.user_id IS NULL THEN 'bot' END";

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** Identifiant aléatoire gardé par le navigateur (aucune donnée personnelle). */
    #[ORM\Column(length: 36, unique: true)]
    private string $visitorId;

    #[ORM\Column(length: 40)]
    private string $source;

    #[ORM\Column(length: 40, nullable: true)]
    private ?string $medium;

    #[ORM\Column(length: 80, nullable: true)]
    private ?string $campaign;

    /** Site d'où vient le visiteur (nom de domaine seulement). */
    #[ORM\Column(length: 120, nullable: true)]
    private ?string $referrer;

    #[ORM\Column(length: 10)]
    private string $device;

    #[ORM\Column(length: 5, nullable: true)]
    private ?string $lang;

    /** Nombre de passages sur le site (une session de navigateur = un passage). */
    #[ORM\Column]
    private int $sessions = 1;

    #[ORM\Column]
    private \DateTimeImmutable $firstSeenAt;

    #[ORM\Column]
    private \DateTimeImmutable $lastSeenAt;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $user = null;

    /** Un geste a été vu ; null : visite d'avant cette mesure. */
    #[ORM\Column(nullable: true)]
    private ?bool $human = null;

    /** Tri fait par l'admin : 'me' (affiché, pas compté) ou 'hidden' (retiré). */
    #[ORM\Column(length: 10, nullable: true)]
    private ?string $mark = null;

    public function __construct(string $visitorId, string $source, ?string $medium, ?string $campaign, ?string $referrer, string $device, ?string $lang, ?bool $human = null)
    {
        $this->visitorId = $visitorId;
        $this->source = $source;
        $this->medium = $medium;
        $this->campaign = $campaign;
        $this->referrer = $referrer;
        $this->device = $device;
        $this->lang = $lang;
        $this->human = $human;
        $this->firstSeenAt = $this->lastSeenAt = new \DateTimeImmutable();
    }

    public function seen(bool $newSession, ?bool $human = null): void
    {
        $this->lastSeenAt = new \DateTimeImmutable();
        if ($newSession) {
            ++$this->sessions;
        }
        if ($human) {
            $this->human = true;
        }
    }

    public function getUser(): ?User { return $this->user; }
    public function setUser(User $user): void { $this->user = $user; }
    public function getMark(): ?string { return $this->mark; }
    public function markAsMe(): void { $this->mark = 'me'; }
}
