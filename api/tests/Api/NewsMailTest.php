<?php

namespace App\Tests\Api;

use App\Service\NewsMail;
use App\Service\WeeklyBug;
use App\Tests\ApiTestCase;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\Mime\Email;

final class NewsMailTest extends ApiTestCase
{
    private const TUESDAY = 'tuesday next week 18:00';

    /** @return array{0: string, 1: int} jeton d'accès, identifiant en base */
    private function player(bool $news = true): array
    {
        [$status, $data] = $this->api('POST', '/auth/register', ['email' => 'lina@example.com', 'password' => 'robot-de-test-1', 'displayName' => 'Lina', 'newsOptIn' => $news]);
        self::assertSame(201, $status, json_encode($data));
        self::assertSame($news, $data['user']['newsOptIn']);

        $id = (int) $this->db->fetchOne("SELECT id FROM user WHERE email = 'lina@example.com'");
        // Inscrit depuis longtemps, venu pour la dernière fois un mardi (le jour de la semaine compte)
        $this->db->executeStatement('UPDATE user SET registered_at = ? WHERE id = ?', [(new \DateTimeImmutable('-60 days'))->format('Y-m-d H:i:s'), $id]);
        $this->away($id, self::TUESDAY);

        return [$data['tokens']['accessToken'], $id];
    }

