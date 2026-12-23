<?php

namespace App\Tests\Api;

use App\Game\Simulator;
use App\Service\CourseService;
use App\Service\GameCatalog;
use App\Tests\ApiTestCase;

/** Parcours de l'offre Famille : chaque mission est faisable, s'ouvre au bon moment, et ne donne aucun avantage dans les classements. */
final class CourseTest extends ApiTestCase
{
    private string $token;
    private int $me;

    protected function setUp(): void
    {
        parent::setUp();
        static::getContainer()->get(CourseService::class)->sync();
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('courses', 1), ('arena', 1)");
        $this->token = $this->guest();
        $this->me = (int) $this->db->fetchOne('SELECT id FROM `user`');
    }

    private function family(): void
    {
        $this->db->executeStatement("INSERT INTO entitlement (user_id, plan, source, cancelled, created_at) VALUES (?, 'family', 'admin', 0, '2026-01-01')", [$this->me]);
    }

    private function play(string $code): array
    {
        return $this->api('POST', "/puzzles/$code/completions", ['program' => $this->reference($code)], $this->token);
    }

    public function testEveryMissionIsSolvedByItsReference(): void
    {
        $seen = [];
        foreach (static::getContainer()->get(GameCatalog::class)->get('courses')['courses'] as $c) {
            foreach ($c['missions'] as $m) {
                [, $count] = static::getContainer()->get(\App\Service\PuzzleService::class)->judge($m['definition'], $m['maxBlocks'], $m['reference']);
                $run = (new Simulator())->runAllWorlds($m['definition'], $m['reference']);
                self::assertTrue($run->success, $m['code']);
                self::assertSame($m['optimalBlocks'], $count, $m['code']);
                self::assertSame(array_keys($m['content']['i18n']['fr']), array_keys($m['content']['i18n']['en']), $m['code']);
                self::assertMatchesRegularExpression('/^[A-Z0-9]{4,12}$/', $m['code']);
                $seen[] = $m['code'];
            }
        }
        self::assertSame($seen, array_unique($seen));
        self::assertCount(14, $seen);
    }

    public function testFreeMissionsThenTheOffer(): void
    {
        self::assertSame(403, $this->api('GET', '/puzzles/PYTHON02', token: $this->token)[0], 'dans l\'ordre');
        self::assertSame(200, $this->play('PYTHON01')[0]);
        [$status, $data] = $this->play('PYTHON02');
        self::assertSame([200, 3], [$status, $data['stars']], json_encode($data));

        foreach (['GET' => '/puzzles/PYTHON03', 'POST' => '/puzzles/PYTHON03/completions'] as $method => $path) {
            [$status, $data] = $this->api($method, $path, $method === 'POST' ? ['program' => $this->reference('PYTHON03')] : null, $this->token);
            self::assertSame([403, 'course_locked'], [$status, $data['error']['code'] ?? $data['code'] ?? null], json_encode($data));
        }

        $this->family();
        [$status, $data] = $this->api('GET', '/puzzles/PYTHON03', token: $this->token);
        self::assertSame([200, 'PYTHON04', 3], [$status, $data['puzzle']['course']['next'], $data['puzzle']['course']['num']]);
        self::assertSame(200, $this->play('PYTHON03')[0]);
        self::assertSame(403, $this->play('PYTHON05')[0]);

        // Offre arrêtée : ce qui est réussi reste, la suite se referme
        $this->db->executeStatement('DELETE FROM entitlement');
        self::assertSame(200, $this->play('PYTHON03')[0]);
        self::assertSame(403, $this->play('PYTHON04')[0]);
        $python = $this->api('GET', '/courses', token: $this->token)[1]['courses'][0];
        self::assertSame([true, true, true, false], array_slice(array_column($python['missions'], 'open'), 0, 4));
    }

    public function testNoAdvantageInBoardsDuelsOrCrystals(): void
    {
        self::assertSame(200, $this->play('PYTHON01')[0]);
        self::assertSame(200, $this->play('PYTHON01')[0]);
        self::assertSame('30', (string) $this->db->fetchOne("SELECT SUM(amount) FROM xp_event WHERE kind = 'course'"), 'une seule fois');
        self::assertSame(0, (int) $this->db->fetchOne('SELECT COUNT(*) FROM level_progress'));
        self::assertContains($this->api('POST', '/duels', ['missions' => [['puzzle' => 'PYTHON01']]], $this->token)[0], [403, 404, 409, 422]);
        self::assertSame(0, (int) $this->db->fetchOne('SELECT COUNT(*) FROM duel'));
        $this->db->executeStatement('UPDATE `user` SET guest = 0');
        foreach (['perfect', 'weekly'] as $kind) {
            [$status, $data] = $this->api('GET', "/rankings/$kind", token: $this->token);
            self::assertSame(200, $status, $kind);
            self::assertSame([], $data['entries'], $kind);
        }
    }

    public function testSeasonCostumeIsHiddenThenWon(): void
    {
        $this->family();
        $costume = fn () => array_column($this->api('GET', '/me/profile', token: $this->token)[1]['avatars'], 'unlocked', 'id')['comet'] ?? null;
        for ($i = 1; $i <= 6; ++$i) {
            self::assertNull($costume(), 'rien à réclamer avant');
            [$status, $data] = $this->play("COMETE0$i");
            self::assertSame(200, $status, json_encode($data));
            self::assertSame($i === 6 ? ['comets'] : [], array_map(static fn ($b) => $b['id'] ?? $b, $data['newBadges']));
        }
        self::assertTrue($costume());
        self::assertSame(200, $this->api('PATCH', '/me', ['avatar' => 'comet-solar'], $this->token)[0]);
        // L'offre s'arrête : le costume reste
        $this->db->executeStatement('DELETE FROM entitlement');
        self::assertTrue($costume());
    }

    public function testReloadKeepsResults(): void
    {
        $this->play('PYTHON01');
        static::getContainer()->get(CourseService::class)->sync();
        self::assertSame(1, (int) $this->db->fetchOne('SELECT COUNT(*) FROM puzzle_result'));
        $this->db->executeStatement("DELETE FROM feature_flag WHERE name = 'courses'");
        self::assertNotSame(200, $this->api('GET', '/courses', token: $this->token)[0]);
        self::assertNotSame(200, $this->api('GET', '/puzzles/PYTHON01', token: $this->token)[0]);
    }
}
