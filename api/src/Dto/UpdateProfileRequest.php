<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

/** Modification partielle du profil : seuls les champs envoyés sont changés. */
final class UpdateProfileRequest
{
    public function __construct(
        #[Assert\NotBlank(message: 'display_name.required', allowNull: true)]
        #[Assert\Length(min: 3, max: 24, minMessage: 'display_name.too_short', maxMessage: 'display_name.too_long')]
        public readonly ?string $displayName = null,
        #[Assert\Length(max: 20)]
        public readonly ?string $avatar = null,
        /** E-mails d'animation : oui ou non (comptes inscrits seulement). */
        public readonly ?bool $newsOptIn = null,
        /** Alertes de jeu par e-mail (défi, ami, aide) : oui ou non (comptes inscrits seulement). */
        public readonly ?bool $alertsOptIn = null,
    ) {}
}
