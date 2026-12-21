<?php

namespace App\Service;

use App\Entity\MailToken;
use App\Entity\User;
use App\Repository\MailTokenRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * E-mails utiles au compte, sans consentement à demander : confirmer l'adresse, mot de passe oublié, alertes.
 * Langue : celle de la requête (en-tête Accept-Language du jeu). Les liens pointent vers APP_PUBLIC_URL (MailSender),
 * jamais vers une adresse tirée de la requête (un lien de réinitialisation pourrait sinon mener ailleurs).
 */
final class AccountMail
{
    private const VERIFY_TTL = '+3 days';
    private const RESET_TTL = '+1 hour';

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly MailTokenRepository $tokens,
        private readonly UserRepository $users,
        private readonly UserPasswordHasherInterface $hasher,
        private readonly EventLog $events,
        private readonly MailSender $sender,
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
        return $this->sender->link($screen.($token !== '' ? '/'.$token : ''));
    }

    /** Un e-mail qui ne part pas ne doit jamais faire échouer l'inscription ou la suppression : il est noté dans le journal. */
    private function send(string $to, string $kind, array $params, ?string $link): void
    {
        $this->sender->send($to, $kind, $params, $link);
    }
}
