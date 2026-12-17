<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

/** Certificat final, portfolio, collections, bibliothèque paginée et concours. */
final class CommunityTest extends ApiTestCase
{
    private const LEVEL = ['map' => ['....E', '  c  '], 'start' => [0, 0], 'dir' => 0, 'traps' => [], 'palette' => ['move', 'left', 'right']];

    private function creation(string $token, string $name): string
    {
        [$status, $c] = $this->api('POST', '/creations', self::LEVEL + ['name' => $name, 'program' => self::blocks('move:2 right move:1 left left move:1 right move:2')], $token);
        self::assertSame(201, $status, json_encode($c));

        return $c['code'];
    }

    private function mark(string $code, string $status): void
    {
        $this->db->executeStatement('UPDATE puzzle SET status = ? WHERE code = ?', [$status, $code]);
    }

    /** Réussit tous les niveaux en base, sans les rejouer. */
    private function finishAdventure(int $except = 0): void
    {
        $this->db->executeStatement("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT u.id, l.id, 2, 3, '[]', 1, NOW(), NOW() FROM `user` u JOIN level l WHERE l.id <> ?", [$except]);
    }

    public function testFinalCertificateNeedsTheWholeAdventure(): void
    {
        $t = $this->guest();
        $last = (int) $this->db->fetchOne('SELECT MAX(id) FROM level');
        $this->finishAdventure($last);
        $badge = fn () => array_values(array_filter($this->api('GET', '/me/profile', token: $t)[1]['badges'], static fn (array $b) => $b['id'] === 'graduate'))[0];
        self::assertFalse($badge()['earned'], 'il manque une mission');
        self::assertSame(404, $this->api('PUT', '/me/certificates/graduate', token: $t)[0]);

        $this->db->executeStatement("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT id, $last, 2, 3, '[]', 1, NOW(), NOW() FROM `user`");
        $b = $badge();
        $levels = (int) $this->db->fetchOne('SELECT COUNT(*) FROM level');
        self::assertTrue($b['earned']);
        self::assertSame([2 * $levels, 3 * $levels], [$b['certificate']['stars'], $b['certificate']['maxStars']]);
        self::assertSame(2 * $levels, array_sum(array_column($b['certificate']['worlds'], 'stars')));
        $code = $this->api('PUT', '/me/certificates/graduate', token: $t)[1]['shared']['graduate'];
        self::assertSame('graduate', $this->api('GET', "/certificates/$code")[1]['badge']);
    }

    public function testPortfolioIsPublicOnlyWhileShared(): void
    {
        $t = $this->guest();
        $this->win($t, 'tuto-pas', 'move:4');
        $this->db->executeStatement("INSERT INTO user_badge (user_id, badge, earned_at) SELECT id, 'sequence', '2026-12-01 10:00:00' FROM `user`");
        [$public, $private] = [$this->creation($t, 'Montrée'), $this->creation($t, 'Cachée')];
        $this->mark($public, 'public');
        self::assertNull($this->api('GET', '/me/portfolio', token: $t)[1]['code'], 'privé par défaut');
        $code = $this->api('PUT', '/me/portfolio', token: $t)[1]['code'];
        self::assertSame($code, $this->api('PUT', '/me/portfolio', token: $t)[1]['code'], 'le lien ne change pas');

        [$status, $p] = $this->api('GET', "/portfolios/$code");
        self::assertSame(200, $status, json_encode($p));
        self::assertEqualsCanonicalizing(['player', 'avatar', 'level', 'stars', 'maxStars', 'missions', 'missionsTotal', 'certificates', 'creations', 'records'], array_keys($p));
        self::assertSame([1, 3], [$p['missions'], $p['stars']]);
        self::assertSame([['sequence', null]], array_map(static fn (array $c) => [$c['badge'], $c['code']], $p['certificates']), 'un certificat privé n\'a pas de lien');
        self::assertSame([$public], array_column($p['creations'], 'code'));
        self::assertStringNotContainsString($private, json_encode($p));

        $cert = $this->api('PUT', '/me/certificates/sequence', token: $t)[1]['shared']['sequence'];
        self::assertSame($cert, $this->api('GET', "/portfolios/$code")[1]['certificates'][0]['code']);
        self::assertSame(204, $this->api('DELETE', '/me/portfolio', token: $t)[0]);
        self::assertSame(404, $this->api('GET', "/portfolios/$code")[0]);
    }

