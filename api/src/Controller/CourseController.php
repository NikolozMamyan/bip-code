<?php

namespace App\Controller;

use App\Entity\User;
use App\Service\CourseService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Parcours de l'offre Famille : « Vrai Python » et les saisons. Les missions se jouent par /api/puzzles/{code}. */
#[Route('/api/courses', format: 'json')]
final class CourseController extends AbstractController
{
    #[Route('', methods: ['GET'])]
    public function list(Request $request, #[CurrentUser] User $user, CourseService $courses): JsonResponse
    {
        return $this->json(['courses' => $courses->overview($user, $request->getLocale())]);
    }
}
