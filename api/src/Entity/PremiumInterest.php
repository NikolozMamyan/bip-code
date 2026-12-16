<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** « Prévenez-moi » : intérêt déclaré pour une offre pas encore en vente. Aucun paiement, aucun engagement. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'offer'])]
class PremiumInterest
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 20)]
    private string $offer;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(User $user, string $offer)
    {
        $this->user = $user;
        $this->offer = $offer;
        $this->createdAt = new \DateTimeImmutable();
    }
    public function getId(): ?int { return $this->id; }
}
