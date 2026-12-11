<?php

namespace App\Dto;

use Symfony\Component\Validator\Constraints as Assert;

final class CompletionRequest
{
    public function __construct(
        /** Programme du joueur, vérifié par App\Game\ProgramValidator. */
        #[Assert\NotNull]
        public readonly array $program = [],
    ) {}
}
