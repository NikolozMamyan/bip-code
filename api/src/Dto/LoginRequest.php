<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class LoginRequest
{
    public function __construct(
        #[Assert\NotBlank(message: 'email.required')]
        public readonly string $email = '',
        #[Assert\NotBlank(message: 'password.required')]
        public readonly string $password = '',
        #[Assert\Length(max: 80)]
        public readonly ?string $deviceName = null,
    ) {}
}
