<?php

namespace App\Service;

use App\Entity\Level;
use App\Entity\PlayerAlertSetting;
use App\Entity\User;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Prévient l'admin par e-mail : un joueur s'inscrit (`adminJoined`), un invité réussit une mission (`adminPlaying`, une fois par jour et par invité).
 * Le bouton du second e-mail laisse dans le jeu un message qui propose de créer un compte : un invité n'a pas d'adresse où lui écrire.
 * Les e-mails partent après la réponse : le joueur n'attend jamais, et une panne ne le gêne pas.
 */
final class PlayerAlerts implements EventSubscriberInterface
{
    /** L'offre gratuite de Brevo (300 par jour) sert d'abord aux joueurs. */
    public const PER_DAY = 40;
    private const LINK_TTL = '+7 days';

    /** @var list<array{0: string, 1: int, 2: ?Level}> */
    private array $waiting = [];

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserRepository $users,
        private readonly MailSender $sender,
        private readonly LoggerInterface $logger,
        #[Autowire('%kernel.secret%')] private readonly string $secret,
    ) {}

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::TERMINATE => 'flush'];
    }

    public function joined(User $user): void
    {
        $this->waiting[] = ['adminJoined', (int) $user->getId(), null];
    }

    public function played(User $user, Level $level): void
    {
        if ($user->isGuest() && !$user->isAdmin()) {
            $this->waiting[] = ['adminPlaying', (int) $user->getId(), $level];
        }
    }

    public function flush(): void
    {
        $waiting = $this->waiting;
        $this->waiting = [];
        foreach ($waiting as [$kind, $id, $level]) {
            try {
                $this->alert($kind, $id, $level);
            } catch (\Throwable $e) {
                $this->logger->error('Alerte « {kind} » non envoyée : {error}', ['kind' => $kind, 'error' => $e->getMessage()]);
            }
        }
    }

    public function setting(): PlayerAlertSetting
    {
        return $this->em->find(PlayerAlertSetting::class, PlayerAlertSetting::ID) ?? new PlayerAlertSetting();
    }

    public function test(): bool
    {
        $s = $this->setting();

        return $s->getEmail() !== null && $this->sender->send($s->getEmail(), 'adminTest', [], null, $s->getLocale(), hero: 'hello');
    }

    private function alert(string $kind, int $id, ?Level $level): void
    {
        $s = $this->setting();
        if ($s->getEmail() === null || !($kind === 'adminJoined' ? $s->isOnRegister() : $s->isOnPlay())) {
            return;
        }
        $user = $this->users->find($id);
        if ($user === null) {
            return;
        }
        $db = $this->em->getConnection();
        $today = new \DateTimeImmutable('today');
        $day = $today->format('Y-m-d');
        if ($kind === 'adminPlaying') {
            $db->executeStatement('INSERT IGNORE INTO player_nudge (user_id) VALUES (?)', [$id]);
            if (!$db->executeStatement('UPDATE player_nudge SET alerted_on = :d WHERE user_id = :u AND (alerted_on IS NULL OR alerted_on <> :d)', ['d' => $day, 'u' => $id])) {
                return;
            }
        }
        // sent_count est calculé avant sent_day : l'ordre compte
        if (!$db->executeStatement('UPDATE player_alert_setting SET sent_count = IF(sent_day = :d, sent_count + 1, 1), sent_day = :d WHERE id = 1 AND (sent_day IS NULL OR sent_day <> :d OR sent_count < :max)', ['d' => $day, 'max' => self::PER_DAY])) {
            return;
        }

        $lang = $s->getLocale();
        [$missions, $stars] = $this->score($id);
        $since = $db->fetchOne('SELECT MIN(created_at) FROM game_event WHERE user_id = ? AND created_at >= ?', [$id, $today->format('Y-m-d H:i:s')]) ?: 'now';
        $texts = $level?->getContent()['i18n'] ?? [];
        $params = [
            '%name%' => $user->getDisplayName(),
            '%mission%' => $texts[$lang]['name'] ?? $texts['fr']['name'] ?? '…',
            '%time%' => (new \DateTimeImmutable($since))->setTimezone(new \DateTimeZone('Europe/Paris'))->format('H:i'),
        ];
        $this->sender->send(
            $s->getEmail(), $kind, $params, $kind === 'adminPlaying' ? $this->sender->link('nudge/'.$this->token($user)) : null, $lang,
            hero: $kind === 'adminPlaying' ? 'go-tutorial' : 'win-tutorial',
            blocks: [['stats', [[$missions, $this->sender->text('mail.admin.missions', $lang), '#5FD3FF'], [$stars, $this->sender->text('mail.admin.stars', $lang), '#FFD25E']]]],
        );
    }

    /** @return array{0: int, 1: int} missions réussies et étoiles de l'aventure */
    private function score(int $id): array
    {
        return array_map(intval(...), $this->em->getConnection()->fetchNumeric('SELECT COUNT(*), COALESCE(SUM(stars), 0) FROM level_progress WHERE user_id = ?', [$id]) ?: [0, 0]);
    }

    private function token(User $user): string
    {
        $body = $user->getUserIdentifier().'.'.(new \DateTimeImmutable(self::LINK_TTL))->getTimestamp();

        return $body.'.'.$this->signature($body);
    }

    private function signature(string $body): string
    {
        return substr(hash_hmac('sha256', 'player-nudge:'.$body, $this->secret), 0, 32);
    }

    /**
     * Bouton de l'e-mail, sans connexion : le lien signé ne permet que cela.
     *
     * @return array{status: string, name: ?string}|null null : lien faux ou périmé. `sent`, `already` (un par jour), `registered` ou `gone` (partie supprimée)
     */
    public function ask(string $token): ?array
    {
        [$id, $end, $sig] = array_pad(explode('.', $token, 3), 3, '');
        if (!ctype_digit($end) || !hash_equals($this->signature("$id.$end"), $sig) || (int) $end < time()) {
            return null;
        }
        $user = $this->users->findOneByIdentifier($id);
        if ($user === null) {
            return ['status' => 'gone', 'name' => null];
        }
        if (!$user->isGuest()) {
            return ['status' => 'registered', 'name' => $user->getDisplayName()];
        }
        $db = $this->em->getConnection();
        $db->executeStatement('INSERT IGNORE INTO player_nudge (user_id) VALUES (?)', [$user->getId()]);
        $sent = $db->executeStatement('UPDATE player_nudge SET asked_at = ?, seen_at = NULL WHERE user_id = ? AND (asked_at IS NULL OR asked_at < ?)', [
            (new \DateTimeImmutable())->format('Y-m-d H:i:s'), $user->getId(), (new \DateTimeImmutable('today'))->format('Y-m-d H:i:s'),
        ]);

        return ['status' => $sent ? 'sent' : 'already', 'name' => $user->getDisplayName()];
    }

    /** @return array{missions: int, stars: int}|null message à montrer au joueur, avec ce qu'il a à garder */
    public function pending(User $user): ?array
    {
        if (!$user->isGuest() || !$this->em->getConnection()->fetchOne('SELECT 1 FROM player_nudge WHERE user_id = ? AND asked_at IS NOT NULL AND seen_at IS NULL', [$user->getId()])) {
            return null;
        }
        [$missions, $stars] = $this->score((int) $user->getId());

        return ['missions' => $missions, 'stars' => $stars];
    }

    public function seen(User $user): void
    {
        $this->em->getConnection()->executeStatement('UPDATE player_nudge SET seen_at = ? WHERE user_id = ? AND seen_at IS NULL', [(new \DateTimeImmutable())->format('Y-m-d H:i:s'), $user->getId()]);
    }
}
