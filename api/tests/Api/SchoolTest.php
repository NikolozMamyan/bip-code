<?php

namespace App\Tests\Api;

use App\Tests\ApiTestCase;

/** Classes : licence, places et cloisonnement entre établissements. */
final class SchoolTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->db->executeStatement("INSERT INTO feature_flag (name, enabled) VALUES ('education', 1)");
    }

    /** Établissement avec un enseignant. @return array{0: string, 1: int} jeton de l'enseignant et id de l'établissement */
    private function school(string $name, int $seats): array
    {
        $admin = $this->guest();
        $this->db->executeStatement('UPDATE `user` SET admin = 1 ORDER BY id DESC LIMIT 1');
        $teacher = $this->guest();
        $code = $this->api('GET', '/friends', token: $teacher)[1]['code'];
        [$status, $d] = $this->api('POST', '/admin/schools', ['name' => $name, 'seats' => $seats, 'endsAt' => null], $admin);
        self::assertSame(200, $status, json_encode($d));
        $id = $d['schools'][0]['id'];
        self::assertSame(404, $this->api('POST', "/admin/schools/$id/teachers", ['code' => $code], $admin)[0], 'un invité ne peut pas enseigner');
        $this->db->executeStatement('UPDATE `user` SET guest = 0 WHERE invite_code = ?', [$code]);
        $this->api('POST', "/admin/schools/$id/teachers", ['code' => $code], $admin);

        return [$teacher, $id];
    }

    public function testOffByDefaultAndReservedToAdmins(): void
    {
        $t = $this->guest();
        self::assertSame(403, $this->api('GET', '/admin/schools', token: $t)[0]);
        self::assertSame(403, $this->api('POST', '/admin/schools', ['name' => 'Ma classe', 'seats' => 3], $t)[0]);
        $this->db->executeStatement('DELETE FROM feature_flag');
        self::assertSame(404, $this->api('GET', '/classes', token: $t)[0]);
    }

    public function testTeachersOnlySeeTheirOwnClasses(): void
    {
        [$ana, $schoolA] = $this->school('Collège A', 10);
        [$bob, $schoolB] = $this->school('Collège B', 10);
        self::assertSame(404, $this->api('POST', '/classes', ['school' => $schoolB, 'name' => 'Intrus'], $ana)[0]);
        [$status, $class] = $this->api('POST', '/classes', ['school' => $schoolA, 'name' => '6e B'], $ana);
        self::assertSame(201, $status, json_encode($class));
        $path = "/classes/{$class['code']}";

        $student = $this->guest();
        $this->win($student, 'tuto-pas', 'move:4');
        self::assertSame('Lou', $this->api('POST', "$path/join", ['alias' => 'Lou'], $student)[1]['learning'][0]['alias']);
        foreach ([$bob, $student] as $other) {
            self::assertSame(404, $this->api('GET', $path, token: $other)[0]);
            self::assertSame(404, $this->api('PATCH', $path, ['assignments' => ['tuto-pas']], $other)[0]);
        }
        self::assertSame(422, $this->api('PATCH', $path, ['assignments' => ['inconnu']], $ana)[0]);
        [, $r] = $this->api('PATCH', $path, ['assignments' => ['tuto-pas', 'tuto-virage']], $ana);
        self::assertSame([3, null], $r['students'][0]['assigned']);
        self::assertEqualsCanonicalizing(['id', 'alias', 'levels', 'stars', 'lastDay', 'assigned'], array_keys($r['students'][0]), 'ni compte ni programme');
        self::assertSame([['level' => 'tuto-pas', 'stars' => 3], ['level' => 'tuto-virage', 'stars' => null]], $this->api('GET', '/classes', token: $student)[1]['learning'][0]['assignments']);

        self::assertSame(404, $this->api('DELETE', "$path/students/{$r['students'][0]['id']}", token: $bob)[0]);
        self::assertSame([], $this->api('DELETE', "$path/students/{$r['students'][0]['id']}", token: $ana)[1]['students']);
        // Retiré de l'établissement : plus aucun accès à ses classes
        $this->db->executeStatement('DELETE FROM school_teacher WHERE school_id = ?', [$schoolA]);
        self::assertSame(404, $this->api('GET', $path, token: $ana)[0]);
        self::assertSame([], $this->api('GET', '/classes', token: $ana)[1]['teaching']);
    }

    public function testSeatsAndLicenceEnd(): void
    {
        [$teacher, $school] = $this->school('École', 1);
        [$one, $two] = array_map(fn (string $n) => $this->api('POST', '/classes', ['school' => $school, 'name' => $n], $teacher)[1]['code'], ['CM1', 'CM2']);
        [$lou, $max] = [$this->guest(), $this->guest()];
        self::assertSame(200, $this->api('POST', "/classes/$one/join", ['alias' => 'Lou'], $lou)[0]);
        self::assertSame(200, $this->api('POST', "/classes/$two/join", ['alias' => 'Lou'], $lou)[0], 'même élève, même place');
        self::assertSame(409, $this->api('POST', "/classes/$one/join", ['alias' => 'Max'], $max)[0]);
        self::assertSame(404, $this->api('POST', "/classes/$one/join", ['alias' => 'Prof'], $teacher)[0]);

        $this->db->executeStatement("UPDATE school SET ends_at = '2020-01-01', seats = 9");
        self::assertSame(403, $this->api('POST', "/classes/$one/join", ['alias' => 'Max'], $max)[0]);
        self::assertSame(403, $this->api('PATCH', "/classes/$one", ['assignments' => []], $teacher)[0]);
        self::assertFalse($this->api('GET', "/classes/$one", token: $teacher)[1]['open'], 'le suivi reste lisible');
        $this->api('DELETE', "/classes/$one/join", token: $lou);
        self::assertCount(1, $this->api('GET', '/classes', token: $lou)[1]['learning']);
    }
}
