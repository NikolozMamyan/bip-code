<?php

namespace App\Game\Generator;

use App\Game\ProgramValidator;
use App\Game\Simulator;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Fabrique des missions à partir de familles de modèles (pas de hasard total) : chaque famille construit une carte
 * ET le programme qui la résout, puis le simulateur du serveur le rejoue dans tous les tirages. Un modèle qui ne
 * passe pas est jeté et retiré avec une autre variante de la même graine.
 *
 * Même famille + difficulté + mode + graine + VERSION = même mission. Changer une règle ici : incrémenter VERSION
 * (les missions déjà créées gardent leur définition en base).
 */
final class PuzzleGenerator
{
    public const VERSION = 1;
    public const FAMILIES = ['route', 'stairs', 'code', 'traps', 'maze', 'laser', 'drones', 'lists'];
    public const MAX_DIFFICULTY = 5;
    private const ATTEMPTS = 60;
    private const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

    private Randomizer $rng;

    public function __construct(
        private readonly Simulator $simulator,
        private readonly ProgramValidator $validator,
    ) {}

    /** @param string|null $mode 'debug' : programme de départ erroné ; 'optimize' : pas de limite de blocs */
    public function generate(string $family, int $difficulty, int $seed, ?string $mode = null): GeneratedPuzzle
    {
        if (!\in_array($family, self::FAMILIES, true)) {
            throw new \InvalidArgumentException("Famille inconnue : $family");
        }
        $difficulty = max(1, min(self::MAX_DIFFICULTY, $difficulty));
        for ($attempt = 0; $attempt < self::ATTEMPTS; ++$attempt) {
            $this->rng = new Randomizer(new Mt19937(crc32("$family|$difficulty|$mode|$seed|$attempt")));
            $made = match ($family) {
                'route' => $this->route($difficulty, $mode === 'optimize'),
                'stairs' => $this->stairs($difficulty),
                'code' => $this->code($difficulty),
                'traps' => $this->traps($difficulty),
                'maze' => $this->maze($difficulty),
                'laser' => $this->laser($difficulty),
                'drones' => $this->drones($difficulty),
                'lists' => $this->lists($difficulty),
            };
            if ($made === null) {
                continue;
            }
            [$definition, $reference, $max] = $made;
            $definition += ['conds' => [], 'worlds' => [new \stdClass()]];
            // Même forme en mémoire qu'après un passage en JSON
            $definition = json_decode(json_encode($definition), true);
            $count = $this->check($definition, $reference);
            if ($count === null) {
                continue;
            }
            if ($mode === 'debug') {
                $starter = $this->sabotage($definition, $reference, $difficulty);
                if ($starter === null) {
                    continue;
                }
                $definition['starter'] = $starter;
                $max = $count + 2;
            }

            return new GeneratedPuzzle($family, $difficulty, $seed, $definition, $reference, $count, $mode === 'optimize' ? null : $max);
        }

        throw new \RuntimeException("Aucune mission valide pour $family/$difficulty/$seed");
    }

    /** Nombre de blocs de la solution si la mission est jouable et non triviale, sinon null. */
    private function check(array $definition, array $reference): ?int
    {
        [, $count] = $this->validator->validate($definition, $reference);
        if (!$this->simulator->runAllWorlds($definition, $reference)->success) {
            return null;
        }
        // « Avancer tout droit » ne doit jamais suffire
        $straight = [$this->move(9), $this->move(9)];

        return $this->simulator->runAllWorlds($definition, $straight)->success ? null : $count;
    }

    /* ---------- Familles ---------- */

    /** Séquences : un chemin qui tourne, avec des cristaux. */
    private function route(int $d, bool $withLoops): ?array
    {
        $path = $this->walk($d + 1, 4);
        if ($path === null) {
            return null;
        }
        $grid = $this->floor($path['cells']);
        $inner = \array_slice($path['cells'], 1, -1);
        foreach ($this->pick($inner, min(\count($inner), 1 + intdiv($d, 2))) as [$x, $y]) {
            $grid["$x,$y"] = 'c';
        }

        return [
            $this->board($grid, $path['cells']) + ['palette' => $withLoops ? ['move', 'left', 'right', 'repeat'] : ['move', 'left', 'right']],
            $this->program($path['segments']),
            null,
        ];
    }

