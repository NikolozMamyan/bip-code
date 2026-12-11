<?php

namespace App\Game;

/** @internal fin de simulation (succès ou échec) */
final class SimulationEnd extends \RuntimeException
{
    public function __construct(public readonly bool $success, string $message)
    {
        parent::__construct($message);
    }
}
