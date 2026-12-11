<?php

namespace App\Controller;

use App\Dto\CompletionRequest;
use App\Entity\Level;
use App\Entity\User;
use App\Presenter\ApiPresenter;
use App\Repository\LevelRepository;
use App\Service\ProgressService;
use Symfony\Bridge\Doctrine\Attribute\MapEntity;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/levels', format: 'json')]
final class LevelController extends AbstractController
{
    public function __construct(private readonly ApiPresenter $presenter) {}

    /** Contenu des niveaux d'un parcours (public, peut être mis en cache par les clients). */
    #[Route('', methods: ['GET'])]
    public function list(LevelRepository $levels, #[MapQueryParameter] string $track = 'tutorial'): JsonResponse
    {
        $response = $this->json(['track' => $track, 'levels' => array_map($this->presenter->level(...), $levels->findTrack($track))]);
        $response->setPublic()->setMaxAge(300)->setVary("Accept-Language");

        return $response;
    }

    /** Le client envoie son programme gagnant ; le serveur le rejoue et enregistre le résultat. */
    #[Route('/{slug}/completions', methods: ['POST'])]
    public function complete(
        #[MapEntity(mapping: ['slug' => 'slug'])] Level $level,
        #[MapRequestPayload] CompletionRequest $body,
        #[CurrentUser] User $user,
        ProgressService $progress,
    ): JsonResponse {
        return $this->json($progress->complete($user, $level, $body->program));
    }
}
