<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Objet de la boutique acheté en cristaux, gardé pour toujours. Écrit en SQL par CrystalService. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'item'])]
class ShopPurchase
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** Identifiant dans content/catalog/ship.json */
    #[ORM\Column(length: 40)]
    private string $item;

    /** Cristaux payés ce jour-là : un changement de prix ne touche pas les anciens achats. */
    #[ORM\Column]
    private int $price;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function getId(): ?int { return $this->id; }
}
