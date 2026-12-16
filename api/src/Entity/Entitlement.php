<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Droit accordé à un joueur pour une durée. Aucun droit = offre gratuite, avec tout ce qui existe aujourd'hui. */
#[ORM\Entity]
class Entitlement
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** plus, founder */
    #[ORM\Column(length: 20)]
    private string $plan;

    /** qui l'a accordé : admin aujourd'hui, un prestataire de paiement plus tard */
    #[ORM\Column(length: 20)]
    private string $source;

    /** null : sans limite */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $endsAt;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(User $user, string $plan, string $source, ?\DateTimeImmutable $endsAt = null)
    {
        $this->user = $user;
        $this->plan = $plan;
        $this->source = $source;
        $this->endsAt = $endsAt;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getPlan(): string { return $this->plan; }
    public function getEndsAt(): ?\DateTimeImmutable { return $this->endsAt; }
    public function getId(): ?int { return $this->id; }
}
