<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class RegisterRequest
{
    public function __construct(
        #[Assert\NotBlank(message: 'email.required')]
        #[Assert\Email(message: 'email.invalid')]
        #[Assert\Length(max: 180)]
        public readonly string $email = '',
        #[Assert\NotBlank(message: 'password.required')]
        #[Assert\Length(min: 8, max: 4096, minMessage: 'password.too_short')]
        public readonly string $password = '',
        #[Assert\NotBlank(message: 'display_name.required')]
        #[Assert\Length(min: 3, max: 24, minMessage: 'display_name.too_short', maxMessage: 'display_name.too_long')]
        public readonly string $displayName = '',
        #[Assert\Length(max: 80)]
        public readonly ?string $deviceName = null,
        #[Assert\Length(max: 12)]
        public readonly ?string $inviteCode = null,
        /** Case « Recevoir les nouvelles de Bip par e-mail », décochée par défaut. */
        public readonly bool $newsOptIn = false,
    ) {}
}
