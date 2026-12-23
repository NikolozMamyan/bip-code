<?php

namespace App\Controller;

use App\Dto\CompletionRequest;
use App\Entity\Level;
use App\Entity\User;
use App\Presenter\ApiPresenter;
use App\Repository\LevelRepository;
use App\Service\PlayerAlerts;
use App\Service\ProgressService;
use Symfony\Bridge\Doctrine\Attribute\MapEntity;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/levels', format: 'json')]
final class LevelController extends AbstractController
{
    public function __construct(private readonly ApiPresenter $presenter) {}

    /**
     * Contenu des niveaux d'un parcours. Le navigateur redemande à chaque chargement (ETag) : le serveur répond 304 si rien n'a changé,
     * et une main guide coupée par un admin, ou un niveau ajouté, se voit dès le rafraîchissement suivant.
     */
    #[Route('', methods: ['GET'])]
    public function list(Request $request, LevelRepository $levels, #[MapQueryParameter] string $track = 'tutorial'): JsonResponse
    {
        $response = $this->json(['track' => $track, 'levels' => array_map($this->presenter->level(...), $levels->findTrack($track))]);
        $response->setPublic()->setEtag(md5((string) $response->getContent()))->setVary('Accept-Language');
        $response->headers->addCacheControlDirective('no-cache');
        // Apache ajoute « -gzip » à l'ETag d'une réponse compressée : le navigateur le renvoie tel quel
        $request->headers->set('If-None-Match', str_replace('-gzip"', '"', (string) $request->headers->get('If-None-Match')));
        $response->isNotModified($request);

        return $response;
    }

    /** Le client envoie son programme gagnant ; le serveur le rejoue et enregistre le résultat. */
    #[Route('/{slug}/completions', methods: ['POST'])]
    public function complete(
        #[MapEntity(mapping: ['slug' => 'slug'])] Level $level,
        #[MapRequestPayload] CompletionRequest $body,
        #[CurrentUser] User $user,
        ProgressService $progress,
        PlayerAlerts $alerts,
    ): JsonResponse {
        $result = $progress->complete($user, $level, $body->program);
        $alerts->played($user, $level);

        return $this->json($result);
    }
}
