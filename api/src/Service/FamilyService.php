<?php

namespace App\Service;

use App\Entity\Family;
use App\Entity\FamilyMember;
use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\PuzzleRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Espace parents. L'enfant entre lui-même le code de son parent, voit qui le suit et peut partir.
 * Gratuit : un enfant, l'essentiel. Offre Famille : quatre enfants et le détail (semaine, compétences, conseils).
 */
final class FamilyService
{
    private const MAX_FREE = 1;
    private const MAX_FAMILY = 4;
    private const DAYS = 7;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly EntitlementService $rights,
        private readonly GameClock $clock,
        private readonly GameCatalog $catalog,
        private readonly ReviewService $review,
        private readonly XpService $xp,
    ) {}

    public function overview(User $me, string $locale): array
    {
        $detailed = \in_array('family', $this->rights->own($me), true);
        $family = $this->family($me);
        $children = [];
        if (!$me->isGuest()) {
            $self = $this->child($me, $detailed, $locale);
            // Beaucoup de familles jouent sur le compte du parent
            if ($self['missions'] > 0) {
                $children[] = ['id' => 0, 'name' => $me->getDisplayName()] + $self;
            }
            foreach ($family ? $this->members($family) : [] as $m) {
                $children[] = ['id' => $m->getId(), 'name' => $m->getAlias()] + $this->child($m->getUser(), $detailed, $locale);
            }
        }

        return [
            'detailed' => $detailed,
            'max' => $detailed ? self::MAX_FAMILY : self::MAX_FREE,
            'maxFamily' => self::MAX_FAMILY,
            'code' => $family?->getCode(),
            'children' => $children,
            'followedBy' => array_map(static fn (FamilyMember $m) => ['id' => $m->getId(), 'name' => $m->getFamily()->getOwner()->getDisplayName(), 'alias' => $m->getAlias()], $this->em->getRepository(FamilyMember::class)->findBy(['user' => $me])),
        ];
    }

    /** Crée le code au premier besoin, ou le change : l'ancien ne marche plus, les enfants déjà là restent. */
    public function newCode(User $me): void
    {
        if ($me->isGuest()) {
            throw new ApiException(403, 'parent_account_needed', 'error.parent_account_needed');
        }
        $code = PuzzleRepository::newCode(8);
        $family = $this->family($me);
        if ($family === null) {
            $this->em->persist(new Family($me, $code));
            $this->em->flush();
        } else {
            $this->em->getConnection()->executeStatement('UPDATE family SET code = ? WHERE id = ?', [$code, $family->getId()]);
            $this->em->refresh($family);
        }
    }

    public function join(User $me, string $code, string $alias): void
    {
        $family = $this->em->getRepository(Family::class)->findOneBy(['code' => strtoupper(trim($code))]);
        if ($family === null || $family->getOwner() === $me) {
            throw new ApiException(404, 'family_gone', 'error.family_gone');
        }
        $this->em->wrapInTransaction(function () use ($family, $me, $alias): void {
            // Deux enfants ne prennent pas la dernière place en même temps
            $this->em->getConnection()->fetchOne('SELECT id FROM family WHERE id = ? FOR UPDATE', [$family->getId()]);
            $members = $this->members($family);
            foreach ($members as $m) {
                if ($m->getUser() === $me) {
                    return;
                }
            }
            $max = \in_array('family', $this->rights->own($family->getOwner()), true) ? self::MAX_FAMILY : self::MAX_FREE;
            if (\count($members) >= $max) {
                throw new ApiException(409, 'family_full', 'error.family_full');
            }
            $this->em->persist(new FamilyMember($family, $me, $alias));
        });
    }

    /** Le parent retire un enfant, ou l'enfant s'en va. */
    public function remove(User $me, int $id): void
    {
        $m = $this->em->find(FamilyMember::class, $id);
        if ($m === null || ($m->getUser() !== $me && $m->getFamily()->getOwner() !== $me)) {
            throw new ApiException(404, 'not_found', 'error.not_found');
        }
        $this->em->remove($m);
        $this->em->flush();
    }

    private function child(User $child, bool $detailed, string $locale): array
    {
        $db = $this->em->getConnection();
        $sum = $db->fetchAssociative('SELECT COUNT(*) AS missions, COALESCE(SUM(stars), 0) AS stars FROM level_progress WHERE user_id = ?', [$child->getId()]);

        return [
            'avatar' => $child->getAvatar(),
            'missions' => (int) $sum['missions'],
            'missionsTotal' => (int) $db->fetchOne('SELECT COUNT(*) FROM level'),
            'stars' => (int) $sum['stars'],
            'level' => $this->xp->playerLevel($this->xp->total($child)),
            'lastDay' => $db->fetchOne('SELECT MAX(day) FROM player_activity WHERE user_id = ?', [$child->getId()]) ?: null,
            'detail' => $detailed ? $this->detail($child, $locale) : null,
        ];
    }

    private function detail(User $child, string $locale): array
    {
        $db = $this->em->getConnection();
        $from = $this->clock->today()->modify('-'.(self::DAYS - 1).' days');
        $active = $db->fetchFirstColumn('SELECT DISTINCT day FROM player_activity WHERE user_id = ? AND day >= ?', [$child->getId(), $from->format('Y-m-d')]);
        $days = [];
        for ($i = 0; $i < self::DAYS; ++$i) {
            $day = $from->modify("+$i days")->format('Y-m-d');
            $days[] = ['day' => $day, 'played' => \in_array($day, $active, true)];
        }
        $done = $db->fetchAllKeyValue('SELECT l.track, COUNT(*) FROM level_progress p JOIN level l ON l.id = p.level_id WHERE p.user_id = ? GROUP BY l.track', [$child->getId()]);
        $total = $db->fetchAllKeyValue('SELECT track, COUNT(*) FROM level GROUP BY track');
        $worlds = [];
        foreach ($this->catalog->get('worlds')['worlds'] as $w) {
            if (isset($done[$w['id']], $total[$w['id']])) {
                $worlds[] = ['id' => $w['id'], 'name' => GameCatalog::texts($w, $locale)['name'], 'color' => $w['color'], 'done' => (int) $done[$w['id']], 'total' => (int) $total[$w['id']]];
            }
        }
        $skills = array_keys(array_filter(BadgeService::BADGES, static fn (array $b) => $b['kind'] === 'skill'));

        return [
            'days' => $days,
            'newMissions' => (int) $db->fetchOne('SELECT COUNT(*) FROM level_progress WHERE user_id = ? AND first_completed_at >= ?', [$child->getId(), $this->clock->startOf($from)->format('Y-m-d H:i:s')]),
            'worlds' => $worlds,
            'skills' => array_values(array_intersect($skills, $db->fetchFirstColumn('SELECT badge FROM user_badge WHERE user_id = ?', [$child->getId()]))),
            'skillsTotal' => \count($skills),
            'review' => array_map(static fn (array $i) => ['level' => $i['level'], 'skill' => $i['skill'], 'reasons' => $i['reasons']], $this->review->forUser($child)['items']),
            'lastMission' => $db->fetchOne('SELECT l.slug FROM level_progress p JOIN level l ON l.id = p.level_id WHERE p.user_id = ? ORDER BY p.first_completed_at DESC, p.id DESC LIMIT 1', [$child->getId()]) ?: null,
        ];
    }

    private function family(User $owner): ?Family
    {
        return $this->em->getRepository(Family::class)->findOneBy(['owner' => $owner]);
    }

    /** @return FamilyMember[] */
    private function members(Family $family): array
    {
        return $this->em->getRepository(FamilyMember::class)->findBy(['family' => $family], ['id' => 'ASC']);
    }
}
