<?php

namespace App\Entity;

use App\Repository\UserRepository;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Types\UuidType;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Un joueur. Un invité n'a ni e-mail ni mot de passe : il est identifié uniquement
 * par ses jetons, et peut devenir un compte complet sans perdre sa progression.
 */
#[ORM\Entity(repositoryClass: UserRepository::class)]
#[ORM\Table(name: '`user`')]
class User implements UserInterface, PasswordAuthenticatedUserInterface
{
    /** Au plus tant d'e-mails d'animation par semaine, annoncé sous la case à cocher. */
    public const NEWS_PER_WEEK = 4;

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(type: UuidType::NAME, unique: true)]
    private Uuid $uuid;

    #[ORM\Column(length: 180, unique: true, nullable: true)]
    private ?string $email = null;

    #[ORM\Column(nullable: true)]
    private ?string $password = null;

    #[ORM\Column(length: 40)]
    private string $displayName;

    #[ORM\Column]
    private bool $guest = true;

    /** Bip-Bot : adversaire robot de l'arène, présenté comme tel ; ne se connecte jamais */
    #[ORM\Column(options: ['default' => false])]
    private bool $bot = false;

    #[ORM\Column]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $registeredAt = null;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $lastSeenAt = null;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $tutorialCompletedAt = null;

    /** Couleur de Bip choisie par le joueur (voir BadgeService::AVATARS). */
    #[ORM\Column(length: 20, options: ['default' => 'lime'])]
    private string $avatar = 'lime';

    /** Code d'invitation personnel (attribué au premier besoin). */
    #[ORM\Column(length: 12, unique: true, nullable: true)]
    private ?string $inviteCode = null;

    /** Joueur qui a invité celui-ci. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: 'SET NULL')]
    private ?User $invitedBy = null;

    /** Adresse confirmée par le lien reçu par e-mail (ou par une réinitialisation du mot de passe). */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $emailVerifiedAt = null;

    /** Accord pour les e-mails d'animation (case cochée à l'inscription ou dans le menu du compte). */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $newsOptInAt = null;

    /** Maximum annoncé au joueur quand il a coché la case : 2 par semaine avant le 2026-12-22, NEWS_PER_WEEK depuis. */
    #[ORM\Column(type: Types::SMALLINT, options: ['default' => 2])]
    private int $newsPerWeek = 2;

    /** Accord pour les alertes de jeu par e-mail (défi, tour de jeu, ami, aide), en plus des e-mails d'animation : NewsMail::ALERTS. */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $alertsOptInAt = null;

    /** Qui peut le défier en duel coup par coup : everyone, friends ou nobody. */
    #[ORM\Column(length: 10, options: ['default' => 'everyone'])]
    private string $challengeFrom = 'everyone';

    /** Langue du jeu à la dernière visite : celle des e-mails envoyés hors d'une requête. */
    #[ORM\Column(length: 2, nullable: true)]
    private ?string $locale = null;

    /** Compte de test : tous les niveaux ouverts, absent du classement (voir app:user:admin). */
    #[ORM\Column(options: ['default' => false])]
    private bool $admin = false;

    public function __construct(string $displayName)
    {
        $this->uuid = Uuid::v7();
        $this->displayName = $displayName;
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }
    public function getUuid(): Uuid { return $this->uuid; }

    public function getEmail(): ?string { return $this->email; }
    public function getDisplayName(): string { return $this->displayName; }
    public function setDisplayName(string $displayName): void { $this->displayName = $displayName; }
    public function getAvatar(): string { return $this->avatar; }
    public function setAvatar(string $avatar): void { $this->avatar = $avatar; }
    public function getInviteCode(): ?string { return $this->inviteCode; }
    public function setInviteCode(string $code): void { $this->inviteCode = $code; }
    public function getInvitedBy(): ?User { return $this->invitedBy; }
    public function setInvitedBy(?User $user): void { $this->invitedBy = $user; }
    public function isGuest(): bool { return $this->guest; }
    public function isAdmin(): bool { return $this->admin; }
    public function isBot(): bool { return $this->bot; }
    public function markBot(): void { $this->bot = true; }
    public function setAdmin(bool $admin): void { $this->admin = $admin; }
    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
    public function getRegisteredAt(): ?\DateTimeImmutable { return $this->registeredAt; }

    public function getLastSeenAt(): ?\DateTimeImmutable { return $this->lastSeenAt; }
    public function touch(): void { $this->lastSeenAt = new \DateTimeImmutable(); }

    public function getTutorialCompletedAt(): ?\DateTimeImmutable { return $this->tutorialCompletedAt; }
    public function markTutorialCompleted(): void { $this->tutorialCompletedAt ??= new \DateTimeImmutable(); }

    /** Transforme un invité (ou crée) un compte complet. Le mot de passe doit déjà être haché. */
    public function register(string $email, string $hashedPassword, string $displayName): void
    {
        $this->email = mb_strtolower($email);
        $this->password = $hashedPassword;
        $this->displayName = $displayName;
        $this->guest = false;
        $this->registeredAt = new \DateTimeImmutable();
    }

    public function isEmailVerified(): bool { return $this->emailVerifiedAt !== null; }
    public function markEmailVerified(): void { $this->emailVerifiedAt ??= new \DateTimeImmutable(); }
    public function getNewsOptInAt(): ?\DateTimeImmutable { return $this->newsOptInAt; }
    public function getNewsPerWeek(): int { return $this->newsPerWeek; }
    /** À inviter dans le jeu : jamais dit oui. Celui qui a accepté puis s'est désinscrit n'est pas relancé (news_per_week garde la trace de son accord). */
    public function canAskNews(): bool { return !$this->guest && $this->newsOptInAt === null && $this->newsPerWeek !== self::NEWS_PER_WEEK; }
    public function setNewsOptIn(bool $on): void
    {
        if ($on && $this->newsOptInAt === null) {
            $this->newsPerWeek = self::NEWS_PER_WEEK;
        }
        $this->newsOptInAt = $on ? ($this->newsOptInAt ?? new \DateTimeImmutable()) : null;
    }
    public function getAlertsOptInAt(): ?\DateTimeImmutable { return $this->alertsOptInAt; }
    public function setAlertsOptIn(bool $on): void { $this->alertsOptInAt = $on ? ($this->alertsOptInAt ?? new \DateTimeImmutable()) : null; }
    public function getChallengeFrom(): string { return $this->challengeFrom; }
    public function setChallengeFrom(string $who): void { $this->challengeFrom = $who; }
    public function getLocale(): ?string { return $this->locale; }
    public function setLocale(string $locale): void { $this->locale = $locale; }
    /** Le mot de passe doit déjà être haché. */
    public function changePassword(string $hashedPassword): void { $this->password = $hashedPassword; }

    public function getUserIdentifier(): string { return $this->uuid->toRfc4122(); }

    public function getRoles(): array
    {
        $roles = $this->guest ? ['ROLE_USER', 'ROLE_GUEST'] : ['ROLE_USER', 'ROLE_PLAYER'];

        return $this->admin ? [...$roles, 'ROLE_ADMIN'] : $roles;
    }

    public function getPassword(): ?string { return $this->password; }

    public function eraseCredentials(): void {}
}
