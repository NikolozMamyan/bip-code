<?php

namespace App\Game\Generator;

final class GeneratedPuzzle
{
    /** @param array $reference solution validée dans tous les tirages */
    public function __construct(
        public readonly string $family,
        public readonly int $difficulty,
        public readonly int $seed,
        public readonly array $definition,
        public readonly array $reference,
        public readonly int $optimalBlocks,
        public readonly ?int $maxBlocks,
    ) {}
}
