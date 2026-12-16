<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Badge acquis : reste acquis même si sa règle change ou si des niveaux sont ajoutés (écrit en SQL par BadgeService). */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'badge'])]
class UserBadge
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 40)]
    private string $badge;

    #[ORM\Column]
    private \DateTimeImmutable $earnedAt;
}
