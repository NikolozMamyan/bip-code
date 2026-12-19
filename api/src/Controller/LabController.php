<?php

namespace App\Controller;

use App\Entity\Project;
use App\Entity\User;
use App\Exception\ApiException;
use App\Game\ProgramValidator;
use App\Repository\PuzzleRepository;
use App\Service\FeatureFlags;
use App\Service\NameRule;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Labo : jouer sans objectif et garder ses programmes. Le serveur vérifie la forme du programme, il ne l'exécute pas. */
#[Route('/api/projects', format: 'json')]
final class LabController extends AbstractController
{
    /** Décrits dans web/src/hub/lab.ts */
    private const TERRAINS = ['room', 'maze', 'vault', 'depot'];
    private const PALETTE = ['move', 'left', 'right', 'jump', 'repeat', 'loopwhile', 'cond', 'func', 'call', 'setvar', 'read', 'open', 'list', 'readlist', 'append', 'reverse', 'item', 'foreach', 'movex'];
    private const CONDS = ['trapA', 'clearA', 'wallA', 'notArr'];
    private const MAX = 50;

    public function __construct(private readonly EntityManagerInterface $em, private readonly FeatureFlags $flags) {}

    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('lab');

        return $this->json(['projects' => array_map($this->row(...), $this->em->getRepository(Project::class)->findBy(['user' => $me], ['updatedAt' => 'DESC']))]);
    }

    #[Route('', methods: ['POST'])]
    public function create(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('lab');
        $body = $request->toArray();
        if (!\in_array($body['terrain'] ?? null, self::TERRAINS, true)) {
            throw new ApiException(422, 'validation_failed', 'error.validation_failed');
        }
        if ($this->em->getRepository(Project::class)->count(['user' => $me]) >= self::MAX) {
            throw new ApiException(409, 'projects_full', 'error.projects_full');
        }
        $project = new Project(PuzzleRepository::newCode(), $me, NameRule::clean($body['name'] ?? null), $body['terrain']);
        $this->em->persist($project);
        $this->em->flush();

        return $this->json($this->row($project), 201);
    }

    #[Route('/{code}', methods: ['PATCH'])]
    public function save(string $code, Request $request, ProgramValidator $validator, #[CurrentUser] User $me): JsonResponse
    {
        $project = $this->mine($code, $me);
        $program = $request->toArray()['program'] ?? null;
        $project->save($program === [] ? [] : $validator->validate(['palette' => self::PALETTE, 'conds' => self::CONDS], $program)[0]);
        $this->em->flush();

        return $this->json($this->row($project));
    }

    #[Route('/{code}', methods: ['DELETE'])]
    public function delete(string $code, #[CurrentUser] User $me): Response
    {
        $this->em->remove($this->mine($code, $me));
        $this->em->flush();

        return new Response(null, 204);
    }

    private function mine(string $code, User $me): Project
    {
        $this->flags->require('lab');

        return $this->em->getRepository(Project::class)->findOneBy(['code' => strtoupper($code), 'user' => $me]) ?? throw new ApiException(404, 'project_gone', 'error.project_gone');
    }

    private function row(Project $p): array
    {
        return ['code' => $p->getCode(), 'name' => $p->getName(), 'terrain' => $p->getTerrain(), 'program' => $p->getProgram(), 'updatedAt' => $p->getUpdatedAt()->format(\DATE_ATOM)];
    }
}
