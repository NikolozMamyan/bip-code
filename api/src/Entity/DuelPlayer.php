<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Joueur qui a relevé un duel. */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['duel_id', 'user_id'])]
class DuelPlayer
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Duel $duel;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column]
    private \DateTimeImmutable $joinedAt;

    public function __construct(Duel $duel, User $user)
    {
        $this->duel = $duel;
        $this->user = $user;
        $this->joinedAt = new \DateTimeImmutable();
    }

    public function getDuel(): Duel { return $this->duel; }
    public function getUser(): User { return $this->user; }
    public function getJoinedAt(): \DateTimeImmutable { return $this->joinedAt; }
}
