<?php

namespace App\Game;

/** « return » : quitte la fonction en cours, d'où qu'il soit écrit dedans. Interne au simulateur. */
final class FunctionReturn extends \Exception
{
    public function __construct(public readonly int $value)
    {
        parent::__construct();
    }
}
