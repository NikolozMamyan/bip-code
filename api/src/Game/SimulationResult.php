<?php

namespace App\Game;

final class SimulationResult
{
    public function __construct(
        public readonly bool $success,
        public readonly string $message = '',
    ) {}
}