    /** Boucles : un motif qui se répète (escalier, sauts, double escalier). */
    private function stairs(int $d): ?array
    {
        $kind = $d >= 4 ? 'double' : ($this->int(0, 2) === 0 ? 'hops' : 'steps');
        if ($kind === 'hops') {
            $a = $this->int(1, 2);
            $n = $a === 1 ? $this->int(3, 4) : 3;
            $row = '.'.str_repeat(str_repeat('.', $a).' .', $n);
            $row[0] = 'R';
            $row[\strlen($row) - 1] = 'E';
            $body = [$this->move($a), ['k' => 'jump']];

            return [['map' => [$row], 'start' => [0, 0], 'palette' => ['move', 'jump', 'left', 'right', 'repeat']], [$this->repeat($n, $body)], $d >= 3 ? 3 : 5];
        }
        $flip = $this->int(0, 1) === 1;
        $turns = $flip ? ['left', 'right'] : ['right', 'left'];
        $flights = $kind === 'double' ? 2 : 1;
        $cells = [[0, 0]];
        $corners = [];
        $program = [];
        [$x, $y] = [0, 0];
        for ($f = 0; $f < $flights; ++$f) {
            $a = $this->int(1, 2);
            $b = $this->int(1, 2);
            $n = $flights === 2 ? $this->int(2, 3) : ($b === 2 ? 3 : $this->int(3, 4));
            $vy = ($flip ? -1 : 1) * ($f ? -1 : 1);
            for ($r = 0; $r < $n; ++$r) {
                for ($i = 0; $i < $a; ++$i) {
                    $cells[] = [++$x, $y];
                }
                for ($i = 0; $i < $b; ++$i) {
                    $y += $vy;
                    $cells[] = [$x, $y];
                }
                $corners[] = [$x, $y];
            }
            $t = $f ? array_reverse($turns) : $turns;
            $program[] = $this->repeat($n, [$this->move($a), ['k' => $t[0]], $this->move($b), ['k' => $t[1]]]);
        }
        $grid = $this->floor($cells);
        if ([$x, $y] === [0, 0] || ($grid["$x,$y"] ?? '') === '') {
            return null;
        }
        array_pop($corners);
        foreach ($this->pick($corners, min(\count($corners), $d)) as [$cx, $cy]) {
            $grid["$cx,$cy"] = 'c';
        }
        $count = 5 * $flights;

        return [$this->board($grid, $cells) + ['palette' => ['move', 'left', 'right', 'repeat']], $program, $d >= 3 ? $count : $count + 2];
    }

    /** Variables : lire un code qui change à chaque tirage, puis ouvrir la porte. */
    private function code(int $d): ?array
    {
        $path = $this->walk(1 + intdiv($d, 2) + ($d > 1 ? 1 : 0), 5);
        if ($path === null) {
            return null;
        }
        $segments = $path['segments'];
        $long = array_keys(array_filter($segments, static fn (array $s) => $s['n'] >= 3));
        if (!$long) {
            return null;
        }
        $at = $long[$this->int(0, \count($long) - 1)];
        $door = $this->int(2, $segments[$at]['n'] - 1);
        $offset = array_sum(array_column(\array_slice($segments, 0, $at), 'n'));
        $grid = $this->floor($path['cells']);
        [$dx, $dy] = $path['cells'][$offset + $door];
        $grid["$dx,$dy"] = 'D';
        // Terminal à côté du départ, s'il y a la place
        [$sx, $sy] = $path['cells'][0];
        foreach ([[0, -1], [0, 1]] as [$ox, $oy]) {
            $k = ($sx + $ox).','.($sy + $oy);
            if (!isset($grid[$k])) {
                $grid[$k] = 'T';
                break;
            }
        }
        $program = [['k' => 'read']];
        foreach ($segments as $i => $s) {
            if ($s['turn'] !== null) {
                $program[] = ['k' => $s['turn']];
            }
            if ($i === $at) {
                array_push($program, $this->move($door - 1), ['k' => 'open'], $this->move($s['n'] - $door + 1));
            } else {
                $program[] = $this->move($s['n']);
            }
        }
        $codes = [];
        while (\count($codes) < 3) {
            $codes[$this->int(100, 999)] = true;
        }

        return [
            $this->board($grid, $path['cells']) + [
                'palette' => ['read', 'setvar', 'move', 'left', 'right', 'open'],
                'worlds' => array_map(static fn (int $c) => ['code' => $c], array_keys($codes)),
            ],
            $program,
            null,
        ];
    }

