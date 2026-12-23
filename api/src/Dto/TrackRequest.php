<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class TrackRequest
{
    public function __construct(
        #[Assert\NotBlank, Assert\Uuid]
        public readonly string $visitorId = '',
        #[Assert\NotBlank, Assert\Length(max: 40)]
        public readonly string $source = 'direct',
        #[Assert\Length(max: 40)]
        public readonly ?string $medium = null,
        #[Assert\Length(max: 80)]
        public readonly ?string $campaign = null,
        #[Assert\Length(max: 120)]
        public readonly ?string $referrer = null,
        #[Assert\Choice(choices: ['mobile', 'tablet', 'desktop'])]
        public readonly string $device = 'desktop',
        #[Assert\Length(max: 5)]
        public readonly ?string $lang = null,
        public readonly bool $newSession = false,
        /** Un geste (souris, doigt, clavier) a été vu ; absent des anciennes versions du site. */
        public readonly ?bool $human = null,
    ) {}
}
