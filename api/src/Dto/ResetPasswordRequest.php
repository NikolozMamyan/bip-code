<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class ResetPasswordRequest
{
    public function __construct(
        #[Assert\NotBlank]
        #[Assert\Length(max: 100)]
        public readonly string $token = '',
        #[Assert\NotBlank(message: 'password.required')]
        #[Assert\Length(min: 8, max: 4096, minMessage: 'password.too_short')]
        public readonly string $password = '',
    ) {}
}
