<?php

namespace App\Game;

final class SimulationResult
{
    /**
     * @param string $reason raison de l'échec : même clé que le client (sim.fail.<clé> dans i18n/locales)
     * @param int    $cost   unités de temps écoulées (une par action de Bip), additionnées sur tous les tirages
     * @param array<int, array{0: int, 1: int, 2: int}> $path [x, y, direction] à chaque instant
     */
    public function __construct(
        public readonly bool $success,
        public readonly string $reason = '',
        public readonly int $cost = 0,
        public readonly array $path = [],
    ) {}
}
