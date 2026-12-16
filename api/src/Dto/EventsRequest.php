<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class EventsRequest
{
    /** @param EventItem[] $events */
    public function __construct(
        #[Assert\NotBlank, Assert\Uuid]
        public readonly string $sessionId = '',
        #[Assert\Valid, Assert\Count(min: 1, max: 30)]
        public readonly array $events = [],
    ) {}
}
