<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Demande d'aide à un joueur de niveau supérieur qui a réussi la mission où l'on bloque.
 * Celui qui demande reçoit tout de suite le premier bloc du programme de l'autre ; l'autre en est averti.
 */
#[ORM\Entity]
#[ORM\UniqueConstraint(columns: ['asker_id', 'helper_id', 'level_id'])]
class HelpRequest
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(type: Types::JSON)]
    private array $block;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    /** Alerte « aide reçue » fermée par celui qui a demandé */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $askerSeenAt = null;

    /** Alerte « on t'a demandé de l'aide » fermée par celui qui aide */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $helperSeenAt = null;

    public function __construct(
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        private User $asker,
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        private User $helper,
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        private Level $level,
        array $block,
    ) {
        $this->block = $block;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getAsker(): User { return $this->asker; }
    public function getHelper(): User { return $this->helper; }
    public function getLevel(): Level { return $this->level; }
    public function getBlock(): array { return $this->block; }

    /** L'un ou l'autre ferme son alerte. */
    public function seenBy(User $user): void
    {
        if ($user->getId() === $this->asker->getId()) {
            $this->askerSeenAt ??= new \DateTimeImmutable();
        }
        if ($user->getId() === $this->helper->getId()) {
            $this->helperSeenAt ??= new \DateTimeImmutable();
        }
    }
}
