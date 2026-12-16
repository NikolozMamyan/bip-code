<?php

namespace App\Tests\Game;

use App\Game\InvalidProgramException;
use App\Game\ProgramValidator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Calculs et comparaisons : le serveur nettoie les blocs et refuse ce que la mission ne propose pas. */
final class ProgramValidatorTest extends TestCase
{
    private const DEF = ['palette' => ['calc', 'setr', 'cond', 'loopwhile', 'movex'], 'conds' => ['gtN', 'gtR', 'trapA']];

    public function testCleansCalculationsAndComparisons(): void
    {
        [$clean, $count] = (new ProgramValidator())->validate(self::DEF, [
            ['k' => 'calc', 'op' => '//', 'n' => 2, 'v' => 99],
            ['k' => 'loopwhile', 'c' => 'gtN', 'n' => 0, 'body' => [['k' => 'movex']]],
            ['k' => 'cond', 'c' => 'trapA', 'n' => 5, 'then' => [], 'other' => []],
        ]);
        self::assertSame(4, $count);
        self::assertSame([
            ['k' => 'calc', 'op' => '//', 'n' => 2],
            ['k' => 'loopwhile', 'c' => 'gtN', 'n' => 0, 'body' => [['k' => 'movex']]],
            ['k' => 'cond', 'c' => 'trapA', 'then' => [], 'other' => []],
        ], $clean);
    }

    public static function refused(): iterable
    {
        yield 'opération inconnue' => [['k' => 'calc', 'op' => '**', 'n' => 2], 'program.bad_operation'];
        yield 'division par zéro' => [['k' => 'calc', 'op' => '//', 'n' => 0], 'program.out_of_range'];
        yield 'départ trop grand' => [['k' => 'setr', 'v' => 10], 'program.out_of_range'];
        yield 'comparaison sans nombre' => [['k' => 'cond', 'c' => 'gtN', 'then' => [], 'other' => []], 'program.out_of_range'];
        yield 'comparaison absente de la mission' => [['k' => 'cond', 'c' => 'ltN', 'n' => 1, 'then' => [], 'other' => []], 'program.bad_condition'];
        yield 'boucle sur un capteur' => [['k' => 'loopwhile', 'c' => 'trapA', 'body' => []], 'program.bad_loop_condition'];
        yield 'boucle sur une comparaison absente' => [['k' => 'loopwhile', 'c' => 'ltR', 'body' => []], 'program.bad_loop_condition'];
    }

    #[DataProvider('refused')]
    public function testRefuses(array $block, string $message): void
    {
        $this->expectException(InvalidProgramException::class);
        $this->expectExceptionMessage($message);
        (new ProgramValidator())->validate(self::DEF, [$block]);
    }
}
