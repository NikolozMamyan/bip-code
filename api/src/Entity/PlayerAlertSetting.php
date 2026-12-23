<?php

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/** Réglage unique (ligne 1) : à quelle adresse prévenir quand un joueur s'inscrit ou joue. Sans ligne, aucune alerte. */
#[ORM\Entity]
class PlayerAlertSetting
{
    public const ID = 1;

    #[ORM\Id]
    #[ORM\Column]
    private int $id = self::ID;

    #[ORM\Column(length: 180, nullable: true)]
    private ?string $email = null;

    #[ORM\Column]
    private bool $onRegister = false;

    #[ORM\Column]
    private bool $onPlay = false;

    /** Langue des alertes : celle de l'admin au dernier enregistrement */
    #[ORM\Column(length: 2)]
    private string $locale = 'fr';

    /** Compteur du jour, pour le plafond d'envois */
    #[ORM\Column(type: Types::DATE_IMMUTABLE, nullable: true)]
    private ?\DateTimeImmutable $sentDay = null;

    #[ORM\Column]
    private int $sentCount = 0;

    public function update(?string $email, bool $onRegister, bool $onPlay, string $locale): void
    {
        $this->email = $email;
        $this->onRegister = $onRegister && $email !== null;
        $this->onPlay = $onPlay && $email !== null;
        $this->locale = $locale;
    }

    public function getEmail(): ?string { return $this->email; }
    public function isOnRegister(): bool { return $this->onRegister; }
    public function isOnPlay(): bool { return $this->onPlay; }
    public function getLocale(): string { return $this->locale; }
}