    /** Conditions : des pièges qui changent de place. */
    private function traps(int $d): ?array
    {
        $length = $this->int(7, 8) + $d;
        $worlds = [];
        while (\count($worlds) < 3) {
            $traps = [];
            for ($x = $this->int(1, 3); $x <= $length - 2; $x += $this->int(2, 4)) {
                $traps[] = $x;
            }
            $worlds[implode(',', $traps)] = ['traps' => $traps];
        }
        $row = str_repeat('.', $length);
        $row[0] = 'R';
        $row[$length - 1] = 'E';

        return [
            ['map' => [$row], 'start' => [0, 0], 'palette' => ['move', 'jump', 'cond', 'loopwhile'], 'conds' => ['trapA', 'clearA'], 'worlds' => array_values($worlds)],
            [$this->while([$this->cond('trapA', [['k' => 'jump']], [$this->move(1)])])],
            $d >= 3 ? 5 : 6,
        ];
    }

    /** Algorithmes : un seul programme pour trois couloirs différents (il faut réagir aux murs). */
    private function maze(int $d): ?array
    {
        $turn = $this->int(0, 1) ? 'left' : 'right';
        $withTraps = $d >= 4;
        $worlds = [];
        for ($guard = 0; \count($worlds) < 3 && $guard < 30; ++$guard) {
            $world = $this->spiral($turn, min(5, 2 + $d), $withTraps);
            if ($world !== null) {
                $worlds[json_encode($world)] = $world;
            }
        }
        if (\count($worlds) < 3) {
            return null;
        }
        $worlds = array_values($worlds);
        // Même taille de plateau pour les trois cartes
        $w = max(array_map(static fn (array $o) => \strlen($o['map'][0]), $worlds));
        $h = max(array_map(static fn (array $o) => \count($o['map']), $worlds));
        foreach ($worlds as &$o) {
            $o['map'] = array_pad(array_map(static fn (string $r) => str_pad($r, $w, '#'), $o['map']), $h, str_repeat('#', $w));
        }
        unset($o);
        $walk = $this->cond('wallA', [['k' => $turn]], [$this->move(1)]);
        $program = [$this->while([$withTraps ? $this->cond('trapA', [['k' => 'jump']], [$walk]) : $walk])];

        return [
            [
                'map' => $worlds[0]['map'],
                'start' => $worlds[0]['start'],
                'palette' => $withTraps ? ['move', 'jump', 'left', 'right', 'cond', 'loopwhile'] : ['move', 'left', 'right', 'cond', 'loopwhile'],
                'conds' => $withTraps ? ['wallA', 'trapA'] : ['wallA'],
                'worlds' => $worlds,
            ],
            $program,
            $withTraps ? 7 : 5,
        ];
    }

