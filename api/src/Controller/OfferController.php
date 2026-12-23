<?php

namespace App\Controller;

use App\Entity\PremiumInterest;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\EntitlementService;
use App\Service\EventLog;
use App\Service\FeatureFlags;
use App\Service\GameCatalog;
use App\Service\PaymentService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Offres. Tant que rien n'est en vente, le joueur peut seulement dire que l'offre Fondateur l'intéresse, et changer d'avis.
 * Un seul geste : la page de carte de Stripe s'ouvre, l'enfant donne l'écran à un adulte.
 */
#[Route('/api/offers', format: 'json')]
final class OfferController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly FeatureFlags $flags,
        private readonly GameCatalog $catalog,
        private readonly EntitlementService $rights,
        private readonly PaymentService $payments,
        private readonly RateLimiterFactoryInterface $socialLimiter,
    ) {}

    #[Route('', methods: ['GET'])]
    public function list(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        // Un abonné garde la page pour gérer son offre, même si les ventes ferment
        if (!$this->payments->onSale() && $this->payments->subscription($me) === null) {
            $this->flags->require('founder_interest');
        }

        return $this->json($this->present($me, $request->getLocale()));
    }

    /** Ouvre la page de paiement de Stripe. */
    #[Route('/{id}/checkout', methods: ['POST'], requirements: ['id' => '[a-z_]{3,20}'])]
    public function checkout(string $id, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->slow($me);

        return $this->json(['url' => $this->payments->checkout($me, $id, $request->getLocale())]);
    }

    /** Retour de Stripe : `session` vaut cs_… après un paiement, « portal » après la gestion de l'abonnement. */
    #[Route('/confirm', methods: ['POST'])]
    public function confirm(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->slow($me);
        $session = $request->toArray()['session'] ?? null;
        if ($session === 'portal') {
            $this->payments->refresh($me);
        } else {
            $this->payments->confirm($me, \is_string($session) ? $session : '');
        }

        return $this->json($this->present($me, $request->getLocale()));
    }

    /** Page de Stripe pour résilier, changer de carte et retrouver ses factures ; ouverte même si les ventes sont fermées. */
    #[Route('/portal', methods: ['POST'])]
    public function portal(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->slow($me);

        return $this->json(['url' => $this->payments->portal($me, $request->getLocale())]);
    }

    #[Route('/founder/interest', methods: ['PUT', 'DELETE'])]
    public function interested(Request $request, EventLog $events, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('founder_interest');
        if ($me->isGuest()) {
            throw new ApiException(403, 'account_needed', 'error.account_needed');
        }
        $current = $this->interest($me);
        $wanted = $request->isMethod('PUT');
        if ($wanted && $current === null) {
            $this->em->persist(new PremiumInterest($me, 'founder'));
            $events->log('premium_interest_clicked', $me, null, 'founder');
        } elseif (!$wanted && $current !== null) {
            $this->em->remove($current);
        }
        $this->em->flush();

        return $this->json(['interested' => $wanted]);
    }

    private function present(User $me, string $locale): array
    {
        $sub = $this->payments->subscription($me);

        return [
            'onSale' => $this->payments->onSale(),
            'test' => $this->payments->isTest(),
            'plans' => $this->rights->plans($me),
            'subscription' => $sub ? ['offer' => $sub->getOffer(), 'endsAt' => $sub->getEndsAt()?->format(\DATE_ATOM), 'cancelled' => $sub->isCancelled()] : null,
            'interested' => $this->interest($me) !== null,
            'founders' => $this->rights->founders(),
            'offers' => array_map(static fn (array $o) => array_diff_key($o, ['i18n' => 1, 'taxCode' => 1]) + GameCatalog::texts($o, $locale), $this->catalog->get('offers')['offers']),
        ];
    }

    private function slow(User $me): void
    {
        if (!$this->socialLimiter->create((string) $me->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
    }

    private function interest(User $me): ?PremiumInterest
    {
        return $this->em->getRepository(PremiumInterest::class)->findOneBy(['user' => $me, 'offer' => 'founder']);
    }
}
