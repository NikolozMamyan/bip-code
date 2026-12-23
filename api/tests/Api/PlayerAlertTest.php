<?php

namespace App\Tests\Api;

use App\Service\PlayerAlerts;
use App\Tests\ApiTestCase;
use Symfony\Component\Mime\Email;

final class PlayerAlertTest extends ApiTestCase
{
    private string $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = $this->guest();
        $this->db->executeStatement('UPDATE `user` SET admin = 1');
    }

    private function settings(array $body): array
    {
        return $this->api('PUT', '/admin/player-alerts', $body + ['email' => 'equipe@example.com', 'onRegister' => true, 'onPlay' => true], $this->admin);
    }

    /** Joue une mission et rend le jeton du bouton de l'alerte. */
    private function alertedToken(string $player): string
    {
        $this->win($player, 'tuto-pas', 'move:4');
        self::assertEmailCount(1);
        self::assertSame(1, preg_match('~#nudge/([\w.-]+)~', (string) self::getMailerMessage()->getTextBody(), $m));

        return $m[1];
    }

    private function register(?string $token = null, string $email = 'lina@example.com'): void
    {
        self::assertLessThan(300, $this->api('POST', '/auth/register', ['email' => $email, 'password' => 'robot-de-test-1', 'displayName' => 'Lina'], $token)[0]);
    }

    public function testOnlyAdminsChooseTheAddress(): void
    {
        self::assertSame(403, $this->api('GET', '/admin/player-alerts', token: $this->guest())[0]);
        self::assertSame(422, $this->settings(['email' => 'pas une adresse'])[0]);
        [$status, $data] = $this->settings([]);
        self::assertSame([200, 'equipe@example.com', true, true], [$status, $data['email'], $data['onRegister'], $data['onPlay']]);
        self::assertStringNotContainsString('equipe@', json_encode($this->api('GET', '/admin/flags', token: $this->admin)[1]), 'pas d\'adresse dans le journal');
        self::assertTrue($this->api('POST', '/admin/player-alerts/test', token: $this->admin)[1]['sent']);
        self::assertEmailCount(1);

        [, $data] = $this->settings(['email' => '']);
        self::assertSame(['', false, false], [$data['email'], $data['onRegister'], $data['onPlay']]);
        self::assertFalse($this->api('POST', '/admin/player-alerts/test', token: $this->admin)[1]['sent']);
    }

    public function testNothingWithoutSetting(): void
    {
        $this->win($this->guest(), 'tuto-pas', 'move:4');
        self::assertEmailCount(0);
        $this->register();
        self::assertEmailCount(1, message: 'seulement la confirmation du joueur');
    }

    public function testARegistrationIsAnnouncedWithoutThePlayersAddress(): void
    {
        $this->settings([]);
        $this->register();
        self::assertEmailCount(2);
        /** @var Email $mail */
        $mail = self::getMailerMessage(1);
        self::assertSame(['equipe@example.com', 'Nouvelle inscription : Lina'], [$mail->getTo()[0]->getAddress(), $mail->getSubject()]);
        self::assertStringNotContainsString('lina@', $mail->getTextBody().$mail->getHtmlBody());
        self::assertStringNotContainsString('#nudge', (string) $mail->getTextBody());
    }

    public function testAGuestIsAnnouncedOnceADayThenAskedToSave(): void
    {
        $this->settings([]);
        $player = $this->guest();
        self::assertEmailCount(0, message: 'arriver ne suffit pas');
        $token = $this->alertedToken($player);
        $this->win($player, 'tuto-pas', 'move:4');
        self::assertEmailCount(0, message: 'une fois par jour');
        self::assertNull($this->api('GET', '/me/save-ask', token: $player)[1]['ask']);

        self::assertSame('sent', $this->api('POST', '/mail/nudge', ['token' => $token])[1]['status']);
        self::assertSame('already', $this->api('POST', '/mail/nudge', ['token' => $token])[1]['status']);
        self::assertSame(1, $this->api('GET', '/me/save-ask', token: $player)[1]['ask']['missions']);
        self::assertNull($this->api('GET', '/me/save-ask', token: $this->guest())[1]['ask'], 'les autres ne voient rien');
        self::assertNull($this->api('DELETE', '/me/save-ask', token: $player)[1]['ask']);
        self::assertNull($this->api('GET', '/me/save-ask', token: $player)[1]['ask']);

        // Le lendemain, on peut redemander ; après l'inscription, il n'y a plus rien à demander
        $this->db->executeStatement('UPDATE player_nudge SET alerted_on = DATE_SUB(alerted_on, INTERVAL 1 DAY), asked_at = DATE_SUB(asked_at, INTERVAL 1 DAY)');
        self::assertSame('sent', $this->api('POST', '/mail/nudge', ['token' => $token])[1]['status']);
        $this->register($player);
        self::assertNull($this->api('GET', '/me/save-ask', token: $player)[1]['ask']);
        self::assertSame('registered', $this->api('POST', '/mail/nudge', ['token' => $token])[1]['status']);
        $this->win($player, 'tuto-pas', 'move:4');
        self::assertEmailCount(0, message: 'jamais pour un inscrit');
    }

    public function testAForgedOrOldLinkDoesNothing(): void
    {
        $this->settings([]);
        [$id, $end, $sig] = explode('.', $this->alertedToken($this->guest()));
        foreach (['', "$id.$end", "$id.".($end + 1).".$sig", "$id.$end.".strrev($sig)] as $bad) {
            self::assertSame(400, $this->api('POST', '/mail/nudge', ['token' => $bad])[0], $bad);
        }
        $this->db->executeStatement('DELETE FROM `user` WHERE admin = 0');
        self::assertSame('gone', $this->api('POST', '/mail/nudge', ['token' => "$id.$end.$sig"])[1]['status']);
    }

    public function testTheDayIsCapped(): void
    {
        $this->settings([]);
        $this->db->executeStatement('UPDATE player_alert_setting SET sent_day = ?, sent_count = ?', [date('Y-m-d'), PlayerAlerts::PER_DAY - 1]);
        $this->alertedToken($this->guest());
        $this->win($this->guest(), 'tuto-pas', 'move:4');
        self::assertEmailCount(0);
        $this->db->executeStatement('UPDATE player_alert_setting SET sent_day = DATE_SUB(sent_day, INTERVAL 1 DAY)');
        $this->alertedToken($this->guest());
        self::assertSame(1, (int) $this->db->fetchOne('SELECT sent_count FROM player_alert_setting'));
    }
}
