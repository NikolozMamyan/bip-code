<?php

namespace App\Dto;

final class DeleteAccountRequest
{
    public function __construct(
        /** Obligatoire pour un compte inscrit, ignoré pour un invité. */
        public readonly ?string $password = null,
    ) {}
}
