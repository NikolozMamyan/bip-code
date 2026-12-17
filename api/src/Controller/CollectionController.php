<?php

namespace App\Controller;

use App\Entity\Puzzle;
use App\Entity\PuzzleCollection;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\PuzzleRepository;
use App\Service\FeatureFlags;
use App\Service\NameRule;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Collections : plusieurs créations jouées à la suite, comme un petit monde. Partage par lien seulement. */
#[Route('/api/collections', format: 'json')]
final class CollectionController extends AbstractController
{
    private const MAX = 30;
    private const MIN_MISSIONS = 2;
    private const MAX_MISSIONS = 20;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly PuzzleRepository $puzzles,
        private readonly FeatureFlags $flags,
        private readonly RateLimiterFactoryInterface $socialLimiter,
    ) {}

    #[Route('', methods: ['GET'])]
    public function mine(#[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');

        return $this->json(['collections' => array_map(static fn (PuzzleCollection $c) => [
            'code' => $c->getCode(), 'name' => $c->getName(), 'missions' => \count($c->getPuzzles()),
        ], $this->em->getRepository(PuzzleCollection::class)->findBy(['owner' => $me], ['id' => 'DESC']))]);
    }

    #[Route('', methods: ['POST'])]
    public function create(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');
        if (!$this->socialLimiter->create((string) $me->getId())->consume()->isAccepted()) {
            throw new ApiException(429, 'too_many_requests', 'error.too_many_requests');
        }
        if ($this->em->getRepository(PuzzleCollection::class)->count(['owner' => $me]) >= self::MAX) {
            throw new ApiException(409, 'collections_full', 'error.collections_full');
        }
        $collection = new PuzzleCollection(PuzzleRepository::newCode(), $me, ...$this->fields($request, $me));
        $this->em->persist($collection);
        $this->em->flush();

        return $this->json($this->present($collection, $me), 201);
    }

    #[Route('/{code}', methods: ['GET'])]
    public function show(string $code, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');

        return $this->json($this->present($this->find($code), $me));
    }

    #[Route('/{code}', methods: ['PUT'])]
    public function update(string $code, Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('creator');
        $collection = $this->find($code, $me);
        $collection->update(...$this->fields($request, $me));
        $this->em->flush();

        return $this->json($this->present($collection, $me));
    }

    #[Route('/{code}', methods: ['DELETE'])]
    public function delete(string $code, #[CurrentUser] User $me): Response
    {
        $this->flags->require('creator');
        $this->em->remove($this->find($code, $me));
        $this->em->flush();

        return new Response(null, 204);
    }

    /** @param User|null $owner exige d'en être l'auteur ; sinon « introuvable » */
    private function find(string $code, ?User $owner = null): PuzzleCollection
    {
        $c = $this->em->getRepository(PuzzleCollection::class)->findOneBy(['code' => strtoupper($code)]);

        return $c !== null && ($owner === null || $c->getOwner() === $owner) ? $c : throw new ApiException(404, 'collection_gone', 'error.collection_gone');
    }

    /** @return array{0: string, 1: int[]} nom et missions : les siennes, ou celles de la bibliothèque */
    private function fields(Request $request, User $me): array
    {
        $body = $request->toArray();
        $name = NameRule::clean($body['name'] ?? null);
        $codes = $body['puzzles'] ?? null;
        $invalid = new ApiException(422, 'collection_invalid', 'error.collection_invalid');
        if (!\is_array($codes) || array_filter($codes, static fn ($c) => !\is_string($c)) || \count($codes) < self::MIN_MISSIONS || \count($codes) > self::MAX_MISSIONS) {
            throw $invalid;
        }
        $codes = array_values($codes);
        $ids = [];
        foreach ($this->puzzles->findBy(['code' => $codes, 'source' => 'creator']) as $p) {
            if (self::visible($p, $me)) {
                $ids[$p->getCode()] = $p->getId();
            }
        }
        // Inconnue, retirée, privée chez un autre ou en double
        if (\count($ids) !== \count($codes) || array_diff($codes, array_keys($ids))) {
            throw $invalid;
        }

        return [$name, array_map(static fn (string $c) => $ids[$c], $codes)];
    }

    /** Une création d'un autre joueur n'y figure que tant qu'elle est dans la bibliothèque. */
    private static function visible(Puzzle $p, User $owner): bool
    {
        return $p->getStatus() === 'public' || ($p->getStatus() !== 'hidden' && $p->getOwner() === $owner);
    }

    private function present(PuzzleCollection $c, User $me): array
    {
        $byId = [];
        foreach ($this->puzzles->findBy(['id' => $c->getPuzzles()]) as $p) {
            if (self::visible($p, $c->getOwner())) {
                $byId[$p->getId()] = $p;
            }
        }
        $stars = $this->em->getConnection()->fetchAllKeyValue('SELECT puzzle_id, stars FROM puzzle_result WHERE user_id = ? AND puzzle_id IN (?)', [$me->getId(), array_keys($byId) ?: [0]], [1 => ArrayParameterType::INTEGER]);

        return [
            'code' => $c->getCode(),
            'name' => $c->getName(),
            'author' => $c->getOwner()->getDisplayName(),
            'mine' => $c->getOwner() === $me,
            'missions' => array_map(static fn (Puzzle $p) => [
                'code' => $p->getCode(), 'name' => $p->getContent()['i18n']['fr']['name'], 'author' => $p->getOwner()?->getDisplayName(),
                'stars' => isset($stars[$p->getId()]) ? (int) $stars[$p->getId()] : null,
            ], array_values(array_filter(array_map(static fn (int $id) => $byId[$id] ?? null, $c->getPuzzles())))),
        ];
    }
}
