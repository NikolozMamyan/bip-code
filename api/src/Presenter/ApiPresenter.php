<?php

namespace App\Presenter;

use App\Entity\Level;
use App\Entity\LevelProgress;
use App\Entity\User;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Contracts\Translation\TranslatorInterface;

/** Formes JSON publiques de l'API (contrat partagé par le web et l'app Flutter). */
final class ApiPresenter
{
    /** Langue du jeu (en-tête Accept-Language) : fr ou en. */
    public static function locale(Request $request): string
    {
        return $request->getLocale() === 'fr' ? 'fr' : 'en';
    }

    public function __construct(private readonly TranslatorInterface $translator) {}

    public function user(User $user): array
    {
        return [
            'id' => $user->getUserIdentifier(),
            'displayName' => $user->getDisplayName(),
            'email' => $user->getEmail(),
            'emailVerified' => $user->isEmailVerified(),
            'newsOptIn' => $user->getNewsOptInAt() !== null,
            'alertsOptIn' => $user->getAlertsOptInAt() !== null,
            'newsAsk' => $user->canAskNews(),
            'guest' => $user->isGuest(),
            'admin' => $user->isAdmin(),
            'avatar' => $user->getAvatar(),
            'createdAt' => $user->getCreatedAt()->format(\DATE_ATOM),
            'registeredAt' => $user->getRegisteredAt()?->format(\DATE_ATOM),
            'tutorialCompletedAt' => $user->getTutorialCompletedAt()?->format(\DATE_ATOM),
        ];
    }

    public function level(Level $level): array
    {
        return [
            'slug' => $level->getSlug(),
            'track' => $level->getTrack(),
            'position' => $level->getPosition(),
            'optimalBlocks' => $level->getOptimalBlocks(),
            'maxBlocks' => $level->getMaxBlocks(),
            'definition' => $level->getDefinition(),
            'content' => $level->localizedContent($this->translator->getLocale()),
        ];
    }

    public function progress(LevelProgress $p): array
    {
        return [
            'level' => $p->getLevel()->getSlug(),
            'stars' => $p->getStars(),
            'bestBlockCount' => $p->getBestBlockCount(),
            'bestProgram' => $p->getBestProgram(),
            'completions' => $p->getCompletions(),
            'firstCompletedAt' => $p->getFirstCompletedAt()->format(\DATE_ATOM),
            'updatedAt' => $p->getUpdatedAt()->format(\DATE_ATOM),
        ];
    }
}