    /** Couloir en spirale qui tourne toujours du même côté. */
    private function spiral(string $turn, int $segments, bool $traps): ?array
    {
        $len = [$this->int(3, 7), $this->int(2, 5)];
        for ($i = 2; $i < $segments; ++$i) {
            $max = $i === 2 ? $len[0] : $len[$i - 2] - 2;
            if ($max < 1) {
                break;
            }
            $len[] = $this->int($i === 2 ? min(2, $max) : 1, $max);
        }
        [$x, $y, $dir] = [0, 0, 0];
        $cells = [[0, 0]];
        $straight = [];
        foreach ($len as $i => $n) {
            if ($i) {
                $dir = ($dir + ($turn === 'right' ? 1 : 3)) % 4;
            }
            for ($k = 1; $k <= $n; ++$k) {
                $x += self::DIRS[$dir][0];
                $y += self::DIRS[$dir][1];
                $cells[] = [$x, $y];
                if ($k < $n) {
                    $straight[] = [$x, $y];
                }
            }
        }
        $grid = $this->floor($cells);
        if (\count($grid) !== \count($cells)) {
            return null;
        }
        $board = $this->board($grid, $cells, '#', 1);
        if (\strlen($board['map'][0]) > 10 || \count($board['map']) > 8) {
            return null;
        }
        $world = ['map' => $board['map'], 'start' => $board['start']];
        if ($traps) {
            $minX = min(array_column($cells, 0)) - 1;
            $minY = min(array_column($cells, 1)) - 1;
            $chosen = [];
            foreach ($this->rng->shuffleArray($straight) as [$cx, $cy]) {
                $near = array_filter($chosen, static fn (array $c) => abs($c[0] - $cx) + abs($c[1] - $cy) < 2);
                if (!$near && \count($chosen) < 2) {
                    $chosen[] = [$cx, $cy];
                }
            }
            if (!$chosen) {
                return null;
            }
            $world['trapsAt'] = array_map(static fn (array $c) => [$c[0] - $minX, $c[1] - $minY], $chosen);
        }

        return $world;
    }

    /** Synchronisation : passer sous des tourelles quand elles rechargent. */
    private function laser(int $d): ?array
    {
        $length = $this->int(6, 7) + intdiv($d, 2);
        $columns = [];
        for ($x = $this->int(2, 3); $x < $length - 1 && \count($columns) < 1 + intdiv($d, 2); $x += $this->int(2, 3)) {
            $columns[] = $x;
        }
        $patterns = ['-~*', '--~*', '-~**', '--~**'];
        $turrets = array_map(fn (int $x) => [
            'at' => [$x, 0], 'dir' => 1, 'pattern' => $patterns[$this->int(0, 3)], 'phase' => $this->int(0, 3),
        ], $columns);
        $top = str_repeat('#', $length);
        foreach ($columns as $x) {
            $top[$x] = 'X';
        }
        $bottom = str_repeat('.', $length);
        $bottom[0] = 'R';
        $bottom[$length - 1] = 'E';
        $definition = ['map' => [$top, $bottom], 'start' => [0, 1], 'turrets' => $turrets];

        if ($d >= 4) {
            // Le moment du tir change : il faut un détecteur plutôt qu'un calcul
            return [
                $definition + ['palette' => ['move', 'wait', 'loopwhile', 'cond'], 'conds' => ['laserA'], 'worlds' => [['phase' => 0], ['phase' => 1], ['phase' => 2]]],
                [$this->while([$this->cond('laserA', [['k' => 'wait', 'n' => 1]], [$this->move(1)])])],
                5,
            ];
        }
        $program = $this->solveTiming($turrets, $length);
        if ($program === null || \count($program) < ($d === 1 ? 2 : 3) || \count($program) > 3 + $d) {
            return null;
        }

        return [$definition + ['palette' => ['move', 'wait']], $program, \count($program) + 1];
    }

    /** Plus court programme avancer / attendre (parcours en largeur sur position × temps). */
    private function solveTiming(array $turrets, int $length): ?array
    {
        $fires = static function (int $x, int $t) use ($turrets): bool {
            foreach ($turrets as $tu) {
                $n = \strlen($tu['pattern']);
                if ($tu['at'][0] === $x && $tu['pattern'][($t + $tu['phase']) % $n] === '*') {
                    return true;
                }
            }

            return false;
        };
        $queue = [[0, 0, []]];
        $seen = ['0,0' => true];
        while ($queue) {
            [$x0, $t0, $program] = array_shift($queue);
            foreach (['move', 'wait'] as $k) {
                if ($program && end($program)['k'] === $k) {
                    continue;
                }
                [$x, $t] = [$x0, $t0];
                for ($n = 1; $n <= 9 && $t < 40; ++$n) {
                    if ($k === 'move' && $fires(++$x, $t)) {
                        break;
                    }
                    if ($fires($x, ++$t)) {
                        break;
                    }
                    $next = [...$program, ['k' => $k, 'n' => $n]];
                    if ($x === $length - 1) {
                        return $next;
                    }
                    if (!isset($seen["$x,$t,$k"]) && \count($next) < 8) {
                        $seen["$x,$t,$k"] = true;
                        $queue[] = [$x, $t, $next];
                    }
                }
            }
        }

        return null;
    }

