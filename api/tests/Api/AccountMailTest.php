<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;
use Symfony\Component\Mime\Email;

final class AccountMailTest extends ApiTestCase
{
    private function register(string $email = 'lina@example.com'): array
    {
        [$status, $data] = $this->api('POST', '/auth/register', ['email' => $email, 'password' => 'robot-de-test-1', 'displayName' => 'Lina']);
        self::assertSame(201, $status, json_encode($data));

        return $data;
    }

    /** Le seul e-mail parti pendant la dernière requête, et le jeton de son lien. */
    private function sent(string $screen): array
    {
        self::assertEmailCount(1);
        /** @var Email $email */
        $email = self::getMailerMessage();
        self::assertSame(1, preg_match("~https://playbipcode\\.com/#$screen/([A-Za-z0-9_-]{40,})~", (string) $email->getTextBody(), $m), (string) $email->getTextBody());

        return [$email, $m[1]];
    }

    public function testRegistrationSendsALinkThatConfirmsTheAddressOnce(): void
    {
        $data = $this->register();
        self::assertFalse($data['user']['emailVerified']);
        [$email, $token] = $this->sent('verify');
        self::assertSame('lina@example.com', $email->getTo()[0]->getAddress());
        self::assertSame('Confirme ton adresse e-mail', $email->getSubject(), 'en français, la langue du jeu');
        self::assertStringContainsString('Bienvenue, Lina&nbsp;!', (string) $email->getHtmlBody());

        self::assertSame(204, $this->api('POST', '/auth/verify', ['token' => $token])[0]);
        self::assertSame(400, $this->api('POST', '/auth/verify', ['token' => $token])[0], 'une seule fois');
        self::assertTrue($this->api('GET', '/me', token: $data['tokens']['accessToken'])[1]['user']['emailVerified']);
        self::assertSame(409, $this->api('POST', '/me/verify-email', [], $data['tokens']['accessToken'])[0]);
    }

    public function testANewLinkReplacesTheOldOne(): void
    {
        $access = $this->register()['tokens']['accessToken'];
        [, $old] = $this->sent('verify');
        self::assertSame(204, $this->api('POST', '/me/verify-email', [], $access)[0]);
        [, $new] = $this->sent('verify');
        self::assertSame(400, $this->api('POST', '/auth/verify', ['token' => $old])[0]);
        self::assertSame(204, $this->api('POST', '/auth/verify', ['token' => $new])[0]);
    }

    public function testGuestsHaveNoAddressToConfirm(): void
    {
        self::assertSame(409, $this->api('POST', '/me/verify-email', [], $this->guest())[0]);
    }

    public function testForgotPasswordSaysNothingAboutUnknownAddresses(): void
    {
        $this->register();
        self::assertSame(204, $this->api('POST', '/auth/forgot', ['email' => 'personne@example.com'])[0]);
        self::assertEmailCount(0);
        self::assertSame(204, $this->api('POST', '/auth/forgot', ['email' => 'LINA@example.com'])[0]);
        [$email] = $this->sent('reset');
        self::assertSame('Choisis un nouveau mot de passe', $email->getSubject());
    }

    public function testResetChangesThePasswordClosesEverySessionAndWarnsThePlayer(): void
    {
        $access = $this->register()['tokens']['accessToken'];
        $this->api('POST', '/auth/forgot', ['email' => 'lina@example.com']);
        [, $token] = $this->sent('reset');

        self::assertSame(422, $this->api('POST', '/auth/reset', ['token' => $token, 'password' => 'court'])[0]);
        self::assertSame(204, $this->api('POST', '/auth/reset', ['token' => $token, 'password' => 'nouveau-mot-2'])[0]);
        self::assertSame('Ton mot de passe a été changé', self::getMailerMessage()->getSubject());
        self::assertSame(400, $this->api('POST', '/auth/reset', ['token' => $token, 'password' => 'encore-un-3'])[0], 'une seule fois');

        self::assertSame(401, $this->api('GET', '/me', token: $access)[0], 'les appareils sont déconnectés');
        self::assertSame(401, $this->api('POST', '/auth/login', ['email' => 'lina@example.com', 'password' => 'robot-de-test-1'])[0]);
        [$status, $data] = $this->api('POST', '/auth/login', ['email' => 'lina@example.com', 'password' => 'nouveau-mot-2']);
        self::assertSame(200, $status);
        self::assertTrue($data['user']['emailVerified'], 'le lien reçu prouve que l\'adresse est la sienne');
    }

    public function testAnExpiredLinkNoLongerWorks(): void
    {
        $this->register();
        $this->api('POST', '/auth/forgot', ['email' => 'lina@example.com']);
        [, $token] = $this->sent('reset');
        $this->db->executeStatement("UPDATE mail_token SET expires_at = ? WHERE kind = 'reset'", [(new \DateTimeImmutable('-1 minute'))->format('Y-m-d H:i:s')]);
        self::assertSame(400, $this->api('POST', '/auth/reset', ['token' => $token, 'password' => 'nouveau-mot-2'])[0]);
    }

    public function testForgotPasswordIsLimited(): void
    {
        $this->register();
        for ($i = 0; $i < 5; ++$i) {
            self::assertSame(204, $this->api('POST', '/auth/forgot', ['email' => 'lina@example.com'])[0]);
        }
        self::assertSame(429, $this->api('POST', '/auth/forgot', ['email' => 'lina@example.com'])[0]);
    }

    public function testDeletingTheAccountSendsAGoodbye(): void
    {
        $access = $this->register()['tokens']['accessToken'];
        $this->api('DELETE', '/me', ['password' => 'robot-de-test-1'], $access);
        self::assertEmailCount(1);
        $email = self::getMailerMessage();
        self::assertSame('Ton compte Bip·Code a été supprimé', $email->getSubject());
        self::assertSame('lina@example.com', $email->getTo()[0]->getAddress());
    }
}
