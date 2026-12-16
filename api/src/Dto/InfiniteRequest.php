<?php

namespace App\Dto;

use App\Game\Generator\PuzzleGenerator;
use App\Service\InfiniteService;
use Symfony\Component\Validator\Constraints as Assert;

final class InfiniteRequest
{
    public function __construct(
        #[Assert\Choice(choices: InfiniteService::MODES)]
        public readonly string $mode = 'classic',
        #[Assert\Choice(choices: PuzzleGenerator::FAMILIES)]
        public readonly ?string $family = null,
        /** 0 : adaptée au joueur */
        #[Assert\Range(min: 0, max: PuzzleGenerator::MAX_DIFFICULTY)]
        public readonly int $difficulty = 0,
    ) {}
}
