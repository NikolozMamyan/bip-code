<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Enfant suivi par un parent, sous le prénom ou surnom choisi. Il peut quitter la famille quand il veut. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['family_id', 'user_id'])]
class FamilyMember
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Family $family;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 30)]
    private string $alias;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(Family $family, User $user, string $alias)
    {
        $this->family = $family;
        $this->user = $user;
        $this->alias = $alias;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getFamily(): Family { return $this->family; }
    public function getUser(): User { return $this->user; }
    public function getAlias(): string { return $this->alias; }
}
