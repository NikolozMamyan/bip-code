<?php

/**
 * Régénère tests/fixtures/engine.json : php tests/bin-engine-fixtures.php
 * Le même fichier est rejoué par PHP (EngineFixturesTest) et par le moteur du web (web/tests/engine.test.ts).
 * À relancer seulement après un changement VOULU des règles, avec Simulator::ENGINE_VERSION incrémenté.
 */

use App\Game\Generator\PuzzleGenerator;
use App\Game\ProgramValidator;
use App\Game\Simulator;
use Random\Engine\Mt19937;
use Random\Randomizer;

require dirname(__DIR__).'/vendor/autoload.php';

$rng = new Randomizer(new Mt19937(2026));
$sim = new Simulator();
$generator = new PuzzleGenerator($sim, new ProgramValidator());

$random = static function (array $palette, array $conds, int $depth) use (&$random, $rng): array {
    $out = [];
    for ($i = $rng->getInt(1, 5); $i > 0; --$i) {
        $k = $palette[$rng->getInt(0, count($palette) - 1)];
        if ($depth >= 3 && in_array($k, ['repeat', 'loopwhile', 'cond', 'func'], true)) {
            $k = 'move';
        }
        $b = ['k' => $k];
        if (in_array($k, ['move', 'wait', 'repeat'], true)) {
            $b['n'] = $rng->getInt(1, $k === 'repeat' ? 5 : 4);
        }
        if ($k === 'setvar') {
            $b['v'] = $rng->getInt(0, 999);
        }
        if (in_array($k, ['repeat', 'loopwhile', 'func'], true)) {
            $b['body'] = $random($palette, $conds, $depth + 1);
        }
        if ($k === 'loopwhile') {
            $b['c'] = 'notArr';
        }
        if ($k === 'cond') {
            $b['c'] = $conds[$rng->getInt(0, count($conds) - 1)];
            $b['then'] = $random($palette, $conds, $depth + 1);
            $b['other'] = $rng->getInt(0, 1) ? $random($palette, $conds, $depth + 1) : [];
        }
        $out[] = $b;
    }

    return $out;
};
$run = static function (array $definition, array $program) use ($sim): array {
    $runs = [];
    foreach ($definition['worlds'] ?: [[]] as $world) {
        $r = $sim->run($definition, $program, $world);
        $path = implode(';', array_map(static fn (int $t, array $p) => $t.':'.implode(',', $p), array_keys($r->path), $r->path));
        $runs[] = [$r->success, $r->reason, $r->cost, md5($path)];
    }

    return $runs;
};

$levels = [];
foreach (glob(dirname(__DIR__).'/content/*.json') as $file) {
    foreach (json_decode(file_get_contents($file), true)['levels'] as $l) {
        $levels[$l['slug']] = [$l['definition'], []];
    }
}
foreach (PuzzleGenerator::FAMILIES as $family) {
    foreach ([1, 3, 5] as $d) {
        $p = $generator->generate($family, $d, 1000 + $d, 'debug');
        $levels["gen-$family-$d"] = [$p->definition, [$p->reference, $p->definition['starter']]];
    }
}
// Carte complète : toutes les mécaniques au même endroit, départ tourné
$levels['mix'] = [[
    'map' => ['X.Tc..#', 'R.D.G.M', '.u.c.F.', '.d...PE'], 'start' => [0, 1], 'dir' => 1, 'doorCode' => 7,
    'palette' => ['move', 'left', 'right', 'jump', 'open', 'setvar', 'repeat', 'loopwhile', 'cond', 'read', 'activate', 'wait', 'zap'],
    'conds' => ProgramValidator::CONDITIONS,
    'worlds' => [['safe' => 'haut', 'signal' => 'vert', 'trapsAt' => [[4, 2]]], ['safe' => 'bas', 'signal' => 'rouge', 'phase' => 1, 'dir' => 0, 'code' => 9]],
    'turrets' => [['at' => [0, 0], 'dir' => 0, 'pattern' => '--~*'], ['at' => [0, 0], 'dir' => 1]],
    'drones' => [['from' => [3, 3], 'to' => [3, 1]], ['from' => [1, 2], 'to' => [1, 2], 'phase' => 1]],
], []];

$move = static fn (int $n) => ['k' => 'move', 'n' => $n];
$levels['cible-cristal'] = [['map' => ['R.E', 'c..'], 'start' => [0, 0], 'palette' => ['move', 'right'], 'conds' => [], 'worlds' => [[]]], [[$move(2)]]];
$levels['cible-code'] = [['map' => ['R.DE'], 'start' => [0, 0], 'doorCode' => 42, 'palette' => ['move', 'setvar', 'open'], 'conds' => [], 'worlds' => [[]]], [
    [$move(1), ['k' => 'setvar', 'v' => 41], ['k' => 'open']],
    [$move(1), ['k' => 'setvar', 'v' => 42], ['k' => 'open'], $move(2)],
    [$move(1), ['k' => 'open']],
]];

$call = ['k' => 'call'];
$levels['cible-fonction'] = [['map' => ['R....E'], 'start' => [0, 0], 'palette' => ['move', 'func', 'call', 'repeat'], 'conds' => [], 'worlds' => [[]]], [
    [$call],
    [['k' => 'func', 'body' => [$move(5)]]],
    [['k' => 'func', 'body' => [$move(1)]], $call, $call, $call, $call, $call],
    [['k' => 'func', 'body' => [$move(1), $call]], $call],
    [['k' => 'func', 'body' => [$call]], $call],
    [['k' => 'func', 'body' => [$move(1)]], $call, ['k' => 'func', 'body' => [$move(4)]], $call],
]];

$cases = [];
foreach ($levels as $name => [$definition, $programs]) {
    for ($i = 0; $i < ($name === 'mix' ? 160 : 14); ++$i) {
        $programs[] = $random($definition['palette'], $definition['conds'] ?: ['notArr'], 1);
    }
    unset($definition['starter']);
    $cases[] = ['name' => $name, 'definition' => $definition, 'programs' => array_map(static fn (array $p) => ['program' => $p, 'runs' => $run($definition, $p)], $programs)];
}
$json = json_encode(['engineVersion' => Simulator::ENGINE_VERSION, 'cases' => $cases], JSON_UNESCAPED_SLASHES);
file_put_contents(__DIR__.'/fixtures/engine.json', str_replace('{"name"', "\n{\"name\"", $json)."\n");
$reasons = [];
foreach ($cases as $c) foreach ($c['programs'] as $p) foreach ($p['runs'] as $r) $reasons[$r[1] ?: 'ok'] = ($reasons[$r[1] ?: 'ok'] ?? 0) + 1;
ksort($reasons);
echo json_encode($reasons), "\n";
