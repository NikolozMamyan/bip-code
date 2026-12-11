<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class GuestRequest
{
    public function __construct(
        #[Assert\Length(max: 80)]
        public readonly ?string $deviceName = null,
        #[Assert\Length(max: 12)]
        public readonly ?string $inviteCode = null,
    ) {}
}
