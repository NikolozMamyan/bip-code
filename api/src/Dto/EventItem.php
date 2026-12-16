<?php

namespace App\Dto;

use App\Service\EventLog;
use Symfony\Component\Validator\Constraints as Assert;

final class EventItem
{
    public function __construct(
        #[Assert\NotBlank, Assert\Uuid]
        public readonly string $id = '',
        #[Assert\NotBlank, Assert\Choice(choices: EventLog::CLIENT)]
        public readonly string $name = '',
        #[Assert\Choice(choices: ['adventure', 'infinite', 'daily', 'arena', 'creator', 'lab', 'home', 'hub'])]
        public readonly ?string $mode = null,
        #[Assert\Regex('/^[\w-]{1,60}$/')]
        public readonly ?string $ref = null,
        #[Assert\Regex('/^[\w-]{1,40}$/')]
        public readonly ?string $detail = null,
        #[Assert\Range(min: 0, max: 1000000)]
        public readonly ?int $value = null,
    ) {}
}
