<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\Level;
use App\Entity\MonthlyEvent;
use App\Entity\PremiumInterest;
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
    public function insights(InsightService $insights, EntityManagerInterface $em, #[MapQueryParameter] int $days = 30): JsonResponse
    {
        return $this->json([
            'trackedSince' => $insights->trackedSince(),
            'retention' => $insights->retention($days),
            'sources' => $insights->sources($days),
            'modes' => $insights->modes($days),
            'missions' => $insights->missions($days),
            'failures' => $insights->failures($days),
            'founderInterest' => $em->getRepository(PremiumInterest::class)->count([]),
        ]);
    }

    /** Toutes les missions, monde par monde, avec qui les joue, combien d'essais, et l'état de leur main guide. */
    #[Route('/missions', methods: ['GET'])]
    public function missions(InsightService $insights, Request $request, #[MapQueryParameter] int $days = 30): JsonResponse
    {
        return $this->json(['tracks' => $insights->board($days, $request->getLocale())]);
    }

    /** Coupe ou rallume la main guide d'une mission (visible au prochain chargement de page : la liste des niveaux est revalidée à chaque fois). */
    #[Route('/missions/{slug}/guide', methods: ['PATCH'])]
    public function setGuide(string $slug, Request $request, EntityManagerInterface $em, #[CurrentUser] User $admin): JsonResponse
    {
        $enabled = $request->toArray()['enabled'] ?? null;
        $level = $em->getRepository(Level::class)->findOneBy(['slug' => $slug]);
        if ($level === null) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        if (!\is_bool($enabled) || !$level->hasGuide()) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        $level->setGuideOff(!$enabled);
        $em->persist(new AdminAction($admin, 'guide', $slug, $enabled ? 'on' : 'off'));
        $em->flush();

        return $this->json(['slug' => $slug, 'guide' => $enabled]);
    }

    #[Route('/events', methods: ['GET'])]
    public function events(EntityManagerInterface $em): JsonResponse
    {
        return $this->json(['events' => array_map(static fn (MonthlyEvent $e) => [
            'month' => $e->getMonth(), 'goal' => $e->getGoal(), 'reward' => $e->getReward(), 'texts' => $e->getTexts(),
        ], $em->getRepository(MonthlyEvent::class)->findBy([], ['month' => 'DESC'], 24))]);
    }

    #[Route('/events/{month}', methods: ['PUT', 'DELETE'], requirements: ['month' => '20\d\d-(0[1-9]|1[0-2])'])]
    public function saveEvent(string $month, Request $request, EntityManagerInterface $em, #[CurrentUser] User $admin): JsonResponse
    {
        $event = $em->getRepository(MonthlyEvent::class)->findOneBy(['month' => $month]);
        $delete = $request->isMethod('DELETE');
        if (!$delete) {
            $event ??= new MonthlyEvent($month);
            $event->update(...self::eventFields($request->toArray()));
            $em->persist($event);
        } elseif ($event) {
            $em->remove($event);
        }
        $em->persist(new AdminAction($admin, 'monthly_event', $month, $delete ? 'off' : 'on'));
        $em->flush();

        return $this->events($em);
    }

    /** @return array{0: int, 1: int, 2: array} objectif, récompense et textes dans les deux langues */
    private static function eventFields(array $body): array
    {
        $ok = static fn (string $k, int $min, int $max) => \is_int($body[$k] ?? null) && $body[$k] >= $min && $body[$k] <= $max;
        $valid = $ok('goal', 1, 200) && $ok('reward', 10, 1000);
        $texts = [];
        foreach (['fr', 'en'] as $l) {
            foreach (['name' => 60, 'story' => 200] as $k => $max) {
                $v = $body['texts'][$l][$k] ?? null;
                $texts[$l][$k] = \is_string($v) ? trim($v) : '';
                $valid = $valid && $texts[$l][$k] !== '' && mb_strlen($texts[$l][$k]) <= $max;
            }
        }
        if (!$valid) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }

        return [$body['goal'], $body['reward'], $texts];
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
