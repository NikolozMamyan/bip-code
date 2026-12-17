<?php

namespace App\Service;

use App\Entity\Contest;
use App\Entity\ContestEntry;
use App\Entity\Puzzle;
use App\Entity\User;
use App\Exception\ApiException;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Concours de création. Pas de vote : un admin choisit le gagnant, ce qui évite les faux comptes.
 * Participer propose la création à la bibliothèque ; les autres ne la voient qu'une fois validée.
 */
final class ContestService
{
    public const NEEDS = ['crystal', 'trap', 'door'];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly GameClock $clock,
        private readonly XpService $xp,
    ) {}

    public function find(int $id): Contest
    {
        return $this->em->find(Contest::class, $id) ?? throw new ApiException(404, 'contest_gone', 'error.contest_gone');
    }

    public function state(Contest $c): string
    {
        $today = $this->clock->today()->format('Y-m-d');

        return $today < $c->getStartsOn()->format('Y-m-d') ? 'soon' : ($today > $c->getEndsOn()->format('Y-m-d') ? 'closed' : 'open');
    }

    /** Concours commencés, du plus récent au plus ancien ; un admin voit aussi ceux à venir et les participations non validées. */
    public function all(User $me, string $locale, bool $admin = false): array
    {
        $list = $this->em->getRepository(Contest::class)->findBy([], ['startsOn' => 'DESC', 'id' => 'DESC'], 24);

        return array_values(array_map(
            fn (Contest $c) => $this->present($c, $me, $locale, $admin),
            array_filter($list, fn (Contest $c) => $admin || $this->state($c) !== 'soon'),
        ));
    }

    private function present(Contest $c, User $me, string $locale, bool $admin): array
    {
        $entry = static fn (ContestEntry $e) => [
            'code' => $e->getPuzzle()->getCode(), 'name' => $e->getPuzzle()->getContent()['i18n']['fr']['name'],
            'author' => $e->getUser()->getDisplayName(), 'status' => $e->getPuzzle()->getStatus(),
        ];
        $entries = $this->em->getRepository(ContestEntry::class)->findBy(['contest' => $c], ['id' => 'ASC']);
        $mine = array_values(array_filter($entries, static fn (ContestEntry $e) => $e->getUser() === $me))[0] ?? null;
        $seen = array_filter($entries, static fn (ContestEntry $e) => $admin || $e->getPuzzle()->getStatus() === 'public');
        $texts = $c->getTexts()[$locale] ?? $c->getTexts()['en'];

        return [
            'id' => $c->getId(),
            'name' => $texts['name'],
            'story' => $texts['story'],
            'state' => $this->state($c),
            'needs' => $c->getNeeds(),
            'startsOn' => $c->getStartsOn()->format('Y-m-d'),
            'endsOn' => $c->getEndsOn()->format('Y-m-d'),
            'reward' => $c->getReward(),
            'winner' => $c->getWinner()?->getStatus() === 'public' ? $c->getWinner()->getCode() : null,
            'entries' => array_values(array_map($entry, $seen)),
            'mine' => $mine ? $entry($mine) : null,
        ] + ($admin ? ['texts' => $c->getTexts()] : []);
    }

    public function enter(Contest $c, User $me, Puzzle $puzzle): void
    {
        $this->requireOpen($c);
        if ($me->isGuest()) {
            throw new ApiException(403, 'account_needed', 'error.account_needed');
        }
        if ($puzzle->getSource() !== 'creator' || $puzzle->getOwner() !== $me) {
            throw new ApiException(404, 'puzzle_gone', 'error.puzzle_gone');
        }
        if (array_diff($c->getNeeds(), self::elements($puzzle->getDefinition()))) {
            throw new ApiException(422, 'contest_needs', 'error.contest_needs');
        }
        $entry = $this->entry($c, $me);
        if ($entry === null) {
            $this->em->persist(new ContestEntry($c, $me, $puzzle));
        } else {
            $entry->setPuzzle($puzzle);
        }
        if ($puzzle->getStatus() === 'private') {
            $puzzle->setStatus('pending');
        }
        $this->em->flush();
    }

    public function withdraw(Contest $c, User $me): void
    {
        $this->requireOpen($c);
        if ($entry = $this->entry($c, $me)) {
            $this->em->remove($entry);
            $this->em->flush();
        }
    }

    /** Choix définitif, après la fin : l'XP du gagnant n'est donnée qu'une fois. */
    public function choose(Contest $c, string $code): void
    {
        $this->em->wrapInTransaction(function () use ($c, $code): void {
            $this->em->getConnection()->fetchOne('SELECT id FROM contest WHERE id = ? FOR UPDATE', [$c->getId()]);
            $this->em->refresh($c);
            $entry = null;
            foreach ($this->em->getRepository(ContestEntry::class)->findBy(['contest' => $c]) as $e) {
                if ($e->getPuzzle()->getCode() === $code && $e->getPuzzle()->getStatus() === 'public') {
                    $entry = $e;
                }
            }
            if ($entry === null || $c->getWinner() !== null || $this->state($c) !== 'closed') {
                throw new ApiException(409, 'contest_winner', 'error.contest_winner');
            }
            $c->setWinner($entry->getPuzzle());
            $this->xp->award($entry->getUser(), 'contest', "contest:{$c->getId()}", $c->getReward());
        });
    }

    /** @return string[] éléments présents sur le plateau */
    private static function elements(array $definition): array
    {
        $map = implode('', $definition['map']);

        return array_keys(array_filter([
            'crystal' => str_contains($map, 'c'),
            'trap' => !empty($definition['worlds'][0]['trapsAt']),
            'door' => str_contains($map, 'D'),
        ]));
    }

    private function entry(Contest $c, User $me): ?ContestEntry
    {
        return $this->em->getRepository(ContestEntry::class)->findOneBy(['contest' => $c, 'user' => $me]);
    }

    private function requireOpen(Contest $c): void
    {
        if ($this->state($c) !== 'open') {
            throw new ApiException(409, 'contest_closed', 'error.contest_closed');
        }
    }
}
