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
        if ($depth >= 3 && in_array($k, ['repeat', 'loopwhile', 'cond', 'func', 'funcx', 'foreach'], true)) {
            $k = 'move';
        }
        $b = ['k' => $k];
        if (in_array($k, ['move', 'wait', 'repeat', 'append', 'callx'], true)) {
            $b['n'] = $rng->getInt(1, $k === 'repeat' ? 5 : 4);
        }
        if ($k === 'list') {
            $b['l'] = array_map(static fn () => $rng->getInt(1, 9), array_fill(0, $rng->getInt(0, 4), 0));
        }
        if ($k === 'item') {
            $b['v'] = $rng->getInt(0, 3);
        }
        if ($k === 'calc') {
            $b += ['op' => ['+', '-', '*', '//'][$rng->getInt(0, 3)], 'n' => $rng->getInt(1, 4)];
        }
        if ($k === 'setr') {
            $b['v'] = $rng->getInt(0, 9);
        }
        if ($k === 'setvar') {
            $b['v'] = $rng->getInt(0, 999);
        }
        if (in_array($k, ['repeat', 'loopwhile', 'func', 'funcx', 'foreach'], true)) {
            $b['body'] = $random($palette, $conds, $depth + 1);
        }
        if ($k === 'loopwhile') {
            // Les comparaisons ne se tirent que dans les missions qui en ont : les anciens cas ne bougent pas
            $loops = ['notArr', ...array_values(array_intersect($conds, ['gtN', 'ltN', 'eqN', 'gtR', 'ltR']))];
            $b['c'] = $loops[count($loops) > 1 ? $rng->getInt(0, count($loops) - 1) : 0];
        }
        if ($k === 'cond') {
            $b['c'] = $conds[$rng->getInt(0, count($conds) - 1)];
            $b['then'] = $random($palette, $conds, $depth + 1);
            $b['other'] = $rng->getInt(0, 1) ? $random($palette, $conds, $depth + 1) : [];
        }
        if (in_array($b['c'] ?? '', ['gtN', 'ltN', 'eqN'], true)) {
            $b['n'] = $rng->getInt(0, 5);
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
// Ordre figé : un nouveau monde s'ajoute à $later, pour que les programmes tirés au sort des cas existants ne bougent pas
$later = ['cargo'];
$recent = ['e-marches', 'e-profondeurs', 'z-fonction', 'a-traduire'];
foreach (['tutorial', 'world1', 'world2', 'echo'] as $track) {
    foreach (json_decode(file_get_contents(dirname(__DIR__)."/content/$track.json"), true)['levels'] as $l) {
        if (!in_array($l['slug'], $recent, true)) {
            $levels[$l['slug']] = [$l['definition'], []];
        }
    }
}
$generate = static function (string $family) use (&$levels, $generator): void {
    foreach ([1, 3, 5] as $d) {
        $p = $generator->generate($family, $d, 1000 + $d, 'debug');
        $levels["gen-$family-$d"] = [$p->definition, [$p->reference, $p->definition['starter']]];
    }
};
array_map($generate, array_diff(PuzzleGenerator::FAMILIES, ['lists']));
// Carte complète : toutes les mécaniques au même endroit, départ tourné
$levels['mix'] = [[
    'map' => ['X.Tc..#', 'R.D.G.M', '.u.c.F.', '.d...PE'], 'start' => [0, 1], 'dir' => 1, 'doorCode' => 7,
    'palette' => ['move', 'left', 'right', 'jump', 'open', 'setvar', 'repeat', 'loopwhile', 'cond', 'read', 'activate', 'wait', 'zap'],
    'conds' => ['sigG', 'sigR', 'trapA', 'clearA', 'notArr', 'wallA', 'laserA', 'droneA'],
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

$append = static function (string $track, bool $new = false) use (&$levels, $recent): void {
    $solutions = json_decode(file_get_contents(__DIR__."/fixtures/$track-solutions.json"), true);
    foreach (json_decode(file_get_contents(dirname(__DIR__)."/content/$track.json"), true)['levels'] as $l) {
        if (in_array($l['slug'], $recent, true) === $new) {
            $levels[$l['slug']] = [$l['definition'], [$solutions[$l['slug']]]];
        }
    }
};
array_map($append, $later);
$b = static fn (string $k, array $o = []) => ['k' => $k] + $o;
$each = static fn (array ...$body) => ['k' => 'foreach', 'body' => $body];
[$x, $read, $flip] = [$b('movex'), $b('readlist'), $b('reverse')];
$add = static fn (int $n) => ['k' => 'append', 'n' => $n];
$levels['cible-liste'] = [[
    'map' => ['R........DE'], 'start' => [0, 0], 'list' => [1, 2], 'doorCode' => 7,
    'palette' => ['move', 'jump', 'list', 'readlist', 'append', 'reverse', 'item', 'foreach', 'movex', 'openx', 'open', 'setvar', 'cond', 'repeat', 'func', 'call'],
    'conds' => ['fitX', 'clearA'], 'worlds' => [[], ['list' => [3, 1, 4]], ['list' => [], 'code' => 5]],
], [
    [$x], [$each($x)], [$add(2)], [$flip], [$b('item', ['v' => 0])], [$b('openx')],
    [$b('list', ['l' => []]), $each($x), $x],
    [$read, $b('item', ['v' => 1]), $x, $b('item', ['v' => 2]), $x],
    [$read, $flip, $add(5), $each($x)], [$read, $add(5), $flip, $each($x)],
    // Après la boucle, x garde sa dernière valeur ; une boucle voit les ajouts faits pendant qu'elle tourne
    [$read, $each($x), $x], [$b('list', ['l' => [1]]), $each($x, $add(1))], [$b('list', ['l' => [1]]), $each($add(1))],
    // Remplacer la liste pendant la boucle ne change pas la boucle en cours ; la retourner, si
    [$read, $each($x, $b('list', ['l' => [9, 9, 9]])), $b('item', ['v' => 0]), $x], [$read, $each($flip, $x)],
    [$read, $each($each($x))], [$move(8), $b('list', ['l' => [5, 7]]), $each($b('openx'))],
    [$move(8), $b('list', ['l' => [5, 7, 4]]), $each($b('cond', ['c' => 'fitX', 'then' => [$b('openx')], 'other' => []])), $move(2)],
    [$b('func', ['body' => [$b('movex')]]), $read, $each($call)], [$move(8), $b('setvar', ['v' => 7]), $b('openx')], [$move(8), $b('list', ['l' => [7]]), $each($b('open'))],
]];

// Calculs et comparaisons, après tout le reste
array_map($append, ['zenith', 'dedale']);
$levels['cible-calcul'] = [[
    'map' => ['......#', '.uTD.E.', '.......'], 'start' => [0, 0], 'doorCode' => 4, 'list' => [3, 1, 4],
    'palette' => ['move', 'left', 'right', 'jump', 'scan', 'calc', 'setr', 'addr', 'inc', 'keep', 'mover', 'movex', 'openx', 'readlist', 'item', 'foreach', 'cond', 'repeat', 'loopwhile', 'func', 'call'],
    'conds' => ['gtN', 'ltN', 'eqN', 'gtR', 'ltR', 'fitX', 'clearA'], 'worlds' => [['safe' => 'haut'], ['safe' => 'bas', 'trapsAt' => [[3, 0]]], ['start' => [4, 1], 'dir' => 2], ['start' => [6, 2], 'dir' => 3]],
], [
    [$b('scan'), $x], [$b('mover')], [$b('keep')], [$b('addr')], [$b('inc')], [$b('calc', ['op' => '+', 'n' => 1])], [$b('setr', ['v' => 2]), $b('addr')],
    [$b('setr', ['v' => 3]), $b('inc'), $b('mover')],
    // Division entière d'un nombre négatif : arrondie vers le bas, comme en Python ; avancer d'un nombre négatif ne fait rien
    [$b('scan'), $b('calc', ['op' => '-', 'n' => 9]), $b('calc', ['op' => '//', 'n' => 2]), $x, $b('calc', ['op' => '+', 'n' => 5]), $x],
    // Débordement, et comparaison avec une boîte vide
    [$b('scan'), $b('calc', ['op' => '+', 'n' => 2]), $b('repeat', ['n' => 9, 'body' => [$b('calc', ['op' => '*', 'n' => 9])]])],
    [$b('cond', ['c' => 'gtN', 'n' => 1, 'then' => [], 'other' => []])], [$b('scan'), $b('cond', ['c' => 'ltR', 'then' => [], 'other' => []])],
    [$b('scan'), $b('loopwhile', ['c' => 'gtN', 'n' => 0, 'body' => [$b('move', ['n' => 1]), $b('calc', ['op' => '-', 'n' => 1])]])],
    [$b('scan'), $b('loopwhile', ['c' => 'eqN', 'n' => 5, 'body' => [$b('right')]])],
]];

// Paramètres et valeurs de retour, toujours après le reste
$generate('lists');
foreach (['echo', 'zenith', 'dedale'] as $track) {
    $append($track, true);
}
$fx = static fn (array ...$body) => ['k' => 'funcx', 'body' => $body];
$cx = static fn (int $n) => ['k' => 'callx', 'n' => $n];
[$ret, $get, $mr, $scan] = [$b('ret'), $b('getr'), $b('mover'), $b('scan')];
$double = $b('calc', ['op' => '*', 'n' => 2]);
$levels['cible-parametre'] = [[
    'map' => ['.......E', '.......#', '........'], 'start' => [0, 0],
    'palette' => ['move', 'left', 'right', 'funcx', 'callx', 'ret', 'getr', 'func', 'call', 'scan', 'calc', 'setr', 'keep', 'movex', 'mover', 'cond', 'repeat', 'loopwhile'],
    'conds' => ['gtN', 'ltN', 'gtR'], 'worlds' => [[], ['start' => [0, 2]], ['start' => [2, 1], 'trapsAt' => [[5, 1]]]],
], [
    // x n'existe que pendant l'appel ; celui du programme ne change pas
    [$fx($x), $cx(3), $cx(4)], [$fx($x), $cx(2), $x], [$scan, $fx($double), $cx(2), $x], [$scan, $b('func', ['body' => [$double]]), $call, $x],
    // Mauvaise façon d'appeler, « return » hors d'une fonction, fonction sans réponse
    [$fx($x), $call], [$b('func', ['body' => [$move(1)]]), $cx(2)], [$cx(2)], [$ret], [$scan, $ret], [$scan, $fx($double), $get], [$get], [$b('func', ['body' => [$ret]]), $call],
    [$scan, $b('func', ['body' => [$ret]]), $call, $x],
    // « return » arrête la fonction, même au milieu d'une boucle
    [$fx($b('calc', ['op' => '//', 'n' => 2]), $ret, $move(9)), $scan, $get, $mr, $x],
    [$fx($b('repeat', ['n' => 5, 'body' => [$move(1), $b('cond', ['c' => 'ltN', 'n' => 5, 'then' => [$ret], 'other' => []])]])), $cx(3), $cx(7)],
    [$fx($b('loopwhile', ['c' => 'gtN', 'n' => 0, 'body' => [$b('calc', ['op' => '-', 'n' => 1]), $ret]])), $b('repeat', ['n' => 3, 'body' => [$scan, $get, $mr]])],
    // Une fonction qui s'appelle elle-même
    [$fx($move(1), $cx(2)), $cx(2)], [$fx($b('cond', ['c' => 'gtN', 'n' => 0, 'then' => [$move(1), $b('calc', ['op' => '-', 'n' => 1]), $get], 'other' => []]), $ret), $cx(4)],
]];

// Comètes et bouclier, toujours après le reste : Bip arrêté sur une cible reçoit une comète à l'action suivante, sauf bouclier()
[$sh, $coming] = [$b('shield'), static fn (array $then, array $other = []) => ['k' => 'cond', 'c' => 'cometA', 'then' => $then, 'other' => $other]];
$levels['cible-comete'] = [[
    'map' => ['R...c..E', '.##..#..'], 'start' => [0, 0], 'cometsAt' => [[2, 0], [4, 0]],
    'palette' => ['move', 'left', 'right', 'jump', 'wait', 'shield', 'zap', 'repeat', 'loopwhile', 'cond', 'func', 'call'],
    'conds' => ['cometA', 'notArr', 'droneA', 'trapA'],
    'worlds' => [[], ['cometsAt' => [[1, 0], [2, 0], [5, 0]]], ['cometsAt' => [], 'trapsAt' => [[5, 0]]], ['cometsAt' => [[0, 0], [3, 0]], 'phase' => 1]],
    'drones' => [['from' => [7, 1], 'to' => [3, 1]]],
], [
    [$move(7)], [$move(2), $sh, $move(1), $sh, $move(4)], [$sh, $sh, $sh], [$b('wait', ['n' => 3])], [$move(1), $b('jump')], [$move(2), $b('left')],
    [$b('loopwhile', ['c' => 'notArr', 'body' => [$coming([$sh], [$move(1)])]])],
    [$b('repeat', ['n' => 8, 'body' => [$coming([$sh]), $move(1)]])],
    [$b('func', ['body' => [$coming([$sh], [$move(1)])]]), $b('repeat', ['n' => 9, 'body' => [$call]])],
    [$coming([$move(1)], [$sh]), $move(7)], [$b('wait', ['n' => 2]), $sh, $move(1), $sh, $move(6)],
]];

// Escorte, toujours à la fin : Nova et Zoé marchent dans les pas de Bip et obéissent aux ordres ; drone, blindé (2 tirs), sentinelle (voit 3 cases)
$on = static fn (string $k) => ['k' => $k];
$levels['cible-escorte'] = [[
    'map' => ['..........', '.#........', '..........', '....##....', '..........', '.........E'], 'start' => [2, 0],
    'agents' => [['at' => [1, 0]], ['at' => [0, 0]]],
    'drones' => [['from' => [5, 0], 'to' => [5, 2]], ['from' => [3, 2], 'to' => [8, 2], 'kind' => 'tank'], ['from' => [9, 1], 'to' => [9, 1], 'kind' => 'sentry', 'dir' => 2], ['from' => [0, 4], 'to' => [6, 4]]],
    'palette' => ['move', 'left', 'right', 'wait', 'zap', 'jump', 'repeat', 'loopwhile', 'cond', 'func', 'call', 'nova', 'zoe'],
    'conds' => ['droneA', 'notArr', 'wallA'],
    'worlds' => [[], ['phase' => 1], ['phase' => 2]],
], [
    [$on('nova'), $on('zoe'), $move(7), $b('right'), $move(5)],
    [$move(7)], [$move(9)], [$move(3), $on('nova'), $move(4)],
    [$on('nova'), $b('repeat', ['n' => 6, 'body' => [$move(1), $b('wait', ['n' => 1])]])],
    [$on('nova'), $on('zoe'), $b('wait', ['n' => 9]), $b('right'), $move(5), $b('left'), $move(7)],
    [$b('right'), $move(2), $on('zoe'), $on('nova'), $b('loopwhile', ['c' => 'notArr', 'body' => [['k' => 'cond', 'c' => 'droneA', 'then' => [$b('zap')], 'other' => [$move(1)]]]])],
    [$on('nova'), $b('right'), $move(2), $b('left'), $b('left'), $move(2), $b('right'), $move(1), $b('wait', ['n' => 4])],
    [$on('zoe'), $on('zoe'), $b('jump'), $move(2)],
    [$b('right'), $move(1), $b('left'), $move(7)], [$b('right'), $move(1), $b('left'), $move(4), $on('nova'), $move(3)],
    [$on('nova'), $on('zoe'), $b('right'), $move(1), $b('left'), $move(5), $b('wait', ['n' => 3]), $move(2)],
]];
$levels['cible-escorte-solo'] = [[
    'map' => ['......', '.##...', '.....E'], 'start' => [1, 0], 'agents' => [['at' => [0, 0], 'dir' => 0]],
    'drones' => [['from' => [3, 0], 'to' => [3, 2], 'kind' => 'tank'], ['from' => [5, 0], 'to' => [5, 0], 'kind' => 'sentry', 'dir' => 1]],
    'palette' => ['move', 'left', 'right', 'wait', 'zap', 'repeat', 'cond', 'nova', 'zoe'],
    'conds' => ['droneA', 'notArr'],
    'worlds' => [[], ['phase' => 2]],
], [
    [$on('zoe')], [$on('nova'), $move(4), $b('right'), $move(2)],
    [$b('zap'), $b('zap'), $move(4)], [$on('nova'), $b('wait', ['n' => 6]), $move(4), $b('right'), $move(2)],
]];

$cases = [];
foreach ($levels as $name => [$definition, $programs]) {
    for ($i = 0; $i < (['mix' => 160, 'cible-liste' => 200, 'cible-calcul' => 300, 'cible-parametre' => 300, 'cible-comete' => 300, 'cible-escorte' => 400, 'cible-escorte-solo' => 150][$name] ?? 14); ++$i) {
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
