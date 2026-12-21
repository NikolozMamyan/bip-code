<?php

namespace App\Tests\Api;

use App\Service\NewsMail;
use App\Tests\ApiTestCase;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\Mime\Email;

final class NewsMailTest extends ApiTestCase
{
    /** @return array{0: string, 1: int} jeton d'accès, identifiant en base */
    private function player(bool $news = true): array
    {
        [$status, $data] = $this->api('POST', '/auth/register', ['email' => 'lina@example.com', 'password' => 'robot-de-test-1', 'displayName' => 'Lina', 'newsOptIn' => $news]);
        self::assertSame(201, $status, json_encode($data));
        self::assertSame($news, $data['user']['newsOptIn']);

        return [$data['tokens']['accessToken'], (int) $this->db->fetchOne("SELECT id FROM user WHERE email = 'lina@example.com'")];
    }

    /** Lance un passage d'envoi (comme le cron) et retourne les e-mails partis. @return Email[] */
    private function pass(string $at = 'now'): array
    {
        static::getContainer()->get('services_resetter')->reset();
        static::getContainer()->get(NewsMail::class)->sendDue(new \DateTimeImmutable($at));

        return array_values(array_filter(self::getMailerMessages(), static fn ($m) => $m instanceof Email));
    }

    private function away(int $id, string $since): void
    {
        $this->db->executeStatement('UPDATE user SET last_seen_at = ? WHERE id = ?', [(new \DateTimeImmutable($since))->format('Y-m-d H:i:s'), $id]);
    }

    public function testTheBoxIsUncheckedByDefaultAndCanBeChangedLater(): void
    {
        [$access] = $this->player(false);
        self::assertTrue($this->api('PATCH', '/me', ['newsOptIn' => true], $access)[1]['user']['newsOptIn']);
        self::assertFalse($this->api('PATCH', '/me', ['newsOptIn' => false], $access)[1]['user']['newsOptIn']);
        self::assertFalse($this->api('PATCH', '/me', ['newsOptIn' => true], $this->guest())[1]['user']['newsOptIn'], 'un invité n\'a pas d\'adresse');
    }

    public function testRemindersAfter3_7_21DaysWithTheNextMissionAndATipThenNothing(): void
    {
        [, $id] = $this->player();
        self::assertSame([], $this->pass(), 'joueur venu à l\'instant');

        [$mail] = $this->pass('+4 days');
        self::assertSame('Bip t\'attend pour « Le réveil de Bip »', $mail->getSubject());
        self::assertStringContainsString('https://playbipcode.com/?utm_source=email&utm_medium=email&utm_campaign=reminder1#play/tuto-pas', (string) $mail->getTextBody());
        self::assertStringContainsString("L'astuce de Bip : Compte les cases", (string) $mail->getTextBody());
        self::assertMatchesRegularExpression('~^<https://playbipcode\.com/api/mail/unsubscribe\?token=~', $mail->getHeaders()->get('List-Unsubscribe')->getBodyAsString());
        self::assertSame([], $this->pass('+5 days'), 'jamais deux fois le même');

        self::assertSame('Une astuce pour « Le réveil de Bip »', $this->pass('+8 days')[0]->getSubject());
        self::assertSame('Ta progression est gardée, Lina', $this->pass('+22 days')[0]->getSubject());
        self::assertSame([], $this->pass('+60 days'), 'plus rien après le troisième rappel');

        // Il revient : une nouvelle série pourra commencer
        $this->away($id, '+30 days');
        self::assertCount(1, $this->pass('+33 days'));
    }

    public function testAtMostTwoAWeek(): void
    {
        [, $id] = $this->player();
        foreach (['a', 'b'] as $ref) {
            $this->db->executeStatement("INSERT INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, 'world', ?, ?)", [$id, $ref, (new \DateTimeImmutable('-2 days'))->format('Y-m-d H:i:s')]);
        }
        self::assertSame([], $this->pass('+4 days'));
        self::assertCount(1, $this->pass('+6 days'));
    }

    public function testNothingWithoutTheBoxAndOneClickUnsubscribe(): void
    {
        [$access, $id] = $this->player(false);
        $this->away($id, '-4 days');
        self::assertSame([], $this->pass());

        $this->api('PATCH', '/me', ['newsOptIn' => true], $access);
        $this->away($id, '-4 days');
        [$mail] = $this->pass();
        preg_match('~token=([^>]+)>~', $mail->getHeaders()->get('List-Unsubscribe')->getBodyAsString(), $m);
        self::assertSame(400, $this->api('POST', '/mail/unsubscribe?token='.rawurlencode(substr(urldecode($m[1]), 0, -1).'0'))[0]);
        // Comme Gmail : un POST sur l'adresse de l'en-tête, sans connexion
        self::assertSame(204, $this->api('POST', '/mail/unsubscribe?token='.$m[1])[0]);
        self::assertFalse($this->api('GET', '/me', token: $access)[1]['user']['newsOptIn']);
        $this->away($id, '-8 days');
        self::assertSame([], $this->pass());
    }

    public function testBravoWhenAWorldIsFinishedOnlyOnceAndNotForOldWorlds(): void
    {
        [, $id] = $this->player();
        $finish = fn (string $when) => $this->db->executeStatement(
            "INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at)
             SELECT ?, id, 3, 1, '[]', 1, ?, ? FROM level WHERE track = 'tutorial'", [$id, $when, $when]);
        $finish((new \DateTimeImmutable('-1 year'))->format('Y-m-d H:i:s'));
        self::assertSame([], $this->pass(), 'terminé avant l\'accord');

        $this->db->executeStatement('DELETE FROM level_progress');
        $finish((new \DateTimeImmutable())->format('Y-m-d H:i:s'));
        [$mail] = $this->pass();
        self::assertSame('Bravo, Lina : Tutoriel terminé !', $mail->getSubject());
        self::assertStringContainsString('#map', (string) $mail->getTextBody());
        self::assertSame([], $this->pass());

        // Le rappel suivant propose la première mission du monde d'après
        $this->away($id, '-4 days');
        self::assertStringContainsString('#play/', (string) $this->pass()[0]->getTextBody());
    }

    public function testTheAdminSwitchStopsEverything(): void
    {
        [, $id] = $this->player();
        $this->away($id, '-4 days');
        $send = function (): string {
            static::getContainer()->get('services_resetter')->reset();
            $tester = new CommandTester((new Application(static::$kernel))->find('app:mail:send'));
            $tester->execute(['--any-hour' => true]);

            return $tester->getDisplay();
        };
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('emails', 0)");
        self::assertStringContainsString('Rien à envoyer', $send());
        $this->db->executeStatement('DELETE FROM feature_flag');
        self::assertStringContainsString('1 e-mail(s) envoyé(s) : reminder1=1', $send());
    }
}
