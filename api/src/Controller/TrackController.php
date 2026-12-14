<?php

namespace App\Controller;

use App\Dto\TrackRequest;
use App\Entity\User;
use App\Entity\Visit;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Mesure d'audience : un visiteur est enregistré à sa première arrivée (avec sa source),
 * puis rattaché à son compte dès qu'il joue.
 */
final class TrackController extends AbstractController
{
    #[Route('/api/track', methods: ['POST'], format: 'json')]
    public function track(Request $request, #[MapRequestPayload] TrackRequest $body, #[CurrentUser] ?User $user, EntityManagerInterface $em, RateLimiterFactoryInterface $trackingLimiter): Response
    {
        if (!$trackingLimiter->create($request->getClientIp() ?? 'anonymous')->consume()->isAccepted()) {
            return new Response(null, Response::HTTP_NO_CONTENT);
        }
        $visit = $em->getRepository(Visit::class)->findOneBy(['visitorId' => $body->visitorId]);
        if ($visit === null) {
            $visit = new Visit($body->visitorId, mb_strtolower($body->source), $body->medium, $body->campaign, $body->referrer, $body->device, $body->lang);
            $em->persist($visit);
        } else {
            $visit->seen($body->newSession);
        }
        if ($user !== null && $visit->getUser() !== $user) {
            $visit->setUser($user);
        }
        $em->flush();

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