    /** Capteurs : des drones qui ne sont jamais au même endroit. */
    private function drones(int $d): ?array
    {
        $count = 1 + intdiv($d, 2);
        $drones = [];
        $x = $this->int(3, 5);
        for ($i = 0; $i < $count; ++$i) {
            $to = $x + $this->int(1, 2);
            $drones[] = ['from' => [$x, 0], 'to' => [$to, 0], 'phase' => $this->int(0, 3)];
            $x = $to + $this->int(2, 3);
        }
        $length = $x + 1;
        if ($length > 16) {
            return null;
        }
        $row = str_repeat('.', $length);
        $row[0] = 'R';
        $row[$length - 1] = 'E';

        return [
            ['map' => [$row], 'start' => [0, 0], 'palette' => ['move', 'zap', 'loopwhile', 'cond'], 'conds' => ['droneA'], 'worlds' => [['phase' => 0], ['phase' => 1], ['phase' => 2]], 'drones' => $drones],
            [$this->while([$this->cond('droneA', [['k' => 'zap']], [$this->move(1)])])],
            5,
        ];
    }

    /** Listes : un message différent à chaque tirage, à lire nombre par nombre. */
    private function lists(int $d): ?array
    {
        if ($d <= 2 && $this->int(0, 2) === 0) {
            return $this->rightKey($d);
        }
        $append = $d >= 4;
        $reverse = $d === 3 || $d === 5;
        $base = $this->pick([1, 2, 3, $this->int(1, 2)], $append || $d === 1 ? 3 : $this->int(3, 4));
        $last = $append ? $this->int(1, 3) : null;
        $legs = [];
        for ($guard = 0; \count($legs) < 3 && $guard < 30; ++$guard) {
            $p = $this->rng->shuffleArray($base);
            $legs[implode(',', $p)] = $p;
        }
        if (\count($legs) < 3) {
            return null;
        }
        $jumps = $d === 1 || $this->int(0, 1) === 1;
        $side = $this->int(1, 2);
        $up = $this->int(0, 1) === 1;
        $worlds = [];
        foreach ($legs as $p) {
            // Le message est donné à l'envers, et sans la dernière étape : au joueur de compléter la liste
            $way = $append ? ($reverse ? [$last, ...$p] : [...$p, $last]) : $p;
            $world = $jumps ? $this->hopWay($way) : $this->stepWay($way, $side, $up, $d);
            $worlds[] = $world + ['list' => $reverse ? array_reverse($p) : $p];
        }
        if (\strlen($worlds[0]['map'][0]) > 16 || \count($worlds[0]['map']) > 8) {
            return null;
        }
        $turns = $up ? ['left', 'right'] : ['right', 'left'];
        $program = [['k' => 'readlist']];
        if ($append) {
            $program[] = ['k' => 'append', 'n' => $last];
        }
        if ($reverse) {
            $program[] = ['k' => 'reverse'];
        }
        $program[] = ['k' => 'foreach', 'body' => $jumps
            ? [['k' => 'movex'], ['k' => 'jump']]
            : [['k' => 'movex'], ['k' => $turns[0]], $this->move($side), ['k' => $turns[1]]]];

        return [
            [
                'map' => $worlds[0]['map'],
                'start' => $worlds[0]['start'],
                'palette' => [...($jumps ? ['move', 'jump'] : ['move', 'left', 'right']), 'readlist', ...($append ? ['append'] : []), ...($d >= 3 ? ['reverse'] : []), 'foreach', 'movex'],
                'worlds' => $worlds,
            ],
            $program,
            \count($program) + ($jumps ? 3 : 5),
        ];
    }

