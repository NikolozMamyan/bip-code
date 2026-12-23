<?php

namespace App\Controller;

use App\Entity\User;
use App\Service\FeatureFlags;
use App\Service\ShipService;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/ship', format: 'json')]
final class ShipController extends AbstractController
{
    public function __construct(private readonly FeatureFlags $flags, private readonly ShipService $ship) {}

    #[Route('', methods: ['GET'])]
    public function show(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('home');

        return $this->json($this->ship->present($me, $request->getLocale()));
    }

    #[Route('', methods: ['PUT'])]
    public function arrange(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('home');
        $layout = $request->toArray()['layout'] ?? null;
        $this->ship->arrange($me, \is_array($layout) ? $layout : ['' => null]);

        return $this->show($request, $me);
    }

    #[Route('/purchases', methods: ['POST'])]
    public function buy(Request $request, #[CurrentUser] User $me): JsonResponse
    {
        $this->flags->require('home');
        $item = $request->toArray()['item'] ?? null;
        $this->ship->buy($me, \is_string($item) ? $item : '');

        return $this->show($request, $me);
    }
}
