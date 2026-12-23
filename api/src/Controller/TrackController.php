<?php

namespace App\Controller;

use App\Dto\TrackRequest;
use App\Entity\User;
use App\Entity\Visit;
use Doctrine\DBAL\Connection;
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
    /** Robots qui se présentent comme tels (« Cubot » est une marque de téléphones). */
    private const BOTS = '/(?<!cu)bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|phantomjs|puppeteer|playwright|selenium|python|curl|wget|facebookexternalhit|bingpreview|http-?client/i';

    #[Route('/api/track', methods: ['POST'], format: 'json')]
    public function track(Request $request, #[MapRequestPayload] TrackRequest $body, #[CurrentUser] ?User $user, EntityManagerInterface $em, RateLimiterFactoryInterface $trackingLimiter): Response
    {
        if (!$trackingLimiter->create($request->getClientIp() ?? 'anonymous')->consume()->isAccepted()) {
            return new Response(null, Response::HTTP_NO_CONTENT);
        }
        $agent = (string) $request->headers->get('User-Agent');
        if ($agent === '' || preg_match(self::BOTS, $agent)) {
            return new Response(null, Response::HTTP_NO_CONTENT);
        }
        $visit = $em->getRepository(Visit::class)->findOneBy(['visitorId' => $body->visitorId]);
        if ($visit === null) {
            $visit = new Visit($body->visitorId, mb_strtolower($body->source), $body->medium, $body->campaign, $body->referrer, $body->device, $body->lang, $body->human);
            $em->persist($visit);
        } else {
            $visit->seen($body->newSession, $body->human);
        }
        if ($user !== null && $visit->getUser() !== $user) {
            $visit->setUser($user);
        }
        // « C'est moi » suit l'admin et ses comptes marqués, même sur un nouvel appareil
        if ($user !== null && $visit->getMark() === null
            && ($user->isAdmin() || $em->getRepository(Visit::class)->findOneBy(['user' => $user, 'mark' => 'me']) !== null)) {
            $visit->markAsMe();
        }
        $em->flush();

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** Signal de présence, chaque minute tant que la page est visible : ne crée jamais de visiteur. */
    #[Route('/api/track/ping', methods: ['POST'], format: 'json')]
    public function ping(Request $request, #[MapRequestPayload] TrackRequest $body, Connection $db, RateLimiterFactoryInterface $presenceLimiter): Response
    {
        if ($presenceLimiter->create($request->getClientIp() ?? 'anonymous')->consume()->isAccepted()) {
            $db->executeStatement('UPDATE visit SET last_seen_at = ?, human = IF(?, 1, human) WHERE visitor_id = ?',
                [(new \DateTimeImmutable())->format('Y-m-d H:i:s'), $body->human ? 1 : 0, $body->visitorId]);
        }

        return new Response(null, Response::HTTP_NO_CONTENT);
    }
}