    /** Ligne droite : après chaque nombre du message, un piège à sauter. */
    private function hopWay(array $way): array
    {
        $x = 0;
        $traps = [];
        foreach ($way as $n) {
            $traps[] = [$x + $n + 1, 1];
            $x += $n + 2;
        }

        return ['map' => ['T'.str_repeat(' ', $x), str_repeat('.', $x).'E'], 'start' => [0, 1], 'trapsAt' => $traps];
    }

    /** Escalier dont chaque palier a la longueur donnée par le message. */
    private function stepWay(array $way, int $side, bool $up, int $crystals): array
    {
        [$x, $y] = [0, 0];
        $cells = [[0, 0]];
        $corners = [];
        foreach ($way as $n) {
            for ($i = 0; $i < $n; ++$i) {
                $cells[] = [++$x, $y];
            }
            for ($i = 0; $i < $side; ++$i) {
                $cells[] = [$x, $y += $up ? -1 : 1];
            }
            $corners[] = [$x, $y];
        }
        array_pop($corners);
        $grid = $this->floor($cells);
        foreach (\array_slice($corners, 0, $crystals) as [$cx, $cy]) {
            $grid["$cx,$cy"] = 'c';
        }
        $grid['0,'.($up ? -1 : 1)] = 'T';

        return $this->board($grid, $cells);
    }

    /** Une seule clé du message ouvre la porte : les essayer une par une. */
    private function rightKey(int $d): array
    {
        $door = $this->int(3, 4 + $d);
        $length = $door + $this->int(3, 4);
        $row = str_repeat('.', $length);
        $row[0] = 'R';
        $row[$door] = 'D';
        $row[$length - 1] = 'E';
        $worlds = [];
        for ($i = 0; $i < 3; ++$i) {
            $keys = $this->pick(range(1, 9), 2 + $d);
            $worlds[] = ['list' => $keys, 'code' => $keys[$i % \count($keys)]];
        }

        return [
            ['map' => ['T'.str_repeat(' ', $length - 1), $row], 'start' => [0, 1], 'palette' => ['move', 'readlist', 'foreach', 'cond', 'openx'], 'conds' => ['fitX'], 'worlds' => $worlds],
            [$this->move($door - 1), ['k' => 'readlist'], ['k' => 'foreach', 'body' => [$this->cond('fitX', [['k' => 'openx']], [])]], $this->move($length - $door)],
            7,
        ];
    }

    /* ---------- Mode Debug ---------- */

    /** Programme de départ : la solution avec une erreur (deux à partir de la difficulté 4), qui échoue vraiment. */
    private function sabotage(array $definition, array $reference, int $d): ?array
    {
        for ($try = 0; $try < 25; ++$try) {
            $broken = $reference;
            for ($e = 0; $e < ($d >= 4 ? 2 : 1); ++$e) {
                $nodes = [];
                $this->collect($broken, $nodes);
                $node = &$nodes[$this->int(0, \count($nodes) - 1)];
                switch ($node['k']) {
                    case 'move':
                    case 'wait':
                    case 'repeat':
                        $node['n'] = max(1, min(9, $node['n'] + ($this->int(0, 1) ? 1 : -1)));
                        break;
                    case 'left':
                        $node['k'] = 'right';
                        break;
                    case 'right':
                        $node['k'] = 'left';
                        break;
                    case 'append':
                        $node['n'] = $node['n'] === 9 ? 8 : $node['n'] + 1;
                        break;
                    case 'movex':
                        $node = $this->move(2);
                        break;
                    case 'cond':
                        [$node['then'], $node['other']] = [$node['other'], $node['then']];
                        break;
                    case 'read':
                        $node = ['k' => 'setvar', 'v' => $this->int(100, 999)];
                        break;
                }
                unset($node, $nodes);
            }
            if ($broken !== $reference && !$this->simulator->runAllWorlds($definition, $broken)->success) {
                $id = 0;

                return $this->withIds($broken, $id);
            }
        }

        return null;
    }

    private function collect(array &$list, array &$out): void
    {
        foreach ($list as &$b) {
            $out[] = &$b;
            foreach (['body', 'then', 'other'] as $br) {
                if (isset($b[$br])) {
                    $this->collect($b[$br], $out);
                }
            }
        }
    }

