<?php

namespace App\Service;

use App\Entity\MailToken;
use App\Entity\User;
use App\Repository\MailTokenRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * E-mails utiles au compte, sans consentement à demander : confirmer l'adresse, mot de passe oublié, alertes.
 * Langue : celle de la requête (en-tête Accept-Language du jeu). Les liens pointent vers APP_PUBLIC_URL,
 * jamais vers une adresse tirée de la requête (un lien de réinitialisation pourrait sinon mener ailleurs).
 */
final class AccountMail
{
    private const VERIFY_TTL = '+3 days';
    private const RESET_TTL = '+1 hour';

    public function __construct(
        private readonly MailerInterface $mailer,
        private readonly EntityManagerInterface $em,
        private readonly MailTokenRepository $tokens,
        private readonly UserRepository $users,
        private readonly UserPasswordHasherInterface $hasher,
        private readonly TranslatorInterface $translator,
        private readonly EventLog $events,
        private readonly LoggerInterface $logger,
        #[Autowire('%env(APP_PUBLIC_URL)%')] private readonly string $publicUrl,
    ) {}

    public function sendVerification(User $user): void
    {
        if ($user->getEmail() === null || $user->isEmailVerified()) {
            return;
        }
        $link = $this->link('verify', $this->issue($user, MailToken::VERIFY, self::VERIFY_TTL));
        $this->send($user->getEmail(), 'verify', ['%name%' => $user->getDisplayName()], $link);
    }

    /** Toujours silencieux : la réponse ne doit pas dire si un compte existe avec cette adresse. */
    public function requestReset(string $email): void
    {
        $user = $this->users->findOneByEmail($email);
        if ($user === null || $user->isGuest() || $user->getEmail() === null) {
            return;
        }
        $link = $this->link('reset', $this->issue($user, MailToken::RESET, self::RESET_TTL));
        $this->send($user->getEmail(), 'reset', ['%name%' => $user->getDisplayName()], $link);
    }

    public function verify(string $token): ?User
    {
        $found = $this->consume($token, MailToken::VERIFY);
        if ($found === null) {
            return null;
        }
        $found->markEmailVerified();
        $this->em->flush();
        $this->events->log('email_verified', $found);

        return $found;
    }

    /** Nouveau mot de passe : toutes les sessions sont fermées (un voleur éventuel aussi), et le joueur est prévenu. */
    public function resetPassword(string $token, string $password): ?User
    {
        $user = $this->consume($token, MailToken::RESET);
        if ($user === null) {
            return null;
        }
        $user->changePassword($this->hasher->hashPassword($user, $password));
        // Le lien est arrivé dans sa boîte : l'adresse est la sienne
        $user->markEmailVerified();
        $this->em->flush();
        $this->em->getConnection()->executeStatement('DELETE FROM auth_session WHERE user_id = ?', [$user->getId()]);
        $this->tokens->expireFor($user, MailToken::RESET);
        $this->events->log('password_reset', $user);
        $this->send((string) $user->getEmail(), 'changed', ['%name%' => $user->getDisplayName()], $this->link('forgot'));

        return $user;
    }

    /** Après la suppression : le compte n'existe plus, on n'a gardé que l'adresse et le pseudo pour ce message. */
    public function sendAccountDeleted(string $email, string $name): void
    {
        $this->send($email, 'deleted', ['%name%' => $name], null);
    }

    private function issue(User $user, string $kind, string $ttl): string
    {
        $this->tokens->expireFor($user, $kind);
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $this->em->persist(new MailToken($user, $kind, hash('sha256', $token), new \DateTimeImmutable($ttl)));
        $this->em->flush();

        return $token;
    }

    private function consume(string $token, string $kind): ?User
    {
        $found = $token === '' ? null : $this->tokens->findOneByToken($token, $kind);
        if ($found === null || !$found->isUsable()) {
            return null;
        }
        $found->markUsed();
        $this->em->flush();

        return $found->getUser();
    }

    private function link(string $screen, string $token = ''): string
    {
        return rtrim($this->publicUrl, '/').'/#'.$screen.($token !== '' ? '/'.$token : '');
    }

    /** Un e-mail qui ne part pas ne doit jamais faire échouer l'inscription ou la suppression : on le note. */
    private function send(string $to, string $kind, array $params, ?string $link): void
    {
        $t = fn (string $key) => $this->translator->trans("mail.$kind.$key", $params);
        $lines = array_values(array_filter(array_map(trim(...), explode("\n", $t('body')))));
        $email = (new Email())
            ->to(new Address($to))
            ->subject($t('subject'))
            ->text(implode("\n\n", [...$lines, ...($link ? [$t('button').' : '.$link] : []), $this->translator->trans('mail.footer')]))
            ->html($this->html($t('title'), $lines, $link ? $t('button') : null, $link));
        try {
            $this->mailer->send($email);
        } catch (TransportExceptionInterface $e) {
            $this->logger->error('E-mail « {kind} » non envoyé : {error}', ['kind' => $kind, 'error' => $e->getMessage()]);
        }
    }

    /** Mise en page simple, lisible partout (styles en ligne, aucune image distante ni pixel de suivi). */
    private function html(string $title, array $lines, ?string $button, ?string $link): string
    {
        $e = static fn (string $s) => htmlspecialchars($s, \ENT_QUOTES);
        $text = implode('', array_map(static fn (string $l) => '<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#E6E2FF">'.$e($l).'</p>', $lines));
        $cta = $button && $link
            ? '<p style="margin:22px 0 8px;text-align:center"><a href="'.$e($link).'" style="display:inline-block;background:#B6F36B;color:#14240A;font-weight:700;font-size:17px;text-decoration:none;padding:14px 26px;border-radius:14px">'.$e($button).'</a></p>'
              .'<p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#9D95D2;word-break:break-all">'.$e($this->translator->trans('mail.copy')).'<br>'.$e($link).'</p>'
            : '';

        return '<!doctype html><html><body style="margin:0;padding:24px 12px;background:#0F0D2E;font-family:Arial,Helvetica,sans-serif">'
            .'<div style="max-width:520px;margin:0 auto;background:#1A1744;border:2px solid #3A3577;border-radius:22px;padding:28px 24px">'
            .'<p style="margin:0 0 6px;font-size:14px;font-weight:700;letter-spacing:.08em;color:#B6F36B">BIP·CODE</p>'
            .'<h1 style="margin:0 0 18px;font-size:22px;color:#FFFFFF">'.$e($title).'</h1>'.$text.$cta
            .'</div><p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#8F87CC;text-align:center">'.$e($this->translator->trans('mail.footer')).'</p>'
            .'</body></html>';
    }
}
