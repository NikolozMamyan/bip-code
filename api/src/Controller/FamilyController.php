<?php

namespace App\Controller;

use App\Entity\User;
use App\Exception\ApiException;
use App\Service\FamilyService;
use App\Service\FeatureFlags;
use App\Service\NameRule;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Espace parents : code de la famille, enfants suivis, et côté enfant qui le suit. */
#[Route('/api/family', format: 'json')]
final class FamilyController extends AbstractController
{
    public function __construct(private readonly FamilyService $families, private readonly FeatureFlags $flags, private readonly RateLimiterFactoryInterface $socialLimiter) {}

    #[Route('', methods: ['GET'])]
    public function overview(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('parents');

        return $this->json($this->families->overview($me, $request->getLocale()));
    }

    #[Route('/code', methods: ['POST'])]
    public function code(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('parents');
        $this->slow($me);
        $this->families->newCode($me);

        return $this->overview($request, $me);
    }

    /** Côté enfant : `code` du parent et prénom ou surnom à lui montrer. */
    #[Route('/join', methods: ['POST'])]
    public function join(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('parents');
        $this->slow($me);
        $body = $request->toArray();
        $this->families->join($me, \is_string($body['code'] ?? null) ? $body['code'] : '', NameRule::clean($body['alias'] ?? null, 30));

        return $this->overview($request, $me);
    }

    #[Route('/members/{id}', methods: ['DELETE'], requirements: ['id' => '\d{1,9}'])]
    public function remove(int $id, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('parents');
        $this->families->remove($me, $id);

        return $this->overview($request, $me);
    }

    /** Les codes sont courts : pas d'essais en série. */
    private function slow(User $me): void
    {
        if (!$this->socialLimiter->create((string) $me->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
    }
}
