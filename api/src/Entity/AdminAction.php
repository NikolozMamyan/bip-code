<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

/** Historique des actions d'administration sensibles. */
#[ORM\Entity]
#[ORM\Index(columns: ['created_at'])]
class AdminAction
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $admin;

    #[ORM\Column(length: 40)]
    private string $action;

    #[ORM\Column(length: 80)]
    private string $target;

    #[ORM\Column(length: 120, nullable: true)]
    private ?string $detail;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    public function __construct(User $admin, string $action, string $target, ?string $detail = null)
    {
        $this->admin = $admin;
        $this->action = $action;
        $this->target = $target;
        $this->detail = $detail;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getAdmin(): ?User { return $this->admin; }
    public function getAction(): string { return $this->action; }
    public function getTarget(): string { return $this->target; }
    public function getDetail(): ?string { return $this->detail; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}