    private function withIds(array $list, int &$id): array
    {
        foreach ($list as &$b) {
            $b['id'] = 's'.++$id;
            foreach (['body', 'then', 'other'] as $br) {
                if (isset($b[$br])) {
                    $b[$br] = $this->withIds($b[$br], $id);
                }
            }
        }

        return $list;
    }

    /* ---------- Outils ---------- */

    private function int(int $min, int $max): int
    {
        return $this->rng->getInt($min, $max);
    }

    private function pick(array $items, int $n): array
    {
        return \array_slice($this->rng->shuffleArray($items), 0, $n);
    }

    private function move(int $n): array
    {
        return ['k' => 'move', 'n' => $n];
    }

    private function repeat(int $n, array $body): array
    {
        return ['k' => 'repeat', 'n' => $n, 'body' => $body];
    }

    private function while(array $body): array
    {
        return ['k' => 'loopwhile', 'c' => 'notArr', 'body' => $body];
    }

    private function cond(string $c, array $then, array $other): array
    {
        return ['k' => 'cond', 'c' => $c, 'then' => $then, 'other' => $other];
    }

    /** Chemin qui ne se touche jamais : pas de raccourci possible. */
    private function walk(int $segments, int $maxLen): ?array
    {
        [$x, $y, $dir] = [0, 0, 0];
        $cells = [[0, 0]];
        $used = ['0,0' => true];
        $out = [];
        for ($i = 0; $i < $segments; ++$i) {
            $turn = null;
            if ($i) {
                $turn = $this->int(0, 1) ? 'left' : 'right';
                $dir = ($dir + ($turn === 'right' ? 1 : 3)) % 4;
            }
            $n = $this->int(2, $maxLen);
            for ($k = 0; $k < $n; ++$k) {
                $from = "$x,$y";
                $x += self::DIRS[$dir][0];
                $y += self::DIRS[$dir][1];
                foreach (self::DIRS as [$dx, $dy]) {
                    $near = ($x + $dx).','.($y + $dy);
                    if ($near !== $from && isset($used[$near])) {
                        return null;
                    }
                }
                $used["$x,$y"] = true;
                $cells[] = [$x, $y];
            }
            $out[] = ['turn' => $turn, 'n' => $n];
        }
        $w = max(array_column($cells, 0)) - min(array_column($cells, 0)) + 1;
        $h = max(array_column($cells, 1)) - min(array_column($cells, 1)) + 1;

        return $w > 11 || $h > 7 ? null : ['cells' => $cells, 'segments' => $out];
    }

    private function program(array $segments): array
    {
        $out = [];
        foreach ($segments as $s) {
            if ($s['turn'] !== null) {
                $out[] = ['k' => $s['turn']];
            }
            $out[] = $this->move($s['n']);
        }

        return $out;
    }

    /** @return array<string, string> cases de sol, par « x,y » */
    private function floor(array $cells): array
    {
        $grid = [];
        foreach ($cells as [$x, $y]) {
            $grid["$x,$y"] = '.';
        }

        return $grid;
    }

    /** Carte rognée au plus juste : départ sur la première case, sortie sur la dernière. */
    private function board(array $grid, array $cells, string $empty = ' ', int $margin = 0): array
    {
        [$sx, $sy] = $cells[0];
        [$ex, $ey] = $cells[\count($cells) - 1];
        $grid["$sx,$sy"] = 'R';
        $grid["$ex,$ey"] = 'E';
        $points = array_map(static fn (string $k) => array_map('intval', explode(',', $k)), array_keys($grid));
        $minX = min(array_column($points, 0)) - $margin;
        $minY = min(array_column($points, 1)) - $margin;
        $w = max(array_column($points, 0)) - $minX + 1 + $margin;
        $h = max(array_column($points, 1)) - $minY + 1 + $margin;
        $map = array_fill(0, $h, str_repeat($empty, $w));
        foreach ($grid as $k => $ch) {
            [$x, $y] = array_map('intval', explode(',', $k));
            $map[$y - $minY][$x - $minX] = $ch;
        }

        return ['map' => $map, 'start' => [$sx - $minX, $sy - $minY]];
    }
}
