<?php

namespace App\Entity;

use App\Repository\MailTokenRepository;
use Doctrine\ORM\Mapping as ORM;

/**
 * Lien envoyé par e-mail (confirmer l'adresse, choisir un nouveau mot de passe).
 * Seul le hachage SHA-256 du jeton est stocké ; un jeton ne sert qu'une fois.
 */
#[ORM\Entity(repositoryClass: MailTokenRepository::class)]
#[ORM\Index(columns: ['user_id', 'kind'])]
class MailToken
{
    public const VERIFY = 'verify';
    public const RESET = 'reset';

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $usedAt = null;

    public function __construct(
        #[ORM\ManyToOne]
        #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
        private User $user,
        #[ORM\Column(length: 10)]
        private string $kind,
        #[ORM\Column(length: 64, unique: true)]
        private string $tokenHash,
        #[ORM\Column]
        private \DateTimeImmutable $expiresAt,
    ) {
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getUser(): User { return $this->user; }
    public function getKind(): string { return $this->kind; }
    public function isUsable(): bool { return $this->usedAt === null && $this->expiresAt > new \DateTimeImmutable(); }
    public function markUsed(): void { $this->usedAt = new \DateTimeImmutable(); }
}
