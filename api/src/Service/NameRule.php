<?php

namespace App\Service;

use App\Exception\ApiException;

/** Noms saisis par les joueurs (projets, classes…) : lettres, chiffres et ponctuation simple, ni adresse de site ni e-mail. */
final class NameRule
{
    public static function clean(mixed $raw, int $max = 40): string
    {
        $name = \is_string($raw) ? trim(preg_replace('/\s+/u', ' ', $raw) ?? '') : '';
        if (!preg_match("/^[\p{L}\p{N} '’!?,\-]{2,$max}$/u", $name)) {
            throw new ApiException(422, 'name_invalid', 'error.name_invalid');
        }

        return $name;
    }
}
