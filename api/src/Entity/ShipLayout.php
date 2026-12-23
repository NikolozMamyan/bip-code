<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Apparence du vaisseau : emplacement (skin, trail) => objet. Les objets possédés se calculent, rien à stocker. */
#[ORM\Entity]
class ShipLayout
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\OneToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** @var array<string, string> */
    #[ORM\Column]
    private array $items = [];

    public function __construct(User $user) { $this->user = $user; }

    public function getItems(): array { return $this->items; }
    public function setItems(array $items): void { $this->items = $items; }
    public function getId(): ?int { return $this->id; }
}
