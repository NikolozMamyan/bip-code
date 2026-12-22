<?php

namespace App\Tests\Api;

use App\Service\NewsMail;
use App\Service\VersusService;
use App\Tests\ApiTestCase;
use Symfony\Component\Mime\Email;

/** Duel sur un seul plateau : chacun son tour, zap, vies, abandon, délai (règles : tests/Game/DuelTest.php). */
final class VersusTest extends ApiTestCase
{
    private function start(): array
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        [$status, $v] = $this->api('POST', '/versus', ['map' => 'checker'], $a);
        self::assertSame(201, $status, json_encode($v));
        self::assertSame(['open', 0, 'checker'], [$v['status'], $v['seat'], $v['map']['id']]);
        self::assertSame(409, $this->api('POST', "/versus/{$v['code']}/moves", ['block' => ['k' => 'left']], $a)[0], 'pas encore d\'adversaire');
        [, $v] = $this->api('POST', "/versus/{$v['code']}/join", token: $b);
        self::assertSame(['playing', 1], [$v['status'], $v['seat']]);

        return [$a, $b, $v['code']];
    }

    private function move(string $code, string $token, array $step, int $expected = 200): array
    {
        [$status, $v] = $this->api('POST', "/versus/$code/moves", ['block' => ['k' => $step[0]] + (isset($step[1]) ? ['n' => $step[1]] : [])], $token);
        self::assertSame($expected, $status, json_encode($v));

        return $v;
    }

    /** Sur « Le damier », le joueur 0 longe le bas jusqu'au coin, où le joueur 1 l'attend pour le zapper. */
    public function testZappedThreeTimesIsAKnockOut(): void
    {
        [$a, $b, $code] = $this->start();
        self::assertSame(409, $this->api('POST', "/versus/$code/join", token: $this->guest())[0], 'deux joueurs au plus');
        $this->move($code, $b, ['left'], 409);
        foreach ([['wait', 1], ['jump'], ['move', 4]] as $bad) {
            $this->move($code, $a, $bad, 422);
        }
        $v = $this->move($code, $a, ['right']);
        self::assertSame([[0, 6, 0, 3], [6, 0, 1, 3]], $v['state']['b']);
        $this->move($code, $b, ['move', 3]);
        $this->move($code, $a, ['move', 3]);
        $this->move($code, $b, ['move', 2]);
        $this->move($code, $a, ['move', 3]);
        $v = $this->move($code, $b, ['zap']);
        self::assertSame([0, 6, 3, 2], $v['state']['b'][0], 'touché : une vie en moins, retour à la base');
        $last = end($v['replay']);
        self::assertSame([5, 1, [['hit', 0]]], [$last['n'], $last['p'], $last['events']]);
        self::assertContains('hit', array_column($last['frames'], 'fx'));

        foreach ([2, 1] as $lives) {
            // Le joueur 1 se retourne pendant que le joueur 0 revient dans le coin
            foreach ([['right'], ['left'], ['move', 3], ['right'], ['move', 3], ['zap']] as $i => $step) {
                $v = $this->move($code, $i % 2 ? $b : $a, $step);
            }
            if ($lives > 1) {
                self::assertSame($lives - 1, $v['state']['b'][0][3]);
            }
        }
        self::assertSame(['done', 1, 'ko'], [$v['status'], $v['winner'], $v['ending']]);
        $this->move($code, $a, ['left'], 409);
        self::assertSame('lose', $this->api('GET', '/versus', token: $a)[1]['matches'][0]['result']);
        self::assertSame('win', $this->api('GET', '/versus', token: $b)[1]['matches'][0]['result']);
    }

    public function testForfeitAndTimeout(): void
    {
        [$a, $b, $code] = $this->start();
        [, $v] = $this->api('POST', "/versus/$code/forfeit", token: $a);
        self::assertSame([1, 'forfeit'], [$v['winner'], $v['ending']]);

        [$a, $b, $code] = $this->start();
        $this->move($code, $a, ['left']);
        $this->db->executeStatement('UPDATE versus SET updated_at = ? WHERE code = ?', [(new \DateTimeImmutable('-4 days'))->format('Y-m-d H:i:s'), $code]);
        [, $v] = $this->api('GET', "/versus/$code", token: $a);
        self::assertSame(['done', 0, 'timeout'], [$v['status'], $v['winner'], $v['ending']], 'le joueur 1 n\'a pas joué à temps');
    }

    public function testChallengeByNameRespectsTheSettingAndCanBeDeclined(): void
    {
        $a = $this->guest();
        $b = $this->guest();
        $bId = (int) $this->db->fetchOne('SELECT MAX(id) FROM user');
        self::assertSame(422, $this->api('POST', '/versus/settings', ['challengeFrom' => 'aliens'], $b)[0]);
        self::assertSame(204, $this->api('POST', '/versus/settings', ['challengeFrom' => 'nobody'], $b)[0]);
        self::assertSame('nobody', $this->api('GET', '/versus', token: $b)[1]['challengeFrom']);
        self::assertSame(403, $this->api('POST', '/versus', ['opponent' => $bId], $a)[0], 'personne');
        $this->api('POST', '/versus/settings', ['challengeFrom' => 'friends'], $b);
        self::assertSame(403, $this->api('POST', '/versus', ['opponent' => $bId], $a)[0], 'amis seulement');
        $this->api('POST', '/versus/settings', ['challengeFrom' => 'everyone'], $b);

        [$status, $v] = $this->api('POST', '/versus', ['opponent' => $bId], $a);
        self::assertSame(201, $status, json_encode($v));
        self::assertSame(['open', 0], [$v['status'], $v['seat']]);
        self::assertSame($v['code'], $this->api('POST', '/versus', ['opponent' => $bId], $a)[1]['code'], 'déjà un duel entre eux');
        self::assertSame(409, $this->api('POST', "/versus/{$v['code']}/join", token: $this->guest())[0], 'réservé au joueur défié');
        $list = $this->api('GET', '/versus', token: $b)[1]['matches'];
        self::assertSame([true, $v['code']], [$list[0]['invited'], $list[0]['code']]);

        [, $d] = $this->api('POST', "/versus/{$v['code']}/forfeit", token: $b);
        self::assertSame(['done', null, 'declined'], [$d['status'], $d['winner'], $d['ending']]);
        self::assertSame([], $this->api('GET', '/versus', token: $b)[1]['matches'], 'le refus disparaît chez lui');
        self::assertSame('declined', $this->api('GET', '/versus', token: $a)[1]['matches'][0]['result']);

        // Accepté, joué, puis revanche
        [, $v] = $this->api('POST', '/versus', ['opponent' => $bId], $a);
        [, $v] = $this->api('POST', "/versus/{$v['code']}/join", token: $b);
        self::assertSame(['playing', 1], [$v['status'], $v['seat']]);
        $this->api('POST', "/versus/{$v['code']}/forfeit", token: $a);
        [$status, $r] = $this->api('POST', "/versus/{$v['code']}/rematch", token: $b);
        self::assertSame([201, 0, 'open'], [$status, $r['seat'], $r['status']]);
        self::assertNotSame($v['code'], $r['code']);
    }

    public function testFiveChallengesPerDayAndTheBoardSaysWhoCanBeChallenged(): void
    {
        $a = $this->guest();
        $ids = [];
        foreach (range(1, 6) as $i) {
            $t = $this->guest();
            $ids[] = (int) $this->db->fetchOne('SELECT MAX(id) FROM user');
            $this->win($t, 'tuto-pas', 'move:4');
        }
        $this->api('POST', '/versus/settings', ['challengeFrom' => 'nobody'], $t);
        $board = $this->api('GET', '/rankings/weekly', token: $a)[1]['entries'];
        $open = array_column($board, 'challenge', 'id');
        self::assertTrue($open[$ids[0]]);
        self::assertFalse($open[$ids[5]], 'personne');
        $this->db->executeStatement('UPDATE versus SET status = ? WHERE 1', ['done']);
        foreach (array_slice($ids, 0, 5) as $i => $id) {
            self::assertSame(201, $this->api('POST', '/versus', ['opponent' => $id], $a)[0]);
            $this->db->executeStatement('UPDATE versus SET status = ? WHERE 1', ['done']);
        }
        $this->api('POST', '/versus/settings', ['challengeFrom' => 'everyone'], $t);
        self::assertSame(429, $this->api('POST', '/versus', ['opponent' => $ids[5]], $a)[0]);
    }

    public function testChallengedPlayerGetsAnEmailThenOneForHisTurn(): void
    {
        [$status, $data] = $this->api('POST', '/auth/register', ['email' => 'noe@example.com', 'password' => 'robot-de-test-1', 'displayName' => 'Noé', 'newsOptIn' => true]);
        self::assertSame(201, $status, json_encode($data));
        $b = $data['tokens']['accessToken'];
        $bId = (int) $this->db->fetchOne("SELECT id FROM user WHERE email = 'noe@example.com'");
        $a = $this->guest();
        $this->db->executeStatement("UPDATE user SET display_name = 'Kiro' WHERE id = (SELECT id FROM (SELECT MAX(id) AS id FROM user) t)");
        [, $v] = $this->api('POST', '/versus', ['opponent' => $bId], $a);
        $at = (new \DateTimeImmutable('tomorrow 15:00', new \DateTimeZone('Europe/Paris')));
        $back = fn (string $ago) => $this->db->executeStatement('UPDATE versus SET updated_at = ? WHERE code = ?', [$at->modify($ago)->setTimezone(new \DateTimeZone(date_default_timezone_get()))->format('Y-m-d H:i:s'), $v['code']]);
        $pass = function (string $when = '') use ($at): array {
            static::getContainer()->get('services_resetter')->reset();
            static::getContainer()->get(NewsMail::class)->sendDue($when ? $at->modify($when) : $at, false);

            return array_values(array_filter(self::getMailerMessages(), static fn ($m) => $m instanceof Email));
        };
        $back('-5 minutes');
        self::assertSame([], $pass(), 'on laisse le temps de le voir en jouant');
        $back('-1 hour');
        self::assertSame([], $pass('+7 hours'), 'pas la nuit (22 h)');
        $mails = $pass();
        self::assertCount(1, $mails, 'sans attendre son heure habituelle');
        self::assertStringContainsString('Kiro te défie', $mails[0]->getSubject());
        self::assertStringContainsString('#versus/'.$v['code'], (string) $mails[0]->getTextBody());
        self::assertSame([], $pass('+21 hours'), 'une seule fois par défi');

        $this->api('POST', "/versus/{$v['code']}/join", token: $b);
        $this->api('POST', "/versus/{$v['code']}/moves", ['block' => ['k' => 'left']], $a);
        $back('+1 day');
        $mails = $pass('+1 day 1 hour');
        self::assertCount(1, $mails);
        self::assertStringContainsString('À toi de jouer contre Kiro', $mails[0]->getSubject());
    }

    /** Fiche publique d'un joueur : de quoi le connaître et le défier, rien de personnel. */
    public function testPlayerCardShowsPublicInfoAndWhetherHeCanBeChallenged(): void
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        // $b est le dernier compte créé
        $row = $this->db->fetchAssociative('SELECT id FROM user ORDER BY id DESC LIMIT 1');
        [$status, $card] = $this->api('GET', "/community/players/{$row['id']}", token: $a);
        self::assertSame(200, $status, json_encode($card));
        self::assertSame(['wins' => 0, 'losses' => 0, 'draws' => 0], $card['duels']);
        self::assertSame(['none', true, false], [$card['friend'], $card['challenge'], $card['me']]);
        self::assertArrayNotHasKey('email', $card);
        self::assertSame(['current', 'best'], array_keys($card['streak']));

        $this->api('POST', '/versus/settings', ['challengeFrom' => 'nobody'], $b);
        self::assertFalse($this->api('GET', "/community/players/{$row['id']}", token: $a)[1]['challenge']);
        self::assertTrue($this->api('GET', "/community/players/{$row['id']}", token: $b)[1]['me']);
        self::assertSame(404, $this->api('GET', '/community/players/999999', token: $a)[0]);
    }

    public function testBipBotAcceptsAtOnceAndAnswersEachMove(): void
    {
        $a = $this->guest();
        foreach (range(1, VersusService::MAX_OPEN) as $i) {
            $this->api('POST', '/versus', [], $a);
        }
        [$status, $v] = $this->api('POST', '/versus', ['bot' => true], $a);
        self::assertSame(201, $status, json_encode($v));
        self::assertSame(['playing', 0, true, true], [$v['status'], $v['seat'], $v['players'][1]['bot'], $v['players'][1]['online']]);
        $v = $this->move($v['code'], $a, ['left']);
        self::assertCount(2, $v['moves'], 'Bip-Bot a répondu');
        self::assertSame(0, $v['turn']);
        self::assertSame($v['code'], $this->api('POST', '/versus', ['bot' => true], $a)[1]['code'], 'un seul entraînement à la fois');

        [, $v] = $this->api('POST', "/versus/{$v['code']}/forfeit", token: $a);
        [$status, $again] = $this->api('POST', "/versus/{$v['code']}/rematch", token: $a);
        self::assertSame([201, 'playing', true], [$status, $again['status'], $again['players'][1]['bot']]);
        self::assertSame(404, $this->api('GET', '/community/players/'.$this->db->fetchOne('SELECT id FROM user WHERE bot = 1'), token: $a)[0], 'pas de fiche pour le robot');
    }

    public function testStuckPlayerAsksAStrongerOneAndGetsTheFirstBlock(): void
    {
        [$asker, $helper] = [$this->guest(), $this->guest()];
        $ids = $this->db->fetchFirstColumn('SELECT id FROM user ORDER BY id DESC LIMIT 2');
        [$helperId, $askerId] = array_map('intval', $ids);
        $this->win($helper, 'tuto-pas', 'move:4');
        self::assertNull($this->api('GET', "/community/players/$helperId", token: $asker)[1]['help'], 'pas encore bloqué');

        foreach ([1, 2] as $i) {
            $this->db->executeStatement("INSERT INTO game_event (name, user_id, mode, ref, detail, created_at) VALUES ('program_failed', ?, 'adventure', 'tuto-pas', 'notOnExit', NOW())", [$askerId]);
        }
        [, $card] = $this->api('GET', "/community/players/$helperId", token: $asker);
        self::assertSame('tuto-pas', $card['help']['level']);
        self::assertNull($this->api('GET', "/community/players/$askerId", token: $helper)[1]['help'], 'on ne demande qu\'à plus fort que soi');

        [$status, $hint] = $this->api('POST', "/community/players/$helperId/help", token: $asker);
        self::assertSame(201, $status, json_encode($hint));
        self::assertSame(['k' => 'move', 'n' => 4], array_diff_key($hint['block'], ['id' => 1]));

        // Lui est prévenu, avec la demande d'ami ; il accepte, ils sont amis
        $alerts = $this->api('GET', '/me/alerts', token: $helper)[1]['alerts'];
        self::assertSame('helpAsked', $alerts[0]['kind']);
        self::assertNotNull($alerts[0]['friendId']);
        $this->api('POST', "/friends/{$alerts[0]['friendId']}/accept", token: $helper);
        self::assertSame('friend', $this->api('GET', "/community/players/$helperId", token: $asker)[1]['friend']);
        self::assertSame(204, $this->api('POST', "/me/alerts/help/{$alerts[0]['id']}", token: $helper)[0]);
        self::assertSame([], $this->api('GET', '/me/alerts', token: $helper)[1]['alerts']);
        self::assertSame('helpGiven', $this->api('GET', '/me/alerts', token: $asker)[1]['alerts'][0]['kind']);
    }

    public function testUnansweredChallengeIsPostponedForBoth(): void
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        $bId = (int) $this->db->fetchOne('SELECT id FROM user ORDER BY id DESC LIMIT 1');
        [, $v] = $this->api('POST', '/versus', ['opponent' => $bId], $a);
        self::assertSame([], $this->api('GET', '/me/alerts', token: $a)[1]['alerts']);
        $this->db->executeStatement('UPDATE versus SET created_at = ? WHERE code = ?', [(new \DateTimeImmutable('-3 hours'))->format('Y-m-d H:i:s'), $v['code']]);
        self::assertSame('duelPostponed', $this->api('GET', '/me/alerts', token: $a)[1]['alerts'][0]['kind']);
        self::assertSame(['duelWaiting', $v['code']], array_values(array_intersect_key($this->api('GET', '/me/alerts', token: $b)[1]['alerts'][0], ['kind' => 1, 'code' => 1])));
    }
}
