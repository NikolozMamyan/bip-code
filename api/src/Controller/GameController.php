<?php

namespace App\Controller;

use App\Dto\EventsRequest;
use App\Entity\User;
use App\Service\ActivityService;
use App\Service\EventLog;
use App\Service\FeatureFlags;
use App\Service\GameCatalog;
use App\Service\ReviewService;
use App\Service\XpService;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Configuration publique du jeu (modes ouverts, mondes), progression du joueur et événements. */
#[Route('/api', format: 'json')]
final class GameController extends AbstractController
{
    /** Modes ouverts et mondes, dans l'ordre : un monde s'ajoute dans content/ sans toucher au front. */
    #[Route('/config', methods: ['GET'])]
    public function config(Request $request, FeatureFlags $flags, GameCatalog $catalog, Connection $db): JsonResponse
    {
        $counts = $db->fetchAllKeyValue('SELECT track, COUNT(*) FROM level GROUP BY track');
        $worlds = array_map(
            static fn (array $w) => array_diff_key($w, ['i18n' => 1]) + ['missions' => (int) ($counts[$w['id']] ?? 0)] + GameCatalog::texts($w, $request->getLocale()),
            $catalog->get('worlds')['worlds'],
        );
        $response = $this->json([
            'features' => $flags->all(),
            'worlds' => array_values(array_filter($worlds, static fn (array $w) => $w['missions'] > 0)),
        ]);
        $response->setPublic()->setMaxAge(60)->setVary('Accept-Language');

        return $response;
    }

    #[Route('/me/progression', methods: ['GET'])]
    public function progression(Request $request, #[CurrentUser] User $user, XpService $xp, ActivityService $activity, FeatureFlags $flags, Connection $db): JsonResponse
    {
        $history = $db->fetchAllAssociative("SELECT dedupe_key, amount, created_at FROM xp_event WHERE user_id = ? AND kind = 'expedition' ORDER BY id DESC LIMIT 12", [$user->getId()]);

        return $this->json([
            'xp' => $xp->level($xp->total($user)),
            'streak' => $activity->streak($user),
            'expedition' => $flags->isOn('expeditions') ? $activity->expedition($user, $request->getLocale()) : null,
            'monthly' => $activity->monthly($user, $request->getLocale()),
            'expeditionHistory' => array_map(static fn (array $r) => [
                'week' => substr($r['dedupe_key'], \strlen('expedition:')),
                'amount' => (int) $r['amount'],
                'at' => (new \DateTimeImmutable($r['created_at']))->format(\DATE_ATOM),
            ], $history),
        ]);
    }

    /** Missions à revoir aujourd'hui, avec la raison ; `next` : prochain jour utile s'il n'y a rien à revoir. */
    #[Route('/me/review', methods: ['GET'])]
    public function review(#[CurrentUser] User $user, FeatureFlags $flags, ReviewService $review): JsonResponse
    {
        $flags->require('review');

        return $this->json($review->forUser($user));
    }

    /** Événements vus par le client, par paquets. Jamais bloquant pour le jeu. */
    #[Route('/events', methods: ['POST'])]
    public function events(Request $request, #[MapRequestPayload] EventsRequest $body, #[CurrentUser] ?User $user, EventLog $log, RateLimiterFactoryInterface $eventsLimiter): Response
    {
        if ($eventsLimiter->create($user ? 'u'.$user->getId() : 'ip'.$request->getClientIp())->consume(\count($body->events))->isAccepted()) {
            foreach ($body->events as $e) {
                $log->log($e->name, $user, $e->mode, $e->ref, $e->detail, $e->value, $body->sessionId, $e->id);
            }
        }

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
