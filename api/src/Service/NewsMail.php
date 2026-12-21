<?php

namespace App\Service;

use App\Entity\Level;
use App\Entity\User;
use App\Repository\LevelProgressRepository;
use App\Repository\LevelRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * E-mails d'animation, seulement aux joueurs qui ont coché la case (`user.news_opt_in_at`) :
 * - « Bravo » : un monde terminé depuis l'accord, dans les 7 derniers jours ;
 * - rappels après 3, 7 puis 21 jours sans visite, avec la prochaine mission et sa première astuce (jamais la solution), puis plus rien.
 * Au plus 2 par semaine et par joueur, un seul par passage. Lancé toutes les heures par `app:mail:send`.
 */
final class NewsMail
{
    public const REMINDER_DAYS = [3, 7, 21];
    private const PER_WEEK = 2;

    /** @var array<string, Level[]> */
    private array $tracks = [];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserRepository $users,
        private readonly LevelRepository $levels,
        private readonly LevelProgressRepository $progress,
        private readonly GameCatalog $catalog,
        private readonly MailSender $sender,
        private readonly TranslatorInterface $translator,
        #[Autowire('%kernel.secret%')] private readonly string $secret,
    ) {}

    /** @return array<string, int> e-mails envoyés, par type */
    public function sendDue(\DateTimeImmutable $now): array
    {
        $db = $this->em->getConnection();
        $sent = [];
        $ids = $db->fetchFirstColumn('SELECT id FROM user WHERE news_opt_in_at IS NOT NULL AND email IS NOT NULL AND guest = 0');
        foreach ($ids as $id) {
            $user = $this->users->find($id);
            $recent = (int) $db->fetchOne('SELECT COUNT(*) FROM mail_log WHERE user_id = ? AND sent_at > ?', [$id, $now->modify('-7 days')->format('Y-m-d H:i:s')]);
            if ($user === null || $recent >= self::PER_WEEK) {
                continue;
            }
            $mail = $this->due($user, $now);
            if ($mail !== null && $this->deliver($user, $now, ...$mail)) {
                $sent[$mail[0]] = ($sent[$mail[0]] ?? 0) + 1;
            }
            $this->em->clear();
        }

        return $sent;
    }

    /** Lien de désinscription en un clic, sans connexion : identifiant du joueur signé avec le secret de l'application. */
    public function unsubscribeToken(User $user): string
    {
        $id = $user->getUserIdentifier();

        return $id.'.'.substr(hash_hmac('sha256', 'news-unsubscribe:'.$id, $this->secret), 0, 32);
    }

    public function unsubscribe(string $token): bool
    {
        [$id, $sig] = array_pad(explode('.', $token, 2), 2, '');
        if ($sig === '' || !hash_equals(substr(hash_hmac('sha256', 'news-unsubscribe:'.$id, $this->secret), 0, 32), $sig)) {
            return false;
        }
        $user = $this->users->findOneByIdentifier($id);
        if ($user !== null) {
            $user->setNewsOptIn(false);
            $this->em->flush();
        }

        return true;
    }

    /** @return array{0: string, 1: string, 2: array<string, string>, 3: string, 4: string[]}|null type, référence, paramètres, écran, lignes ajoutées */
    private function due(User $user, \DateTimeImmutable $now): ?array
    {
        $lang = $user->getLocale() ?? 'fr';
        $done = [];
        foreach ($this->progress->findForUser($user) as $p) {
            $done[$p->getLevel()->getId()] = $p->getFirstCompletedAt();
        }
        $since = max($user->getNewsOptInAt(), $now->modify('-7 days'));
        $next = null;
        foreach ($this->catalog->get('worlds')['worlds'] as $world) {
            $track = $this->tracks[$world['id']] ??= $this->levels->findTrack($world['id']);
            $last = end($track);
            if (!$last) {
                continue;
            }
            $name = $world['i18n'][$lang]['name'] ?? $world['i18n']['fr']['name'];
            $finished = $done[$last->getId()] ?? null;
            if ($finished !== null && $finished >= $since && !$this->logged($user, 'world', $world['id'])) {
                return ['world', $world['id'], ['%world%' => $name], 'map', []];
            }
            if ($next === null && $finished === null) {
                foreach ($track as $level) {
                    if (!isset($done[$level->getId()])) {
                        $next = $level;
                        break;
                    }
                }
            }
        }
        if ($next === null) {
            return null;
        }
        $seen = $user->getLastSeenAt() ?? $user->getRegisteredAt() ?? $now;
        $days = (int) floor(($now->getTimestamp() - $seen->getTimestamp()) / 86400);
        $step = \count(array_filter(self::REMINDER_DAYS, static fn (int $d) => $days >= $d));
        if ($step === 0) {
            return null;
        }
        $text = $next->getContent()['i18n'][$lang] ?? $next->getContent()['i18n']['fr'];
        $hint = $text['hints'][0] ?? null;

        return ["reminder$step", $seen->format('Y-m-d'), ['%mission%' => $text['name']], 'play/'.$next->getSlug(),
            $hint ? [$this->translator->trans('mail.hint', ['%hint%' => $hint], null, $lang)] : []];
    }

    private function logged(User $user, string $kind, string $ref): bool
    {
        return (bool) $this->em->getConnection()->fetchOne('SELECT 1 FROM mail_log WHERE user_id = ? AND kind = ? AND ref = ?', [$user->getId(), $kind, $ref]);
    }

    /** Noté avant l'envoi (deux passages en même temps n'envoient pas deux fois), retiré si l'envoi échoue. */
    private function deliver(User $user, \DateTimeImmutable $now, string $kind, string $ref, array $params, string $screen, array $extra): bool
    {
        $db = $this->em->getConnection();
        if ($db->executeStatement('INSERT IGNORE INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, ?, ?, ?)', [$user->getId(), $kind, $ref, $now->format('Y-m-d H:i:s')]) === 0) {
            return false;
        }
        $token = $this->unsubscribeToken($user);
        $ok = $this->sender->send(
            (string) $user->getEmail(), $kind, $params + ['%name%' => $user->getDisplayName()], $this->sender->link($screen, $kind),
            $user->getLocale() ?? 'fr', $this->sender->link('unsubscribe/'.$token), $this->sender->apiUrl('/mail/unsubscribe?token='.rawurlencode($token)), $extra,
        );
        if (!$ok) {
            $db->executeStatement('DELETE FROM mail_log WHERE user_id = ? AND kind = ? AND ref = ?', [$user->getId(), $kind, $ref]);
        }

        return $ok;
    }
}
