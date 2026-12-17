<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\FeatureFlags;
use App\Service\NameRule;
use App\Service\SchoolService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/** Classes : enseignants, élèves et, côté admin, établissements et licences. */
#[Route('/api', format: 'json')]
final class SchoolController extends AbstractController
{
    public function __construct(
        private readonly FeatureFlags $flags,
        private readonly SchoolService $schools,
        private readonly RateLimiterFactoryInterface $socialLimiter,
    ) {}

    #[Route('/classes', methods: ['GET'])]
    public function overview(#[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');

        return $this->json($this->schools->overview($me));
    }

    #[Route('/classes', methods: ['POST'])]
    public function create(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');
        $body = $request->toArray();
        $school = $body['school'] ?? null;
        $class = $this->schools->createClass($me, \is_int($school) ? $school : 0, NameRule::clean($body['name'] ?? null));

        return $this->json($this->schools->report($class, $me), 201);
    }

    #[Route('/classes/{code}', methods: ['GET'])]
    public function report(string $code, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');

        return $this->json($this->schools->report($this->schools->owned($me, $code), $me));
    }

    #[Route('/classes/{code}', methods: ['PATCH'])]
    public function assign(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');
        $class = $this->schools->owned($me, $code);
        $this->schools->assign($class, $request->toArray()['assignments'] ?? null);

        return $this->json($this->schools->report($class, $me));
    }

    #[Route('/classes/{code}/students/{id}', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function removeStudent(string $code, int $id, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');
        $class = $this->schools->owned($me, $code);
        $this->schools->removeStudent($class, $id);

        return $this->json($this->schools->report($class, $me));
    }

    #[Route('/classes/{code}/teachers', methods: ['POST'])]
    public function shareClass(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');
        // Les codes amis sont courts : pas d'essais en série
        if (!$this->socialLimiter->create((string) $me->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
        $class = $this->schools->owned($me, $code);
        $friend = $request->toArray()['code'] ?? null;
        $this->schools->shareClass($me, $class, \is_string($friend) ? $friend : '');

        return $this->json($this->schools->report($class, $me));
    }

    #[Route('/classes/{code}/teachers/{id}', methods: ['DELETE'], requirements: ['id' => '\d+'])]
    public function unshareClass(string $code, int $id, #[CurrentUser] User $me): Response
    {
        $this->flags->require('education');
        $this->schools->unshareClass($me, $this->schools->owned($me, $code), $id);

        return new Response(null, 204);
    }

    #[Route('/classes/{code}/join', methods: ['POST', 'DELETE'])]
    public function join(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('education');
        // Les codes sont courts : pas d'essais en série
        if (!$this->socialLimiter->create((string) $me->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
        if ($request->isMethod('DELETE')) {
            $this->schools->leave($me, $code);
        } else {
            $this->schools->join($me, $code, NameRule::clean($request->toArray()['alias'] ?? null, 30));
        }

        return $this->overview($me);
    }

    /* ---------- Établissements (admins) ---------- */

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/schools', methods: ['GET'])]
    public function schools(): JsonResponse
    {
        return $this->json(['schools' => $this->schools->schools()]);
    }

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/schools', methods: ['POST'])]
    #[Route('/admin/schools/{id}', methods: ['PUT'], requirements: ['id' => '\d+'])]
    public function saveSchool(Request $request, EntityManagerInterface $em, #[CurrentUser] User $admin, ?int $id = null): JsonResponse
    {
        $body = $request->toArray();
        $seats = $body['seats'] ?? null;
        $ends = $body['endsAt'] ?? null;
        $date = \is_string($ends) && $ends !== '' ? \DateTimeImmutable::createFromFormat('!Y-m-d', $ends) : null;
        if (!\is_int($seats) || $seats < 1 || $seats > 5000 || $date === false) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        $school = $this->schools->saveSchool($id, NameRule::clean($body['name'] ?? null, 80), $seats, $date);
        $em->persist(new AdminAction($admin, 'school', (string) $school->getId(), (string) $seats));
        $em->flush();

        return $this->schools();
    }

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/schools/{id}/teachers', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function addTeacher(int $id, Request $request, EntityManagerInterface $em, #[CurrentUser] User $admin): JsonResponse
    {
        $code = $request->toArray()['code'] ?? null;
        $this->schools->addTeacher($id, \is_string($code) ? $code : '');
        $em->persist(new AdminAction($admin, 'teacher', (string) $id));
        $em->flush();

        return $this->schools();
    }
}
