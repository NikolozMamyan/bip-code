<?php

namespace App\Controller;

use App\Service\PaymentService;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/** Messages de Stripe (paiement reçu, abonnement renouvelé, résilié, remboursé). Public, mais signé. */
final class StripeController
{
    #[Route('/api/stripe/webhook', methods: ['POST'])]
    public function webhook(Request $request, PaymentService $payments): Response
    {
        return new Response(null, $payments->webhook($request->getContent(), (string) $request->headers->get('Stripe-Signature')) ? 204 : 400);
    }
}
