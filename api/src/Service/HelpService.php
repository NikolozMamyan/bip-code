<?php

namespace App\Service;

use App\Entity\Friendship;
use App\Entity\HelpRequest;
use App\Entity\Level;
use App\Entity\LevelProgress;
use App\Entity\User;
use App\Entity\Versus;
use App\Exception\ApiException;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Entraide : un joueur bloqué demande de l'aide à un joueur de niveau supérieur qui a réussi la même mission.
 * Il reçoit tout de suite le premier bloc du programme de l'autre (jamais plus), et une demande d'ami ;
 * l'autre est averti et choisit de devenir ami ou non. Aucun message libre.
 * Alertes de l'accueil : aides demandées ou reçues, et défis de duel restés sans réponse plus de 2 heures.
 */
final class HelpService
{
    public const PER_DAY = 3;
    /** Bloqué : au moins 2 échecs sur la mission en 14 jours, sans l'avoir réussie */
    private const STUCK_FAILS = 2;
    private const POSTPONED = '-2 hours';

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly XpService $xp,
        private readonly EventLog $events,
    ) {}

    /** Mission où le joueur bloque, la plus récente. */
    public function stuckLevel(User $me): ?Level
    {
        $slugs = $this->em->getConnection()->fetchFirstColumn(
            "SELECT ref FROM game_event WHERE user_id = ? AND name = 'program_failed' AND mode = 'adventure' AND created_at > ? GROUP BY ref HAVING COUNT(*) >= ? ORDER BY MAX(id) DESC LIMIT 5",
            [$me->getId(), (new \DateTimeImmutable('-14 days'))->format('Y-m-d H:i:s'), self::STUCK_FAILS],
        );
        foreach ($slugs as $slug) {
            $level = $this->em->getRepository(Level::class)->findOneBy(['slug' => $slug]);
            if ($level && !$this->em->getRepository(LevelProgress::class)->findOneBy(['user' => $me, 'level' => $level])) {
                return $level;
            }
        }

        return null;
    }

    /** Peut-il m'aider ? Niveau supérieur au mien et mission où je bloque réussie. */
    public function helpFor(User $me, User $helper): ?LevelProgress
    {
        if ($helper->getId() === $me->getId() || $helper->isAdmin() || $helper->isBot()) {
            return null;
        }
        $level = $this->stuckLevel($me);
        if ($level === null || $this->xp->playerLevel($this->xp->total($helper)) <= $this->xp->playerLevel($this->xp->total($me))) {
            return null;
        }
        $done = $this->em->getRepository(LevelProgress::class)->findOneBy(['user' => $helper, 'level' => $level]);

        return $done && $done->getBestProgram() ? $done : null;
    }

    /** Ce que la fiche du joueur annonce : la mission sur laquelle il peut m'aider. */
    public function offer(User $me, User $helper, string $locale): ?array
    {
        $done = $this->helpFor($me, $helper);

        return $done ? ['level' => $done->getLevel()->getSlug(), 'title' => $this->title($done->getLevel(), $locale)] : null;
    }

    /** @return array{level: string, title: string, block: array, helper: string} */
    public function ask(User $me, int $helperId, string $locale): array
    {
        $helper = $this->em->find(User::class, $helperId) ?? throw new ApiException(404, 'not_found', 'error.not_found');
        $done = $this->helpFor($me, $helper) ?? throw new ApiException(409, 'help_refused', 'error.help_refused');
        $repo = $this->em->getRepository(HelpRequest::class);
        $request = $repo->findOneBy(['asker' => $me, 'helper' => $helper, 'level' => $done->getLevel()]);
        if ($request === null) {
            $today = (int) $this->em->getConnection()->fetchOne('SELECT COUNT(*) FROM help_request WHERE asker_id = ? AND created_at > ?', [$me->getId(), (new \DateTimeImmutable('-24 hours'))->format('Y-m-d H:i:s')]);
            if ($today >= self::PER_DAY) {
                throw new ApiException(429, 'help_daily', 'error.help_daily');
            }
            $request = new HelpRequest($me, $helper, $done->getLevel(), self::firstBlock($done->getBestProgram()));
            $this->em->persist($request);
            // Une demande d'ami part avec : l'autre l'accepte ou non depuis son alerte
            $friends = $this->em->getRepository(Friendship::class);
            if (!$friends->findOneBy(['requester' => $me, 'addressee' => $helper]) && !$friends->findOneBy(['requester' => $helper, 'addressee' => $me])
                && $friends->count(['requester' => $me]) < SocialService::MAX_FRIENDS) {
                $this->em->persist(new Friendship($me, $helper));
            }
            $this->em->flush();
            $this->events->log('help_requested', $me, 'adventure', $done->getLevel()->getSlug());
        }

        return ['level' => $done->getLevel()->getSlug(), 'title' => $this->title($done->getLevel(), $locale), 'block' => $request->getBlock(), 'helper' => $helper->getDisplayName()];
    }

    /** Ferme une alerte d'aide (demandée ou reçue). */
    public function seen(User $me, int $id): void
    {
        $r = $this->em->find(HelpRequest::class, $id);
        if ($r === null || ($r->getAsker()->getId() !== $me->getId() && $r->getHelper()->getId() !== $me->getId())) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        $r->seenBy($me);
        $this->em->flush();
    }

    /** Alertes de l'accueil, les plus récentes d'abord. */
    public function alerts(User $me, string $locale): array
    {
        $who = static fn (?User $u) => $u ? ['displayName' => $u->getDisplayName(), 'avatar' => $u->getAvatar()] : null;
        $alerts = [];
        $asked = $this->em->createQuery('SELECT r FROM App\Entity\HelpRequest r WHERE r.helper = :me AND r.helperSeenAt IS NULL ORDER BY r.id DESC')->setParameter('me', $me)->setMaxResults(10)->getResult();
        foreach ($asked as $r) {
            $friendship = $this->em->getRepository(Friendship::class)->findOneBy(['requester' => $r->getAsker(), 'addressee' => $me]);
            $alerts[] = ['kind' => 'helpAsked', 'id' => $r->getId(), 'from' => $who($r->getAsker()), 'title' => $this->title($r->getLevel(), $locale),
                'friendId' => $friendship && !$friendship->isAccepted() ? $friendship->getId() : null];
        }
        $given = $this->em->createQuery('SELECT r FROM App\Entity\HelpRequest r WHERE r.asker = :me AND r.askerSeenAt IS NULL ORDER BY r.id DESC')->setParameter('me', $me)->setMaxResults(10)->getResult();
        foreach ($given as $r) {
            $alerts[] = ['kind' => 'helpGiven', 'id' => $r->getId(), 'from' => $who($r->getHelper()), 'title' => $this->title($r->getLevel(), $locale), 'block' => $r->getBlock()];
        }
        // Défis restés sans réponse : reportés pour celui qui a défié, « marque ta présence » pour l'invité
        $late = $this->em->createQuery('SELECT v FROM App\Entity\Versus v WHERE v.status = :open AND v.playerB IS NOT NULL AND v.createdAt < :late AND (v.playerA = :me OR v.playerB = :me) ORDER BY v.createdAt DESC')
            ->setParameters(['open' => Versus::OPEN, 'late' => new \DateTimeImmutable(self::POSTPONED), 'me' => $me])->setMaxResults(10)->getResult();
        foreach ($late as $v) {
            $mine = $v->getPlayerA()?->getId() === $me->getId();
            $alerts[] = ['kind' => $mine ? 'duelPostponed' : 'duelWaiting', 'code' => $v->getCode(), 'from' => $who($mine ? $v->getPlayerB() : $v->getPlayerA())];
        }

        return $alerts;
    }

    /** Premier bloc du programme, sans ce qu'il contient (une boucle donne seulement « répéter n fois »). */
    public static function firstBlock(array $program): array
    {
        return array_diff_key($program[0] ?? [], ['body' => true, 'then' => true, 'other' => true]);
    }

    private function title(Level $level, string $locale): string
    {
        return (string) ($level->localizedContent($locale)['name'] ?? $level->getSlug());
    }
}
