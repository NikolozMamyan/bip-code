<?php

namespace App\Service;

use App\Entity\User;
use App\Exception\ApiException;
use App\Repository\AuthSessionRepository;
use App\Repository\LevelProgressRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Contracts\Translation\TranslatorInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * Cycle de vie des comptes, façon jeux mobiles :
 * invité immédiat → inscription qui conserve la progression → fusion si l'invité se connecte à un compte existant.
 */
final class AccountService
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserRepository $users,
        private readonly LevelProgressRepository $progress,
        private readonly AuthSessionRepository $sessions,
        private readonly UserPasswordHasherInterface $hasher,
        private readonly TranslatorInterface $translator,
        private readonly EventLog $events,
        private readonly CrystalService $crystals,
        private readonly PaymentService $payments,
    ) {}

    public function createGuest(): User
    {
        $user = new User($this->translator->trans('guest.name', ['%number%' => sprintf('%04d', random_int(0, 9999))]));
        $this->em->persist($user);
        $this->em->flush();
        $this->events->log('guest_created', $user);

        return $user;
    }

    /** Inscrit un nouvel utilisateur, ou transforme l'invité courant en compte (même id, même progression). */
    public function register(?User $guest, string $email, string $password, string $displayName): User
    {
        if ($this->users->findOneByEmail($email) !== null) {
            throw new ApiException(409, 'email_taken', 'error.email_taken', [
                ['field' => 'email', 'message' => 'error.email_taken_field'],
            ]);
        }
        $user = $guest ?? new User($displayName);
        $user->register($email, $this->hasher->hashPassword($user, $password), trim($displayName));
        $this->em->persist($user);
        $this->em->flush();
        $this->events->log('account_created', $user, null, null, $guest ? 'from_guest' : 'direct');

        return $user;
    }

    /** Rattache le joueur à celui qui l'a invité (une seule fois, jamais à lui-même). Code inconnu : ignoré. */
    public function applyInvite(User $user, ?string $code): void
    {
        if ($code === null || $code === '' || $user->getInvitedBy() !== null) {
            return;
        }
        $inviter = $this->users->findOneBy(['inviteCode' => strtoupper(trim($code))]);
        if ($inviter === null || $inviter === $user) {
            return;
        }
        $user->setInvitedBy($inviter);
        $this->em->flush();
    }

    /** Code d'invitation du joueur, créé au premier appel (sans 0/O/1/I pour être facile à recopier). */
    public function inviteCode(User $user): string
    {
        if ($user->getInviteCode() === null) {
            $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            do {
                $code = '';
                for ($i = 0; $i < 6; ++$i) {
                    $code .= $alphabet[random_int(0, \strlen($alphabet) - 1)];
                }
            } while ($this->users->findOneBy(['inviteCode' => $code]) !== null);
            $user->setInviteCode($code);
            $this->em->flush();
        }

        return $user->getInviteCode();
    }

    public function checkCredentials(string $email, string $password): ?User
    {
        $user = $this->users->findOneByEmail($email);
        if ($user === null || $user->isGuest() || !$this->hasher->isPasswordValid($user, $password)) {
            return null;
        }

        return $user;
    }

    public function isPasswordValid(User $user, string $password): bool
    {
        return $this->hasher->isPasswordValid($user, $password);
    }

    /**
     * Ajoute la progression d'un invité à un compte (on garde le meilleur résultat par niveau),
     * puis supprime l'invité et ses sessions. Retourne le nombre de niveaux importés ou améliorés.
     */
    public function mergeGuestInto(User $guest, User $account): int
    {
        if (!$guest->isGuest() || $guest === $account) {
            return 0;
        }

        return $this->em->wrapInTransaction(fn () => $this->merge($guest, $account));
    }

    /** Tables rattachées à un joueur : les lignes en double (même récompense, même badge, même jour…) restent à l'invité et partent avec lui. */
    private const OWNED = [
        ['xp_event', 'user_id'], ['user_badge', 'user_id'], ['player_activity', 'user_id'], ['puzzle_result', 'user_id'],
        ['survival_run', 'user_id'], ['game_event', 'user_id'], ['visit', 'user_id'], ['puzzle', 'owner_id'],
        ['duel', 'owner_id'], ['duel_player', 'user_id'], ['friendship', 'requester_id'], ['friendship', 'addressee_id'], ['puzzle_report', 'user_id'],
        ['ship_layout', 'user_id'], ['shop_purchase', 'user_id'], ['project', 'user_id'], ['certificate_share', 'user_id'], ['portfolio', 'user_id'], ['puzzle_collection', 'owner_id'], ['contest_entry', 'user_id'], ['premium_interest', 'user_id'], ['entitlement', 'user_id'], ['family_member', 'user_id'], ['class_student', 'user_id'], ['mail_log', 'user_id'], ['versus', 'player_a_id'], ['versus', 'player_b_id'], ['help_request', 'asker_id'], ['help_request', 'helper_id'],
    ];

    private function merge(User $guest, User $account): int
    {
        $db = $this->em->getConnection();
        $ids = ['a' => $account->getId(), 'g' => $guest->getId()];
        // Puzzle joué par les deux : on garde le meilleur score avant de déplacer le reste
        $db->executeStatement(<<<'SQL'
            UPDATE puzzle_result mine JOIN puzzle_result theirs ON theirs.puzzle_id = mine.puzzle_id AND theirs.user_id = :g
            SET mine.ranked_blocks = IF(theirs.ranked_blocks IS NULL OR mine.solutions_seen, mine.ranked_blocks, theirs.ranked_blocks), mine.ranked_cost = IF(theirs.ranked_blocks IS NULL OR mine.solutions_seen, mine.ranked_cost, theirs.ranked_cost),
                mine.program = theirs.program, mine.stars = theirs.stars, mine.cost = theirs.cost, mine.blocks = theirs.blocks
            WHERE mine.user_id = :a AND (theirs.blocks < mine.blocks OR (theirs.blocks = mine.blocks AND theirs.cost < mine.cost))
            SQL, $ids);
        foreach (self::OWNED as [$table, $column]) {
            $db->executeStatement("UPDATE IGNORE $table SET $column = :a WHERE $column = :g", $ids);
        }
        $this->crystals->forgiveDebt($account);
        // L'enfant invité s'est connecté au compte de son propre parent
        $db->executeStatement('DELETE m FROM family_member m JOIN family f ON f.id = m.family_id WHERE f.owner_id = m.user_id AND m.user_id = ?', [$account->getId()]);
        // L'invité et le compte étaient amis, ou avaient un ami commun dans les deux sens
        $db->executeStatement('DELETE FROM friendship WHERE requester_id = addressee_id');
        $db->executeStatement('DELETE f FROM friendship f JOIN friendship g ON g.requester_id = f.addressee_id AND g.addressee_id = f.requester_id WHERE f.requester_id = :a AND (g.accepted > f.accepted OR (g.accepted = f.accepted AND g.id < f.id))', ['a' => $account->getId()]);
        $db->executeStatement('DELETE f FROM friendship f JOIN friendship g ON g.requester_id = f.addressee_id AND g.addressee_id = f.requester_id WHERE f.addressee_id = :a AND (g.accepted > f.accepted OR (g.accepted = f.accepted AND g.id < f.id))', ['a' => $account->getId()]);
        // Une seule série Survie en cours
        $db->executeStatement('UPDATE survival_run r JOIN (SELECT MAX(id) AS id FROM survival_run WHERE user_id = :a AND active = 1) k SET r.active = 0 WHERE r.user_id = :a AND r.active = 1 AND r.id <> k.id', ['a' => $account->getId()]);

        $existing = [];
        foreach ($this->progress->findForUser($account) as $p) {
            $existing[$p->getLevel()->getId()] = $p;
        }
        $merged = 0;
        foreach ($this->progress->findForUser($guest) as $p) {
            $target = $existing[$p->getLevel()->getId()] ?? null;
            if ($target === null) {
                $p->setUser($account);
                ++$merged;
            } else {
                if ($p->getStars() > $target->getStars()) {
                    ++$merged;
                }
                $target->absorb($p);
                $this->em->remove($p);
            }
        }
        if ($guest->getTutorialCompletedAt() !== null) {
            $account->markTutorialCompleted();
        }
        foreach ($this->sessions->findBy(['user' => $guest]) as $session) {
            $this->em->remove($session);
        }
        // Les invitations suivent le joueur dans son compte
        $account->setInvitedBy($account->getInvitedBy() ?? ($guest->getInvitedBy() !== $account ? $guest->getInvitedBy() : null));
        $this->em->createQuery('UPDATE App\Entity\User u SET u.invitedBy = :a WHERE u.invitedBy = :g AND u != :a')
            ->setParameters(['a' => $account, 'g' => $guest])->execute();
        $this->em->remove($guest);
        $this->em->flush();

        return $merged;
    }

    public function delete(User $user): void
    {
        $this->payments->cancelAll($user);
        // Une classe suivie à plusieurs reste à ses autres enseignants ; sinon elle part avec le compte
        $db = $this->em->getConnection();
        $db->executeStatement(<<<'SQL'
            UPDATE classroom c JOIN (
                SELECT t.classroom_id, MIN(t.user_id) AS user_id FROM class_teacher t JOIN classroom k ON k.id = t.classroom_id
                JOIN school_teacher s ON s.user_id = t.user_id AND s.school_id = k.school_id GROUP BY t.classroom_id
            ) n ON n.classroom_id = c.id SET c.teacher_id = n.user_id WHERE c.teacher_id = ?
            SQL, [$user->getId()]);
        $db->executeStatement('DELETE t FROM class_teacher t JOIN classroom c ON c.id = t.classroom_id AND c.teacher_id = t.user_id');
        $this->em->remove($user);
        $this->em->flush();
    }
}