    /** Lance un passage d'envoi (comme le cron) et retourne les e-mails partis. @return Email[] */
    private function pass(string $at = self::TUESDAY, bool $anyHour = true): array
    {
        static::getContainer()->get('services_resetter')->reset();
        static::getContainer()->get(NewsMail::class)->sendDue(new \DateTimeImmutable($at), $anyHour);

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

    public function testRemindersWithTheNextMissionAndATipThenNothing(): void
    {
        [, $id] = $this->player();
        self::assertSame([], $this->pass(), 'joueur venu à l\'instant');

        [$mail] = $this->pass(self::TUESDAY.' +2 days');
        self::assertSame('Bip t\'attend pour « Le réveil de Bip »', $mail->getSubject());
        self::assertStringContainsString('https://playbipcode.com/?utm_source=email&utm_medium=email&utm_campaign=reminder1#play/tuto-pas', (string) $mail->getTextBody());
        self::assertStringContainsString("L'astuce de Bip : Compte les cases", (string) $mail->getTextBody());
        self::assertMatchesRegularExpression('~^<https://playbipcode\.com/api/mail/unsubscribe\?token=~', $mail->getHeaders()->get('List-Unsubscribe')->getBodyAsString());
        self::assertSame(['go-tutorial.gif', 'bip-lime.png'], array_map(static fn ($p) => $p->getName(), $mail->getAttachments()), 'illustrations jointes, rien à télécharger');
        self::assertSame([], $this->pass(self::TUESDAY.' +3 days'), 'jamais deux jours de suite');

        self::assertStringContainsString('Une astuce', $this->pass(self::TUESDAY.' +5 days')[0]->getSubject());
        self::assertStringContainsString('costume de héros', $this->pass(self::TUESDAY.' +10 days')[0]->getSubject());
        self::assertStringContainsString('Ici Bip', $this->pass(self::TUESDAY.' +20 days')[0]->getSubject());
        self::assertSame([], $this->pass(self::TUESDAY.' +29 days'), 'plus de rendez-vous après 20 jours d\'absence');
        self::assertStringContainsString('Ta progression est gardée, Lina', $this->pass(self::TUESDAY.' +40 days')[0]->getSubject());
        self::assertSame([], $this->pass(self::TUESDAY.' +90 days'), 'plus rien après le dernier rappel');

        // Il revient : une nouvelle série pourra commencer
        $this->away($id, self::TUESDAY.' +91 days');
        self::assertCount(1, $this->pass(self::TUESDAY.' +93 days'));
    }

    public function testNeverMoreThanWhatThePlayerAccepted(): void
    {
        [$access, $id] = $this->player();
        self::assertSame(4, (int) $this->db->fetchOne('SELECT news_per_week FROM user WHERE id = ?', [$id]));
        foreach (['a', 'b'] as $ref) {
            $this->db->executeStatement("INSERT INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, 'world', ?, ?)", [$id, $ref, (new \DateTimeImmutable(self::TUESDAY))->format('Y-m-d H:i:s')]);
        }
        // Accord donné quand la case disait « 2 par semaine au plus »
        $this->db->executeStatement('UPDATE user SET news_per_week = 2 WHERE id = ?', [$id]);
        self::assertSame([], $this->pass(self::TUESDAY.' +2 days'));
        // Il décoche puis recoche avec le nouveau texte
        $this->api('PATCH', '/me', ['newsOptIn' => false], $access);
        $this->api('PATCH', '/me', ['newsOptIn' => true], $access);
        $this->away($id, self::TUESDAY);
        self::assertCount(1, $this->pass(self::TUESDAY.' +2 days'));
    }

    public function testWaitsForTheHourThePlayerUsuallyPlays(): void
    {
        [, $id] = $this->player();
        $day = (new \DateTimeImmutable(self::TUESDAY))->modify('+3 days')->format('Y-m-d');
        self::assertSame([], $this->pass("$day 10:30 Europe/Paris", false), 'sans habitude connue : 17 h');
        $at = (new \DateTimeImmutable(self::TUESDAY))->modify('-7 days')->format('Y-m-d').' 10:15 Europe/Paris';
        $this->activity($id, $at);
        self::assertSame([], $this->pass("$day 09:30 Europe/Paris", false));
        self::assertSame([], $this->pass("$day 21:30 Europe/Paris", false));
        self::assertCount(1, $this->pass("$day 10:30 Europe/Paris", false));
    }

    public function testWeeklyMeetings(): void
    {
        [, $id] = $this->player();
        // Mercredi : défi du jour, à celui venu la veille
        self::assertStringContainsString('défi du mercredi', $this->pass(self::TUESDAY.' +1 day')[0]->getSubject());
        // Dimanche : récap, même s'il a joué le jour même
        $this->activity($id, self::TUESDAY.' +4 days');
        $this->away($id, self::TUESDAY.' +5 days');
        [$recap] = $this->pass(self::TUESDAY.' +5 days');
        self::assertStringContainsString('Ta semaine avec Bip', $recap->getSubject());
        self::assertStringContainsString('missions réussies : 1', (string) $recap->getTextBody());
        // Lundi de la semaine suivante : expédition, deux jours au moins après la dernière relance
        self::assertStringContainsString('Nouvelle expédition', $this->pass(self::TUESDAY.' +6 days 1 hour')[0]->getSubject());
    }

    public function testWeeklyBugIsTheSameForAllPlayableAndNotAlreadyFixed(): void
    {
        [$access] = $this->player();
        $this->db->executeStatement("INSERT INTO mail_log (user_id, kind, ref, sent_at) SELECT id, 'reminder1', DATE(last_seen_at), ? FROM user", [(new \DateTimeImmutable('-30 days'))->format('Y-m-d H:i:s')]);
        [$mail] = $this->pass(self::TUESDAY.' +3 days');
        self::assertStringContainsString('Bip a fait une bêtise', $mail->getSubject());
        self::assertSame(1, preg_match('~#puzzle/(\w+)~', (string) $mail->getTextBody(), $m));
        $bug = static::getContainer()->get(WeeklyBug::class);
        self::assertSame($m[1], $bug->of(new \DateTimeImmutable(self::TUESDAY.' +3 days'))->getCode(), 'une seule mission par semaine');

        [$status, $puzzle] = $this->api('GET', "/puzzles/$m[1]", token: $access);
        self::assertSame(200, $status);
        self::assertSame('debug', ($puzzle['puzzle'] ?? $puzzle)['mode']);
        $starter = json_decode((string) $this->db->fetchOne('SELECT definition FROM puzzle WHERE code = ?', [$m[1]]), true)['starter'];
        self::assertSame(422, $this->api('POST', "/puzzles/$m[1]/completions", ['program' => $starter], $access)[0], 'le programme montré échoue');
        $fixed = json_decode((string) $this->db->fetchOne('SELECT reference FROM puzzle WHERE code = ?', [$m[1]]), true);
        self::assertContains($this->api('POST', "/puzzles/$m[1]/completions", ['program' => $fixed], $access)[0], [200, 201]);

        // Un an de semaines : que des blocs que l'e-mail sait écrire, et une raison d'échec expliquée
        $texts = json_decode((string) file_get_contents(\dirname(__DIR__, 2).'/translations/messages.fr.json'), true);
        for ($i = 0; $i < 52; ++$i) {
            $show = $bug->show($bug->of(new \DateTimeImmutable("+$i weeks")));
            self::assertArrayHasKey('mail.bug.'.$show['reason'], $texts);
            self::assertMatchesRegularExpression('~^[ .cRE]+$~', implode('', $show['map']), 'cases que l\'e-mail sait dessiner');
            self::assertLessThanOrEqual(13, \strlen($show['map'][0]));
            array_walk_recursive($show['program'], static fn ($v, $k) => $k !== 'k' || self::assertArrayHasKey("mail.block.$v", $texts));
        }
    }

    public function testAdminWritesNewsAndPlayersGetItOnce(): void
    {
        [$access, $id] = $this->player();
        $post = ['hero' => 'news', 'screen' => 'map', 'texts' => ['fr' => ['title' => 'Du <b>neuf</b> %name%', 'body' => "Première ligne\nDeuxième ligne", 'button' => 'Voir'], 'en' => ['title' => 'New', 'body' => 'Line', 'button' => 'See']]];
        self::assertSame(403, $this->api('POST', '/admin/news', $post, $access)[0]);

        $this->api('POST', '/auth/register', ['email' => 'chef@example.com', 'password' => 'robot-de-test-1', 'displayName' => 'Chef']);
        $this->db->executeStatement("UPDATE user SET admin = 1 WHERE email = 'chef@example.com'");
        $admin = $this->api('POST', '/auth/login', ['email' => 'chef@example.com', 'password' => 'robot-de-test-1'])[1]['tokens']['accessToken'];
        self::assertSame(422, $this->api('POST', '/admin/news', ['screen' => 'https://ailleurs'] + $post, $admin)[0]);
        $news = $this->api('POST', '/admin/news', $post, $admin)[1]['id'];

        $html = $this->api('GET', "/admin/news/$news/preview", token: $admin)[1]['html'];
        self::assertStringContainsString('&lt;b&gt;neuf', $html);
        self::assertStringNotContainsString('cid:', $html);
        self::assertSame([], $this->pass(self::TUESDAY), 'brouillon : rien ne part');

        self::assertSame(['sent' => true], $this->api('POST', "/admin/news/$news/test", token: $admin)[1]);
        $board = $this->api('POST', "/admin/news/$news/publish", token: $admin)[1];
        self::assertSame(['sending', 1], [$board['posts'][0]['status'], $board['audience']]);
        self::assertSame(422, $this->api('PUT', "/admin/news/$news", $post, $admin)[0], 'déjà partie : ne change plus');
        // Publiée après l'accord du joueur, et reçue dans les 10 jours
        $this->db->executeStatement('UPDATE news_post SET published_at = ?', [(new \DateTimeImmutable(self::TUESDAY.' -1 hour'))->format('Y-m-d H:i:s')]);
        [$mail] = $this->pass(self::TUESDAY);
        self::assertSame('lina@example.com', $mail->getTo()[0]->getAddress());
        self::assertSame('Du <b>neuf</b> %name%', $mail->getSubject());
        self::assertStringContainsString('utm_campaign=news#map', (string) $mail->getTextBody());
        self::assertSame(1, $this->api('GET', '/admin/news', token: $admin)[1]['posts'][0]['sent']);

        $this->db->executeStatement('DELETE FROM mail_log WHERE user_id = ?', [$id]);
        $this->api('POST', "/admin/news/$news/stop", token: $admin);
        self::assertSame([], $this->pass(self::TUESDAY), 'envoi arrêté');
    }

    public function testGiftIsWonByComingBackAndPromisedOnlyOnce(): void
    {
        [$access, $id] = $this->player();
        $hero = fn () => array_column($this->api('GET', '/me/profile', token: $access)[1]['avatars'], 'unlocked', 'id')['hero'];
        $win = fn () => $this->api('POST', '/levels/tuto-pas/completions', ['program' => [['k' => 'move', 'n' => 4]]], $access);
        $created = fn (string $ago) => $this->db->executeStatement('UPDATE user SET created_at = ? WHERE id = ?', [(new \DateTimeImmutable($ago))->format('Y-m-d H:i:s'), $id]);
        $this->db->executeStatement("INSERT INTO player_activity (user_id, day, ref, kind, tags, created_at) VALUES (?, ?, 'x', 'daily', '', NOW())", [$id, (new \DateTimeImmutable('-9 days'))->format('Y-m-d')]);
        $created('-12 days');
        self::assertSame(403, $this->api('PATCH', '/me', ['avatar' => 'hero'], $access)[0]);
        [$status, $data] = $win();
        self::assertContains($status, [200, 201], json_encode($data));
        self::assertNotContains('comeback', $data['newBadges'], '9 jours : pas encore');
        self::assertFalse($hero());

        // Même joueur, absent un jour de plus
        $this->db->executeStatement('DELETE FROM level_progress WHERE user_id = ?', [$id]);
        $this->db->executeStatement("DELETE FROM player_activity WHERE user_id = ? AND ref <> 'x'", [$id]);
        $this->db->executeStatement("UPDATE player_activity SET day = ? WHERE user_id = ?", [(new \DateTimeImmutable('-10 days'))->format('Y-m-d'), $id]);
        self::assertFalse($hero(), 'revenir ne suffit pas, il faut une mission');
        self::assertContains('comeback', $win()[1]['newBadges']);
        self::assertTrue($hero());
        self::assertSame(200, $this->api('PATCH', '/me', ['avatar' => 'hero'], $access)[0]);

        // Déjà gagné : le rappel habituel, pas une promesse vide
        $this->away($id, self::TUESDAY);
        self::assertStringContainsString('endormi', $this->pass(self::TUESDAY.' +10 days')[0]->getSubject());
    }

    public function testStreakOnTheLastDayToSaveIt(): void
    {
        [, $id] = $this->player();
        foreach (['-3 days', '-2 days', '-1 day', '+0 day'] as $d) {
            $this->activity($id, self::TUESDAY." $d");
        }
        $this->db->executeStatement("INSERT INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, 'reminder1', ?, ?)", [$id, (new \DateTimeImmutable(self::TUESDAY))->format('Y-m-d'), (new \DateTimeImmutable('-30 days'))->format('Y-m-d H:i:s')]);
        self::assertStringContainsString('4 jours de série', $this->pass(self::TUESDAY.' +3 days')[0]->getSubject());
    }

    public function testHelpsWhenStuckWithoutGivingTheSolution(): void
    {
        [, $id] = $this->player();
        $fail = fn (string $why) => $this->db->executeStatement("INSERT INTO game_event (name, user_id, mode, ref, detail, created_at) VALUES ('program_failed', ?, 'adventure', 'tuto-pas', ?, ?)",
            [$id, $why, (new \DateTimeImmutable(self::TUESDAY))->format('Y-m-d H:i:s')]);
        $fail('notOnExit');
        $fail('wall');
        self::assertStringNotContainsString('coincé', implode('', array_map(static fn (Email $m) => $m->getSubject(), $this->pass(self::TUESDAY.' +1 day'))), 'deux échecs : normal');
        $this->db->executeStatement('DELETE FROM mail_log');
        $fail('wall');
        [$mail] = $this->pass(self::TUESDAY.' +1 day');
        $text = (string) $mail->getTextBody();
        self::assertStringContainsString('coincé dans « Le réveil de Bip »', $mail->getSubject());
        self::assertStringContainsString('Bip a foncé dans un mur', $text);
        self::assertStringContainsString('À retenir', $text);
        self::assertStringNotContainsString('Et ensuite', $text, 'deuxième indice seulement après 6 échecs');
        self::assertStringNotContainsString('Solution', $text);
        self::assertStringContainsString('t\'attend', $this->pass(self::TUESDAY.' +3 days')[0]->getSubject(), 'une fois par mission, puis le rappel normal');

        // Raison inconnue envoyée par le client : phrase générale ; 6 échecs : deuxième indice
        array_map($fail, ['x', 'x', '<b>']);
        $this->db->executeStatement('DELETE FROM mail_log');
        $text = (string) $this->pass(self::TUESDAY.' +1 day')[0]->getTextBody();
        self::assertStringContainsString("Bip s'est arrêté en route", $text);
        self::assertStringContainsString('Et ensuite', $text);
        self::assertStringNotContainsString('Solution', $text);
    }

    public function testTheSecondHintIsNeverTheSolution(): void
    {
        foreach ($this->db->fetchAllKeyValue('SELECT slug, content FROM level') as $slug => $content) {
            foreach (json_decode($content, true)['i18n'] as $lang => $text) {
                self::assertDoesNotMatchRegularExpression('~^solution~i', implode("\n", \array_slice($text['hints'], 0, 2)), "$slug ($lang)");
                self::assertCount(3, $text['hints'], "$slug ($lang) : le troisième indice est la solution, NewsMail ne l'envoie pas");
            }
        }
    }

    public function testInvitesOnlyAccountsThatNeverSaidYes(): void
    {
        self::assertFalse($this->api('GET', '/me', token: $this->guest())[1]['user']['newsAsk']);
        [$access] = $this->player(false);
        $ask = fn () => $this->api('GET', '/me', token: $access)[1]['user']['newsAsk'];
        self::assertTrue($ask());
        $this->api('PATCH', '/me', ['newsOptIn' => true], $access);
        self::assertFalse($ask());
        $this->api('PATCH', '/me', ['newsOptIn' => false], $access);
        self::assertFalse($ask(), 'désinscrit : on ne le relance pas');
    }

    public function testDuelOwnerIsToldOncePerDuel(): void
    {
        [, $id] = $this->player();
        $this->db->executeStatement("INSERT INTO duel (code, owner_id, puzzles, scoring_version, created_at) VALUES ('DUELTEST', ?, '[]', 1, NOW())", [$id]);
        $duel = $this->db->lastInsertId();
        $join = function () use ($duel): void {
            $this->guest();
            $rival = (int) $this->db->fetchOne('SELECT MAX(id) FROM user');
            $this->db->executeStatement("UPDATE user SET display_name = 'Noé <b>' WHERE id = ?", [$rival]);
            $this->db->executeStatement('INSERT INTO duel_player (duel_id, user_id, joined_at) VALUES (?, ?, ?)', [$duel, $rival, (new \DateTimeImmutable(self::TUESDAY))->format('Y-m-d H:i:s')]);
        };
        $join();
        [$mail] = $this->pass(self::TUESDAY.' +1 hour');
        self::assertStringContainsString('a relevé ton défi', $mail->getSubject());
        self::assertStringContainsString('#duel/DUELTEST', (string) $mail->getTextBody());
        self::assertStringNotContainsString('<b>', (string) $mail->getHtmlBody(), 'pseudo échappé');
        $join();
        self::assertStringNotContainsString('relevé', implode('', array_map(static fn (Email $m) => $m->getSubject(), $this->pass(self::TUESDAY.' +1 day 1 hour'))));
    }

    public function testGameAlertsOneOfEachPerDayOutsideTheWeeklyLimit(): void
    {
        [$access, $id] = $this->player();
        $day = fn (string $when) => (new \DateTimeImmutable(self::TUESDAY.' '.$when))->format('Y-m-d H:i:s');
        $rival = function (string $name): int {
            $this->guest();
            $rid = (int) $this->db->fetchOne('SELECT MAX(id) FROM user');
            $this->db->executeStatement('UPDATE user SET display_name = ? WHERE id = ?', [$name, $rid]);

            return $rid;
        };
        $ask = fn (int $from, string $when) => $this->db->executeStatement('INSERT INTO friendship (requester_id, addressee_id, accepted, created_at) VALUES (?, ?, 0, ?)', [$from, $id, $day($when)]);
        $subjects = fn (string $when, bool $anyHour = false) => array_map(static fn (Email $m) => $m->getSubject(), $this->pass(self::TUESDAY." $when", $anyHour));
        // Rythme des e-mails d'animation déjà atteint : les alertes partent quand même
        foreach (['a', 'b', 'c', 'd'] as $ref) {
            $this->db->executeStatement("INSERT INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, 'world', ?, ?)", [$id, $ref, $day('')]);
        }
        $ask($rival('Noé'), '-1 hour');
        $ask($rival('Zoé'), '-30 minutes');
        $max = $rival('Max');
        $ask($max, '-10 minutes');
        $level = (int) $this->db->fetchOne("SELECT id FROM level WHERE slug = 'tuto-pas'");
        $this->db->executeStatement("INSERT INTO help_request (asker_id, helper_id, level_id, block, created_at) VALUES (?, ?, ?, '{}', ?)", [$max, $id, $level, $day('-10 minutes')]);
        $this->db->executeStatement('INSERT INTO friendship (requester_id, addressee_id, accepted, created_at, accepted_at) VALUES (?, ?, 1, ?, ?)', [$id, $rival('Ada'), $day('-9 days'), $day('-5 minutes')]);

        self::assertSame([], $subjects('+5 hours'), 'rien la nuit');
        $mails = $this->pass(self::TUESDAY, false);
        self::assertSame(['💡 Max a besoin de ton aide !', "👋 Zoé t'a envoyé une demande d'ami !", "🤝 Ada a accepté ta demande d'ami !"], array_map(static fn (Email $m) => $m->getSubject(), $mails));
        self::assertStringContainsString('« Le réveil de Bip »', (string) $mails[0]->getTextBody());
        self::assertStringContainsString('alertes de jeu', (string) $mails[0]->getTextBody());

        $ask($rival('Lou'), '+10 minutes');
        self::assertSame([], $subjects('+1 hour'), 'une de chaque par jour');
        self::assertSame(["👋 Lou t'a envoyé une demande d'ami !"], $subjects('+1 day'));
        self::assertSame([], $subjects('+2 days'), 'les demandes déjà couvertes ne repartent pas');

        // Désinscription : seulement les alertes
        preg_match('~token=([^>]+)>~', $mails[0]->getHeaders()->get('List-Unsubscribe')->getBodyAsString(), $m);
        self::assertSame(204, $this->api('POST', '/mail/unsubscribe?token='.$m[1])[0]);
        $user = $this->api('GET', '/me', token: $access)[1]['user'];
        self::assertSame([true, false], [$user['newsOptIn'], $user['alertsOptIn']]);
        $ask($rival('Eva'), '+3 days');
        self::assertSame([], $subjects('+3 days'));
        self::assertTrue($this->api('PATCH', '/me', ['alertsOptIn' => true], $access)[1]['user']['alertsOptIn']);
    }

    public function testNothingWithoutTheBoxAndOneClickUnsubscribe(): void
    {
        [$access, $id] = $this->player(false);
        $later = self::TUESDAY.' +2 days';
        self::assertSame([], $this->pass($later));

        $this->api('PATCH', '/me', ['newsOptIn' => true], $access);
        $this->away($id, self::TUESDAY);
        [$mail] = $this->pass($later);
        preg_match('~token=([^>]+)>~', $mail->getHeaders()->get('List-Unsubscribe')->getBodyAsString(), $m);
        self::assertSame(400, $this->api('POST', '/mail/unsubscribe?token='.rawurlencode(substr(urldecode($m[1]), 0, -1).'0'))[0]);
        // Comme Gmail : un POST sur l'adresse de l'en-tête, sans connexion
        self::assertSame(204, $this->api('POST', '/mail/unsubscribe?token='.$m[1])[0]);
        self::assertFalse($this->api('GET', '/me', token: $access)[1]['user']['newsOptIn']);
        $this->away($id, self::TUESDAY);
        self::assertSame([], $this->pass(self::TUESDAY.' +5 days'));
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
        $finish((new \DateTimeImmutable(self::TUESDAY))->format('Y-m-d H:i:s'));
        [$mail] = $this->pass();
        self::assertStringContainsString('Bravo, Lina : Tutoriel terminé !', $mail->getSubject());
        self::assertStringContainsString('#map', (string) $mail->getTextBody());
        self::assertSame([], $this->pass());

        // Le rappel suivant propose la première mission du monde d'après
        self::assertStringContainsString('#play/w1-', (string) $this->pass(self::TUESDAY.' +2 days')[0]->getTextBody());
    }

    public function testEveryMailCanBeBuiltInBothLanguages(): void
    {
        $dir = sys_get_temp_dir().'/bip-mail-test';
        foreach (['fr', 'en'] as $lang) {
            $this->command(['command' => 'app:mail:preview', '--out' => $dir, '--locale' => $lang]);
            $files = glob("$dir/*-$lang.html");
            self::assertCount(27, $files);
            foreach ($files as $file) {
                $html = (string) file_get_contents($file);
                self::assertDoesNotMatchRegularExpression('~mail\.[a-z]+[\w.]*|%[a-z]+%~', strip_tags($html), "$file : texte ou valeur manquante");
                self::assertStringNotContainsString('cid:', $html);
                unlink($file);
            }
        }
    }

    private function activity(int $id, string $at): void
    {
        $at = new \DateTimeImmutable($at);
        $this->db->executeStatement("INSERT INTO player_activity (user_id, day, ref, kind, tags, created_at) VALUES (?, ?, 'tuto-pas', 'adventure', '', ?)",
            [$id, $at->format('Y-m-d'), $at->setTimezone(new \DateTimeZone(date_default_timezone_get()))->format('Y-m-d H:i:s')]);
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
