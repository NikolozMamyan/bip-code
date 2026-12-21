<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class VerifyEmailRequest
{
    public function __construct(
        #[Assert\NotBlank]
        #[Assert\Length(max: 100)]
        public readonly string $token = '',
    ) {}
}
