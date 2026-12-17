<?php

namespace App\Controller;

use App\Entity\AdminAction;
use App\Entity\Puzzle;
use App\Entity\PuzzleReport;
use App\Entity\User;
use App\Exception\ApiException;
use App\Game\DefinitionValidator;
use App\Game\Simulator;
use App\Repository\PuzzleRepository;
use App\Service\EventLog;
use App\Service\FeatureFlags;
use App\Service\PuzzleService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapQueryParameter;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;
use Symfony\Component\Security\Http\Attribute\IsGranted;

/**
 * Créateur : un joueur dessine une mission et prouve qu'elle est faisable en la réussissant.
 * Elle se partage par lien ; elle n'entre dans la bibliothèque qu'après validation par un admin.
 */
#[Route('/api', format: 'json')]
final class CreatorController extends AbstractController
{
    private const MAX_CREATIONS = 100;
    private const PAGE = 30;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleRepository $puzzles,
        private readonly PuzzleService $service,
        private readonly FeatureFlags $flags,
        private readonly EventLog $events,
        private readonly RateLimiterFactoryInterface $socialLimiter,
    ) {}

    #[Route('/creations', methods: ['GET'])]
    public function mine(#[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');

        return $this->json(['creations' => $this->rows('p.owner_id = :me', ['me' => $me->getId()], self::MAX_CREATIONS)]);
    }

    /** Bibliothèque : seulement les créations validées. */
    #[Route('/creations/library', methods: ['GET'])]
    public function library(#[MapQueryParameter] int $page = 1): JsonResponse
    {
        $this->flags->require('creator');

        // Une ligne de plus que la page : dit s'il y a une suite
        $rows = $this->rows("p.status = 'public'", [], self::PAGE + 1, (max(1, min($page, 1000)) - 1) * self::PAGE);

        return $this->json(['creations' => \array_slice($rows, 0, self::PAGE), 'more' => \count($rows) > self::PAGE]);
    }

    #[Route('/creations', methods: ['POST'])]
    public function create(Request $request, DefinitionValidator $validator, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');
        if (!$this->socialLimiter->create((string) $me->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
        if ($this->puzzles->count(['owner' => $me, 'source' => 'creator']) >= self::MAX_CREATIONS) {
            throw new ApiException(409, 'creations_full', 'error.creations_full');
        }
        $body = $request->toArray();
        $name = \is_string($body['name'] ?? null) ? trim(preg_replace('/\s+/u', ' ', $body['name']) ?? '') : '';
        // Lettres, chiffres et ponctuation simple : ni adresse de site, ni e-mail
        if (!preg_match("/^[\p{L}\p{N} '’!?,\-]{3,40}$/u", $name)) {
            throw new ApiException(422, 'creation_name', 'error.creation_name');
        }
        $definition = $validator->validate($body);
        [$clean, $count, $cost] = $this->service->judge($definition, null, \is_array($body['program'] ?? null) ? $body['program'] : []);

        $puzzle = new Puzzle(PuzzleRepository::newCode(), 'creator', $definition, $clean, $count, null, Simulator::ENGINE_VERSION);
        $puzzle->setOwner($me);
        $door = isset($definition['doorCode']) ? ['fr' => " Code de la porte : {$definition['doorCode']}.", 'en' => " Door code: {$definition['doorCode']}."] : ['fr' => '', 'en' => ''];
        $text = static fn (string $mission, string $learned) => [
            'concept' => '', 'name' => $name, 'sector' => $name, 'intro' => $mission, 'mission' => $mission, 'conceptTitle' => '', 'conceptText' => '',
            'example' => [], 'learned' => $learned, 'hints' => [], 'checks' => [$mission],
        ];
        $puzzle->setContent(['num' => '★', 'color' => '#5FD3FF', 'scene' => 'world1', 'checks' => [['rule' => ['type' => 'won']]], 'i18n' => [
            'fr' => $text('Amène Bip à la sortie en ramassant tous les cristaux.'.$door['fr'], 'Mission d\'un autre joueur réussie !'),
            'en' => $text('Bring Bip to the exit and grab every crystal.'.$door['en'], 'You cleared another player\'s mission!'),
        ]]);
        $this->em->persist($puzzle);
        $this->service->ownResult($me, $puzzle, $clean, $count, $cost);
        $this->em->flush();
        $this->events->log('creator_level_created', $me, 'creator', $puzzle->getCode(), null, $count);

        return $this->json(['code' => $puzzle->getCode()], 201);
    }

    /** L'auteur propose sa création à la bibliothèque, ou la retire. */
    #[Route('/creations/{code}', methods: ['PATCH'])]
    public function share(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');
        $puzzle = $this->creation($code);
        $propose = $request->toArray()['library'] ?? null;
        if ($puzzle->getOwner() !== $me || !\is_bool($propose)) {
            throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
        }
        if (!$propose) {
            $puzzle->setStatus('private');
        } elseif ($puzzle->getStatus() === 'private') {
            if ($me->isGuest()) {
                throw new ApiException(403, 'account_needed', 'error.account_needed');
            }
            $puzzle->setStatus('pending');
        }
        $this->em->flush();

        return $this->json(['status' => $puzzle->getStatus()]);
    }

    #[Route('/puzzles/{code}/report', methods: ['POST'])]
    public function report(string $code, Request $request, #[CurrentUser] User $me): Response
    {
        $puzzle = $this->creation($code);
        $reason = $request->toArray()['reason'] ?? null;
        if (!\in_array($reason, PuzzleReport::REASONS, true)) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        if ($this->em->getRepository(PuzzleReport::class)->findOneBy(['puzzle' => $puzzle, 'user' => $me]) === null) {
            $this->em->persist(new PuzzleReport($puzzle, $me, $reason));
            $this->em->flush();
        }

        return new Response(null, 204);
    }

    /* ---------- Modération ---------- */

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/creations', methods: ['GET'])]
    public function queue(): JsonResponse
    {
        return $this->json(['creations' => $this->rows("p.status = 'pending' OR (p.status <> 'hidden' AND EXISTS (SELECT 1 FROM puzzle_report x WHERE x.puzzle_id = p.id))", [], 100)]);
    }

    #[IsGranted('ROLE_ADMIN')]
    #[Route('/admin/creations/{code}', methods: ['PATCH'])]
    public function moderate(string $code, Request $request, #[CurrentUser] User $admin): JsonResponse
    {
        $puzzle = $this->puzzles->findOneBy(['code' => strtoupper($code), 'source' => 'creator']) ?? throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
        $status = $request->toArray()['status'] ?? null;
        if (!\in_array($status, ['public', 'private', 'hidden'], true)) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        $puzzle->setStatus($status);
        $this->em->persist(new AdminAction($admin, 'creation', $puzzle->getCode(), $status));
        $this->em->flush();
        // Décision prise : les signalements sont traités
        $this->em->getConnection()->executeStatement('DELETE FROM puzzle_report WHERE puzzle_id = ?', [$puzzle->getId()]);
        if ($status === 'public') {
            $this->events->log('creator_level_published', $puzzle->getOwner(), 'creator', $puzzle->getCode());
        }

        return $this->queue();
    }

    private function creation(string $code): Puzzle
    {
        $puzzle = $this->service->find($code);

        return $puzzle->getSource() === 'creator' ? $puzzle : throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
    }

    private function rows(string $where, array $params, int $limit, int $offset = 0): array
    {
        return array_map(static fn (array $r) => [
            'code' => $r['code'],
            'name' => $r['name'],
            'author' => $r['display_name'],
            'status' => $r['status'],
            'blocks' => (int) $r['optimal_blocks'],
            'players' => (int) $r['players'],
            'reports' => (int) $r['reports'],
        ], $this->em->getConnection()->fetchAllAssociative(<<<SQL
            SELECT p.code, JSON_UNQUOTE(JSON_EXTRACT(p.content, '$.i18n.fr.name')) AS name, p.status, p.optimal_blocks, u.display_name,
                   (SELECT COUNT(*) FROM puzzle_result r WHERE r.puzzle_id = p.id AND NOT (r.user_id <=> p.owner_id)) AS players,
                   (SELECT COUNT(*) FROM puzzle_report x WHERE x.puzzle_id = p.id) AS reports
            FROM puzzle p LEFT JOIN `user` u ON u.id = p.owner_id
            WHERE p.source = 'creator' AND ($where) ORDER BY p.id DESC LIMIT $limit OFFSET $offset
            SQL, $params));
    }
}
