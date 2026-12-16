<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\User;
use App\Exception\ApiException;
use App\Service\FeatureFlags;
use App\Service\InsightService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/** Pilotage du jeu (admins) : statistiques de jeu, modes ouverts et historique des actions sensibles. */
#[IsGranted('ROLE_ADMIN')]
#[Route('/api/admin', format: 'json')]
final class AdminGameController extends AbstractController
{
    #[Route('/insights', methods: ['GET'])]
    public function insights(InsightService $insights, #[MapQueryParameter] int $days = 30): JsonResponse
    {
        return $this->json([
            'trackedSince' => $insights->trackedSince(),
            'retention' => $insights->retention($days),
            'modes' => $insights->modes($days),
            'missions' => $insights->missions($days),
            'failures' => $insights->failures($days),
        ]);
    }

    #[Route('/flags', methods: ['GET'])]
    public function flags(FeatureFlags $flags, EntityManagerInterface $em): JsonResponse
    {
        $log = $em->getRepository(AdminAction::class)->findBy([], ['id' => 'DESC'], 30);

        return $this->json([
            'flags' => array_map(static fn (string $n, bool $on) => ['name' => $n, 'enabled' => $on, 'ready' => \in_array($n, FeatureFlags::READY, true)], array_keys($flags->all()), $flags->all()),
            'log' => array_map(static fn (AdminAction $a) => [
                'admin' => $a->getAdmin()?->getDisplayName(),
                'action' => $a->getAction(),
                'target' => $a->getTarget(),
                'detail' => $a->getDetail(),
                'at' => $a->getCreatedAt()->format(\DATE_ATOM),
            ], $log),
        ]);
    }

    #[Route('/flags/{name}', methods: ['PATCH'])]
    public function setFlag(string $name, Request $request, FeatureFlags $flags, EntityManagerInterface $em, #[CurrentUser] User $admin): JsonResponse
    {
        $enabled = $request->toArray()['enabled'] ?? null;
        // Un mode pas encore construit (ou les paiements) ne peut pas être allumé depuis l'interface
        if (!\is_bool($enabled) || !\in_array($name, FeatureFlags::READY, true)) {
            throw new ApiException(422, 'feature_not_ready', 'error.feature_not_ready');
        }
        $em->persist(new AdminAction($admin, 'feature_flag', $name, $enabled ? 'on' : 'off'));
        $flags->set($name, $enabled);

        return $this->flags($flags, $em);
    }
}
