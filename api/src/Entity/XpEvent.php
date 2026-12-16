<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/**
 * Journal des gains d'XP. La clé unique (joueur, dedupe_key) garantit qu'une récompense n'est donnée qu'une fois ;
 * le total d'un joueur est la somme de ses lignes (voir XpService, qui écrit en SQL).
 */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['user_id', 'dedupe_key'])]
#[ORM\Index(columns: ['created_at'])]
class XpEvent
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    /** adventure, record, infinite, daily, expedition, streak, arena, creation… */
    #[ORM\Column(length: 20)]
    private string $kind;

    #[ORM\Column(length: 100)]
    private string $dedupeKey;

    #[ORM\Column]
    private int $amount;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;
}
