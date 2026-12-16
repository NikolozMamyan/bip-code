<?php

namespace App\Controller;

use App\Entity\CertificateShare;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\PuzzleRepository;
use App\Service\BadgeService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Certificats : privés par défaut. Le joueur peut en publier un, vérifiable par lien, et le retirer quand il veut. */
#[Route('/api', format: 'json')]
final class CertificateController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em, private readonly BadgeService $badges) {}

    #[Route('/me/certificates', methods: ['GET'])]
    public function mine(#[CurrentUser] User $me): JsonResponse
    {
        $out = [];
        foreach ($this->em->getRepository(CertificateShare::class)->findBy(['user' => $me]) as $s) {
            $out[$s->getBadge()] = $s->getCode();
        }

        return $this->json(['shared' => (object) $out]);
    }

    #[Route('/me/certificates/{badge}', methods: ['PUT'])]
    public function publish(string $badge, #[CurrentUser] User $me): JsonResponse
    {
        if (!$this->certificate($me, $badge)) {
            throw $this->gone();
        }
        if ($this->share($me, $badge) === null) {
            $this->em->persist(new CertificateShare(PuzzleRepository::newCode(12), $me, $badge));
            $this->em->flush();
        }

        return $this->mine($me);
    }

    #[Route('/me/certificates/{badge}', methods: ['DELETE'])]
    public function withdraw(string $badge, #[CurrentUser] User $me): Response
    {
        $share = $this->share($me, $badge);
        if ($share !== null) {
            $this->em->remove($share);
            $this->em->flush();
        }

        return new Response(null, 204);
    }

    /** Vérification publique : le nom affiché dans le jeu et le résultat, rien d'autre. */
    #[Route('/certificates/{code}', methods: ['GET'])]
    public function verify(string $code): JsonResponse
    {
        $share = $this->em->getRepository(CertificateShare::class)->findOneBy(['code' => strtoupper($code)]);
        $badge = $share ? $this->certificate($share->getUser(), $share->getBadge()) : null;
        if (!$badge) {
            throw $this->gone();
        }

        return $this->json([
            'code' => $share->getCode(),
            'badge' => $badge['id'],
            'player' => $share->getUser()->getDisplayName(),
            'earnedAt' => $badge['earnedAt'],
            'stars' => $badge['certificate']['stars'],
            'maxStars' => $badge['certificate']['maxStars'],
        ]);
    }

    private function share(User $me, string $badge): ?CertificateShare
    {
        return $this->em->getRepository(CertificateShare::class)->findOneBy(['user' => $me, 'badge' => $badge]);
    }

    private function certificate(User $user, string $id): ?array
    {
        foreach ($this->badges->evaluate($user) as $b) {
            if ($b['id'] === $id && $b['earned'] && isset($b['certificate'])) {
                return $b;
            }
        }

        return null;
    }

    private function gone(): ApiException
    {
        return new ApiException(404, 'certificate_gone', 'error.certificate_gone');
    }
}
