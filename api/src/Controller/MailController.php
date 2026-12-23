<?php

namespace App\Controller;

use App\Exception\ApiException;
use App\Service\NewsMail;
use App\Service\PlayerAlerts;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class MailController extends AbstractController
{
    /**
     * Désinscription des e-mails d'animation, sans connexion : depuis la page #unsubscribe/JETON,
     * ou directement par la messagerie (en-tête List-Unsubscribe-Post, jeton dans l'adresse).
     */
    #[Route('/api/mail/unsubscribe', methods: ['POST'], format: 'json')]
    public function unsubscribe(Request $request, NewsMail $news): Response
    {
        $token = $request->query->getString('token') ?: (string) ($request->getPayload()->get('token') ?? '');
        if (!$news->unsubscribe($token)) {
            throw new ApiException(400, 'invalid_mail_token', 'error.invalid_mail_token');
        }

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    /** Bouton « Lui demander de sauvegarder » de l'alerte reçue par l'admin (page #nudge/JETON), sans connexion. */
    #[Route('/api/mail/nudge', methods: ['POST'], format: 'json')]
    public function nudge(Request $request, PlayerAlerts $alerts): Response
    {
        return $this->json($alerts->ask((string) ($request->getPayload()->get('token') ?? '')) ?? throw new ApiException(400, 'invalid_mail_token', 'error.invalid_mail_token'));
    }
}
