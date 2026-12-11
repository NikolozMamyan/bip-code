<?php

namespace App\Exception;

use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Erreur métier renvoyée au client sous la forme {"error": {"code", "message", "violations"?}}.
 * $message et les messages des violations sont des clés de traduction (translations/messages.*.json),
 * traduites dans la langue de la requête par ApiExceptionSubscriber.
 */
final class ApiException extends HttpException
{
    /**
     * @param array<array{field: string, message: string}> $violations
     * @param array<string, string|int>                     $params     paramètres de traduction (%max%…)
     */
    public function __construct(int $status, public readonly string $errorCode, string $message, public readonly array $violations = [], public readonly array $params = [])
    {
        parent::__construct($status, $message);
    }
}
