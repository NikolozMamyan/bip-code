<?php

namespace App\Controller;

use App\Entity\PremiumInterest;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\EntitlementService;
use App\Service\EventLog;
use App\Service\FeatureFlags;
use App\Service\GameCatalog;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Offres prévues. Rien n'est en vente : le joueur peut seulement dire que l'offre Fondateur l'intéresse, et changer d'avis. */
#[Route('/api/offers', format: 'json')]
final class OfferController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em, private readonly FeatureFlags $flags) {}

    #[Route('', methods: ['GET'])]
    public function list(Request $request, GameCatalog $catalog, EntitlementService $rights, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('founder_interest');

        return $this->json([
            'onSale' => false,
            'plans' => $rights->plans($me),
            'interested' => $this->interest($me) !== null,
            'offers' => array_map(static fn (array $o) => array_diff_key($o, ['i18n' => 1]) + GameCatalog::texts($o, $request->getLocale()), $catalog->get('offers')['offers']),
        ]);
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

    private function interest(User $me): ?PremiumInterest
    {
        return $this->em->getRepository(PremiumInterest::class)->findOneBy(['user' => $me, 'offer' => 'founder']);
    }
}
