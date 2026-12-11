<?php

namespace App\EventSubscriber;

use App\Exception\ApiException;
use App\Game\InvalidProgramException;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Validator\Exception\ValidationFailedException;
use Symfony\Contracts\Translation\TranslatorInterface;

/** Toutes les erreurs de /api au même format JSON, simple à gérer côté web et Flutter. */
final class ApiExceptionSubscriber implements EventSubscriberInterface
{
    public function __construct(
        #[Autowire('%kernel.debug%')] private readonly bool $debug,
        private readonly TranslatorInterface $translator,
    ) {}

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::EXCEPTION => ['onException', -10]];
    }

    public function onException(ExceptionEvent $event): void
    {
        if (!str_starts_with($event->getRequest()->getPathInfo(), '/api')) {
            return;
        }
        $e = $event->getThrowable();
        $headers = [];
        $violations = [];

        if ($e instanceof ApiException) {
            $status = $e->getStatusCode();
            $code = $e->errorCode;
            $message = $this->translator->trans($e->getMessage(), $e->params);
            foreach ($e->violations as $v) {
                $violations[] = ['field' => $v['field'], 'message' => $this->translator->trans($v['message'])];
            }
        } elseif ($e instanceof InvalidProgramException) {
            [$status, $code, $message] = [422, 'invalid_program', $this->translator->trans($e->getMessage(), $e->params)];
        } elseif ($e instanceof HttpExceptionInterface && $e->getPrevious() instanceof ValidationFailedException) {
            [$status, $code, $message] = [422, 'validation_failed', $this->translator->trans('error.validation_failed')];
            foreach ($e->getPrevious()->getViolations() as $v) {
                $violations[] = ['field' => $v->getPropertyPath(), 'message' => $v->getMessage()];
            }
        } elseif ($e instanceof HttpExceptionInterface) {
            $status = $e->getStatusCode();
            $headers = $e->getHeaders();
            $code = match ($status) {
                400 => 'bad_request', 401 => 'unauthorized', 403 => 'forbidden', 404 => 'not_found',
                405 => 'method_not_allowed', 415 => 'unsupported_media_type', 429 => 'too_many_requests',
                default => 'http_error',
            };
            $message = match ($status) {
                401 => $this->translator->trans('error.unauthorized'),
                404 => $this->translator->trans('error.not_found'),
                default => $e->getMessage(),
            };
        } else {
            [$status, $code, $message] = [500, 'server_error', $this->debug ? $e->getMessage() : $this->translator->trans('error.server_error')];
        }

        $error = ['code' => $code, 'message' => $message];
        if ($violations) {
            $error['violations'] = $violations;
        }
        $event->setResponse(new JsonResponse(['error' => $error], $status, $headers));
    }
}