    public function testCollectionsOnlyShowAllowedMissions(): void
    {
        [$a, $b] = [$this->guest(), $this->guest()];
        [$mine, $second, $theirs] = [$this->creation($a, 'Une'), $this->creation($a, 'Deux'), $this->creation($b, 'Trois')];
        $body = ['name' => 'Mon monde', 'puzzles' => [$second, $mine]];
        foreach ([[$mine], [$mine, $mine], [$mine, $theirs], [$mine, 'INCONNUE'], [$mine, 3], 'x'] as $bad) {
            self::assertSame(422, $this->api('POST', '/collections', ['puzzles' => $bad] + $body, $a)[0], json_encode($bad));
        }
        self::assertSame(422, $this->api('POST', '/collections', ['name' => 'http://x.fr'] + $body, $a)[0]);
        [$status, $c] = $this->api('POST', '/collections', $body, $a);
        self::assertSame(201, $status, json_encode($c));
        self::assertSame([$second, $mine], array_column($c['missions'], 'code'), 'dans l\'ordre choisi');

        $this->mark($theirs, 'public');
        self::assertSame(404, $this->api('PUT', "/collections/{$c['code']}", $body, $b)[0]);
        self::assertSame(200, $this->api('PUT', "/collections/{$c['code']}", ['puzzles' => [$mine, $theirs]] + $body, $a)[0]);
        [, $seen] = $this->api('GET', "/collections/{$c['code']}", token: $b);
        self::assertSame([false, [null, 3]], [$seen['mine'], array_column($seen['missions'], 'stars')], 'sa propre réussite');
        $this->mark($theirs, 'private');
        self::assertSame([$mine], array_column($this->api('GET', "/collections/{$c['code']}", token: $b)[1]['missions'], 'code'), 'retirée de la bibliothèque : elle quitte la collection');

        self::assertSame(404, $this->api('DELETE', "/collections/{$c['code']}", token: $b)[0]);
        self::assertSame(204, $this->api('DELETE', "/collections/{$c['code']}", token: $a)[0]);
        self::assertSame([], $this->api('GET', '/collections', token: $a)[1]['collections']);
    }

    public function testLibraryHasPages(): void
    {
        $t = $this->guest();
        $this->creation($t, 'Modèle');
        $this->db->executeStatement("UPDATE puzzle SET status = 'public'");
        $columns = 'source, difficulty, engine_version, optimal_blocks, definition, reference, content, owner_id, status, created_at';
        for ($i = 0; $i < 30; ++$i) {
            $this->db->executeStatement("INSERT INTO puzzle (code, $columns) SELECT ?, $columns FROM puzzle ORDER BY id LIMIT 1", ["COPIE$i"]);
        }
        [, $one] = $this->api('GET', '/creations/library', token: $t);
        [, $two] = $this->api('GET', '/creations/library?page=2', token: $t);
        self::assertSame([30, true, 1, false], [\count($one['creations']), $one['more'], \count($two['creations']), $two['more']]);
    }

