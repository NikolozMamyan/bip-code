<?php

namespace App\Entity;

use App\Repository\AuthSessionRepository;
use Doctrine\ORM\Mapping as ORM;

/**
 * Une connexion sur un appareil (navigateur, téléphone…).
 * Seuls les hachages SHA-256 des jetons sont stockés.
 */
#[ORM\Entity(repositoryClass: AuthSessionRepository::class)]
class AuthSession
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private User $user;

    #[ORM\Column(length: 64, unique: true)]
    private string $accessTokenHash;

    #[ORM\Column]
    private \DateTimeImmutable $accessExpiresAt;

    #[ORM\Column(length: 64, unique: true)]
    private string $refreshTokenHash;

    /**
     * Jeton remplacé, encore accepté tant que les nouveaux n'ont jamais servi : si la page se ferme avant de recevoir
     * la réponse, le joueur (souvent un invité, sans autre moyen de revenir) ne perd pas sa session.
     */
    #[ORM\Column(length: 64, unique: true, nullable: true)]
    private ?string $previousRefreshHash = null;

    #[ORM\Column]
    private \DateTimeImmutable $refreshExpiresAt;

    #[ORM\Column(length: 80, nullable: true)]
    private ?string $deviceName;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column]
    private \DateTimeImmutable $lastUsedAt;

    public function __construct(User $user, ?string $deviceName)
    {
        $this->user = $user;
        $this->deviceName = $deviceName;
        $this->createdAt = $this->lastUsedAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getUser(): User { return $this->user; }
    public function setUser(User $user): void { $this->user = $user; }
    public function getDeviceName(): ?string { return $this->deviceName; }
    public function getAccessExpiresAt(): \DateTimeImmutable { return $this->accessExpiresAt; }
    public function getRefreshExpiresAt(): \DateTimeImmutable { return $this->refreshExpiresAt; }
    public function getLastUsedAt(): \DateTimeImmutable { return $this->lastUsedAt; }

    public function rotate(string $accessHash, \DateTimeImmutable $accessExpiresAt, string $refreshHash, \DateTimeImmutable $refreshExpiresAt, ?string $replacedHash = null): void
    {
        $this->previousRefreshHash = $replacedHash;
        $this->accessTokenHash = $accessHash;
        $this->accessExpiresAt = $accessExpiresAt;
        $this->refreshTokenHash = $refreshHash;
        $this->refreshExpiresAt = $refreshExpiresAt;
        $this->lastUsedAt = new \DateTimeImmutable();
    }
}
