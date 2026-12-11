<?php

namespace App\Game;

/** Programme refusé. Le message est une clé de traduction (translations/messages.*.json). */
final class InvalidProgramException extends \InvalidArgumentException
{
    /** @param array<string, string|int> $params */
    public function __construct(string $message, public readonly array $params = [])
    {
        parent::__construct($message);
    }
}
