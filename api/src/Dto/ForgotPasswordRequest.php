<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class ForgotPasswordRequest
{
    public function __construct(
        #[Assert\NotBlank(message: 'email.required')]
        #[Assert\Email(message: 'email.invalid')]
        #[Assert\Length(max: 180)]
        public readonly string $email = '',
    ) {}
}
