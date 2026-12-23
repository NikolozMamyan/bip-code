<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\User;
use App\Exception\ApiException;
use App\Presenter\ApiPresenter;
use App\Service\PlayerAlerts;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/** Alertes joueurs (admins) : à quelle adresse, et pour quoi. */
#[IsGranted('ROLE_ADMIN')]
#[Route('/api/admin/player-alerts', format: 'json')]
final class AdminAlertController extends AbstractController
{
    public function __construct(private readonly PlayerAlerts $alerts) {}

    #[Route('', methods: ['GET'])]
    public function show(): JsonResponse
    {
        $s = $this->alerts->setting();

        return $this->json(['email' => $s->getEmail() ?? '', 'onRegister' => $s->isOnRegister(), 'onPlay' => $s->isOnPlay(), 'max' => PlayerAlerts::PER_DAY]);
    }

    /** Une adresse vide coupe tout. */
    #[Route('', methods: ['PUT'])]
    public function save(Request $request, EntityManagerInterface $em, #[CurrentUser] User $admin): JsonResponse
    {
        $body = $request->toArray();
        $email = \is_string($body['email'] ?? null) ? trim($body['email']) : '';
        if ($email !== '' && (\strlen($email) > 180 || !filter_var($email, \FILTER_VALIDATE_EMAIL))) {
            throw new ApiException(422, 'validation_failed', 'error.alert_email');
        }
        $s = $this->alerts->setting();
        $s->update($email ?: null, ($body['onRegister'] ?? null) === true, ($body['onPlay'] ?? null) === true, ApiPresenter::locale($request));
        $em->persist($s);
        // L'adresse ne va pas dans le journal
        $em->persist(new AdminAction($admin, 'player_alerts', 'player_alerts', $s->isOnRegister() || $s->isOnPlay() ? 'on' : 'off'));
        $em->flush();

        return $this->show();
    }

    #[Route('/test', methods: ['POST'])]
    public function test(): JsonResponse
    {
        return $this->json(['sent' => $this->alerts->test()]);
    }
}
