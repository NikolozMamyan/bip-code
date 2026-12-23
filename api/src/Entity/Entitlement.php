<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Droit accordé à un joueur pour une durée. Aucun droit = offre gratuite, avec tout ce qui existe aujourd'hui. */
#[ORM\Entity]
class Entitlement
{
    /** Un prélèvement en retard ne coupe pas l'accès tout de suite (jours). */
    private const GRACE = 7;

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** family, founder */
    #[ORM\Column(length: 20)]
    private string $plan;

    /** qui l'a accordé : admin ou stripe */
    #[ORM\Column(length: 20)]
    private string $source;

    /** null : sans limite */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $endsAt;

    /** Offre achetée (content/catalog/offers.json). */
    #[ORM\Column(length: 20, nullable: true)]
    private ?string $offer = null;

    /** Abonnement (sub_…) ou paiement (pi_…) chez Stripe : un achat ne compte qu'une fois. */
    #[ORM\Column(length: 100, unique: true, nullable: true)]
    private ?string $reference = null;

    /** Client Stripe (cus_…), pour gérer son abonnement. */
    #[ORM\Column(length: 100, nullable: true)]
    private ?string $customer = null;

    /** Ne se renouvellera pas : reste ouvert jusqu'à endsAt. */
    #[ORM\Column(options: ['default' => false])]
    private bool $cancelled = false;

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

    public function pay(string $offer, string $reference, ?string $customer): void
    {
        $this->offer = $offer;
        $this->reference = $reference;
        $this->customer = $customer;
    }

    public function renew(\DateTimeImmutable $endsAt, bool $cancelled): void
    {
        $this->endsAt = $endsAt;
        $this->cancelled = $cancelled;
    }

    public function stop(\DateTimeImmutable $at): void
    {
        $this->endsAt = $at;
        $this->cancelled = true;
    }

    public function isSubscription(): bool { return str_starts_with((string) $this->reference, 'sub_'); }

    public function isActive(): bool
    {
        $grace = $this->isSubscription() && !$this->cancelled ? self::GRACE : 0;

        return $this->endsAt === null || $this->endsAt->modify("+$grace days") > new \DateTimeImmutable();
    }

    /** Stripe peut encore prélever : pas arrêté, ou résilié mais pas arrivé à sa fin. */
    public function isRunning(): bool { return !$this->cancelled || $this->isActive(); }

    public function getUser(): User { return $this->user; }
    public function getPlan(): string { return $this->plan; }
    public function getOffer(): ?string { return $this->offer; }
    public function getReference(): ?string { return $this->reference; }
    public function getCustomer(): ?string { return $this->customer; }
    public function isCancelled(): bool { return $this->cancelled; }
    public function getEndsAt(): ?\DateTimeImmutable { return $this->endsAt; }
    public function getId(): ?int { return $this->id; }
}