    public function testContestFromEntryToWinner(): void
    {
        [$player, $other, $admin] = [$this->guest(), $this->guest(), $this->guest()];
        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');
        $day = static fn (string $d) => (new \DateTimeImmutable($d, new \DateTimeZone('Europe/Paris')))->format('Y-m-d');
        $text = ['name' => 'Cristaux', 'story' => 'Une mission qui brille.'];
        $contest = ['texts' => ['fr' => $text, 'en' => $text], 'needs' => ['crystal'], 'startsOn' => $day('today'), 'endsOn' => $day('+3 days'), 'reward' => 300];
        self::assertSame(403, $this->api('POST', '/admin/contests', $contest, $player)[0]);
        foreach ([['endsOn' => $day('-1 day')], ['needs' => ['laser']], ['reward' => 5], ['texts' => ['fr' => $text]], ['startsOn' => 'demain']] as $bad) {
            self::assertSame(422, $this->api('POST', '/admin/contests', $bad + $contest, $admin)[0], json_encode($bad));
        }
        $soon = $this->api('POST', '/admin/contests', ['startsOn' => $day('+1 day')] + $contest, $admin)[1]['contests'][0]['id'];
        self::assertSame([], $this->api('GET', '/contests', token: $player)[1]['contests'], 'pas encore commencé');
        self::assertSame([], $this->api('DELETE', "/admin/contests/$soon", token: $admin)[1]['contests']);

        $id = $this->api('POST', '/admin/contests', ['needs' => ['door']] + $contest, $admin)[1]['contests'][0]['id'];
        $code = $this->creation($player, 'Brillante');
        $entry = "/contests/$id/entry";
        self::assertSame(403, $this->api('PUT', $entry, ['puzzle' => $code], $player)[0], 'compte nécessaire');
        $this->db->executeStatement('UPDATE `user` SET guest = 0');
        self::assertSame(422, $this->api('PUT', $entry, ['puzzle' => $code], $player)[0], 'pas de porte');
        $this->api('PUT', "/admin/contests/$id", $contest, $admin);
        self::assertSame(404, $this->api('PUT', $entry, ['puzzle' => $code], $other)[0], 'pas sa mission');
        [$status, $d] = $this->api('PUT', $entry, ['puzzle' => $code], $player);
        self::assertSame(200, $status, json_encode($d));
        self::assertSame('pending', $d['contests'][0]['mine']['status']);
        $this->api('PUT', $entry, ['puzzle' => $code], $player);
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM contest_entry'));
        self::assertSame([], $this->api('GET', '/contests', token: $other)[1]['contests'][0]['entries'], 'cachée avant vérification');
        $this->api('PATCH', "/admin/creations/$code", ['status' => 'public'], $admin);
        self::assertSame([$code], array_column($this->api('GET', '/contests', token: $other)[1]['contests'][0]['entries'], 'code'));

        $choose = fn () => $this->api('PUT', "/admin/contests/$id/winner", ['puzzle' => $code], $admin)[0];
        self::assertSame(409, $choose(), 'pas encore fini');
        $this->db->executeStatement('UPDATE contest SET starts_on = ?, ends_on = ?', [$day('-5 days'), $day('-1 day')]);
        self::assertSame(409, $this->api('DELETE', $entry, token: $player)[0], 'fini : on ne change plus rien');
        self::assertSame(409, $this->api('DELETE', "/admin/contests/$id", token: $admin)[0], 'a des participations');
        self::assertSame([200, 409], [$choose(), $choose()]);
        self::assertSame(300, (int) $this->db->fetchOne("SELECT SUM(amount) FROM xp_event WHERE kind = 'contest'"));
        self::assertSame($code, $this->api('GET', '/contests', token: $other)[1]['contests'][0]['winner']);
    }

    public function testSharedItemsFollowTheGuestIntoTheAccount(): void
    {
        $guest = $this->guest();
        $puzzles = [$this->creation($guest, 'Une'), $this->creation($guest, 'Deux')];
        $collection = $this->api('POST', '/collections', ['name' => 'Mon monde', 'puzzles' => $puzzles], $guest)[1]['code'];
        $portfolio = $this->api('PUT', '/me/portfolio', token: $guest)[1]['code'];
        $account = ['email' => 'suite@example.test', 'password' => bin2hex(random_bytes(8))];
        self::assertSame(201, $this->api('POST', '/auth/register', $account + ['displayName' => 'Ami'])[0]);
        $token = $this->api('POST', '/auth/login', $account, $guest)[1]['tokens']['accessToken'];
        self::assertTrue($this->api('GET', "/collections/$collection", token: $token)[1]['mine']);
        self::assertSame($portfolio, $this->api('GET', '/me/portfolio', token: $token)[1]['code']);
    }
}
