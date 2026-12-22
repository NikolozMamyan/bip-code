<?php

namespace App\Game;

/**
 * Duel de l'arène sur un seul plateau, chacun son tour, un bloc par tour.
 * Les cristaux (nombre impair) se ramassent ; quand il n'en reste plus sur la carte, le plus riche gagne.
 * Un zap qui touche l'autre lui ôte une vie, lui vole un cristal (les autres retournent à leur place) et le renvoie à sa base.
 * Un drone renvoie à la base sans ôter de vie. 3 vies perdues : K.O.
 * Seul le serveur applique ces règles : l'écran rejoue les images renvoyées par play().
 */
final class Duel
{
    public const BLOCKS = ['move', 'left', 'right', 'zap'];
    public const LIVES = 3;
    public const MAX_MOVE = 3;
    public const ZAP_RANGE = 3;
    public const MAX_TURNS = 25;
    /** Un drone zappé revient à son départ après ce nombre de coups */
    public const DRONE_OFF = 4;
    private const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

    /** État de départ : chaque Bip à sa base, cristaux à leur place, drones au départ. */
    public static function start(array $map): array
    {
        return [
            'bips' => array_map(static fn (array $b) => ['x' => $b[0], 'y' => $b[1], 'd' => $b[2], 'lives' => self::LIVES], $map['bases']),
            'gems' => array_map(static fn (array $g) => null, self::gems($map)),
            'drones' => array_map(static fn (array $d) => ['x' => $d['from'][0], 'y' => $d['from'][1], 's' => 1, 'off' => 0], $map['drones'] ?? []),
        ];
    }

    /** Places des cristaux (« G » sur la grille), dans l'ordre de lecture. @return list<array{int, int}> */
    public static function gems(array $map): array
    {
        $gems = [];
        foreach ($map['grid'] as $y => $row) {
            foreach (str_split($row) as $x => $c) {
                if ($c === 'G') {
                    $gems[] = [$x, $y];
                }
            }
        }

        return $gems;
    }

    /**
     * Rejoue tous les coups ; garde les images des $keep derniers.
     *
     * @return array{0: array, 1: list<array>} état final et derniers coups ({n, p, b, frames, events})
     */
    public static function replay(array $map, array $moves, int $keep = 2): array
    {
        $s = self::start($map);
        $last = [];
        foreach ($moves as $n => $m) {
            [$s, $frames, $events] = self::play($map, $s, $m['p'], $m['b']);
            if ($n >= \count($moves) - $keep) {
                $last[] = ['n' => $n, 'p' => $m['p'], 'b' => $m['b'], 'frames' => $frames, 'events' => $events];
            }
        }

        return [$s, $last];
    }

    /**
     * Joue un bloc du joueur $p, puis les drones avancent d'une case.
     *
     * @return array{0: array, 1: list<array>, 2: list<array{string, int}>} nouvel état, images, événements [type, joueur]
     */
    public static function play(array $map, array $s, int $p, array $block): array
    {
        $o = 1 - $p;
        $gems = self::gems($map);
        $frames = [];
        $events = [];
        $snap = static function (string $fx = '', array $extra = []) use (&$s, &$frames, $p): void {
            $frames[] = self::snapshot($s) + ['fx' => $fx, 'who' => $p] + $extra;
        };
        // Renvoi à la base : l'image suivante le montre déjà là-bas, sans glissement
        $home = static function (int $q) use (&$s, $map, $snap): void {
            [$s['bips'][$q]['x'], $s['bips'][$q]['y'], $s['bips'][$q]['d']] = $map['bases'][$q];
            $snap('home', ['tp' => $q]);
        };
        $pick = static function (int $q) use (&$s, $gems, &$events): bool {
            $got = false;
            foreach ($gems as $i => [$x, $y]) {
                if ($s['gems'][$i] === null && $s['bips'][$q]['x'] === $x && $s['bips'][$q]['y'] === $y) {
                    $s['gems'][$i] = $q;
                    $events[] = ['gem', $q];
                    $got = true;
                }
            }

            return $got;
        };

        switch ($block['k']) {
            case 'left':
            case 'right':
                $s['bips'][$p]['d'] = ($s['bips'][$p]['d'] + ($block['k'] === 'right' ? 1 : 3)) % 4;
                $snap('turn');
                break;
            case 'move':
                $sent = false;
                for ($i = 0; $i < $block['n']; ++$i) {
                    [$dx, $dy] = self::DIRS[$s['bips'][$p]['d']];
                    $x = $s['bips'][$p]['x'] + $dx;
                    $y = $s['bips'][$p]['y'] + $dy;
                    $blocked = !self::open($map, $x, $y)
                        || ($x === $s['bips'][$o]['x'] && $y === $s['bips'][$o]['y'])
                        || ($x === $map['bases'][$o][0] && $y === $map['bases'][$o][1]);
                    if ($blocked) {
                        $events[] = ['bump', $p];
                        $snap('bump');
                        break;
                    }
                    $s['bips'][$p]['x'] = $x;
                    $s['bips'][$p]['y'] = $y;
                    if (self::droneAt($s, $x, $y) !== null) {
                        $events[] = ['drone', $p];
                        $snap('drone', ['v' => $p]);
                        $home($p);
                        $sent = true;
                        break;
                    }
                    $snap($pick($p) ? 'gem' : 'step');
                }
                // Virage facultatif à l'arrivée (pas si un drone l'a renvoyé à sa base)
                if (!$sent && \in_array($block['t'] ?? null, ['left', 'right'], true)) {
                    $s['bips'][$p]['d'] = ($s['bips'][$p]['d'] + ($block['t'] === 'right' ? 1 : 3)) % 4;
                    $snap('turn');
                }
                break;
            case 'zap':
                [$dx, $dy] = self::DIRS[$s['bips'][$p]['d']];
                $at = null;
                $target = null;
                for ($r = 1; $r <= self::ZAP_RANGE; ++$r) {
                    $x = $s['bips'][$p]['x'] + $dx * $r;
                    $y = $s['bips'][$p]['y'] + $dy * $r;
                    if (!self::open($map, $x, $y)) {
                        break;
                    }
                    $at = [$x, $y];
                    if (($d = self::droneAt($s, $x, $y)) !== null) {
                        $target = ['drone', $d];
                        break;
                    }
                    if ($x === $s['bips'][$o]['x'] && $y === $s['bips'][$o]['y']) {
                        $target = ['bip', $o];
                        break;
                    }
                }
                $snap('zap', $at ? ['at' => $at] : []);
                if ($target === null) {
                    $events[] = ['miss', $p];
                } elseif ($target[0] === 'drone') {
                    $s['drones'][$target[1]]['off'] = self::DRONE_OFF;
                    $events[] = ['zapDrone', $p];
                    $snap('boom', ['at' => $at]);
                } else {
                    --$s['bips'][$o]['lives'];
                    // Un cristal volé, les autres retournent à leur place
                    $stolen = false;
                    foreach ($s['gems'] as $i => $holder) {
                        if ($holder === $o) {
                            $s['gems'][$i] = $stolen ? null : $p;
                            $stolen = true;
                        }
                    }
                    $events[] = ['hit', $o];
                    if ($stolen) {
                        $events[] = ['steal', $p];
                    }
                    $snap('hit', ['at' => $at, 'v' => $o]);
                    if ($s['bips'][$o]['lives'] > 0) {
                        $home($o);
                    }
                }
                break;
        }

        // Les drones avancent d'une case (aller-retour) ; un drone zappé revient sur sa ligne, le plus loin possible des Bip
        if ($s['drones']) {
            foreach ($map['drones'] as $i => $def) {
                $d = &$s['drones'][$i];
                if ($d['off'] > 0) {
                    if (--$d['off'] === 0) {
                        $d = self::respawn($def, $s) + $d;
                    }
                } else {
                    $end = $d['s'] > 0 ? $def['to'] : $def['from'];
                    if ($d['x'] === $end[0] && $d['y'] === $end[1]) {
                        $d['s'] = -$d['s'];
                        $end = $d['s'] > 0 ? $def['to'] : $def['from'];
                    }
                    $d['x'] += $end[0] <=> $d['x'];
                    $d['y'] += $end[1] <=> $d['y'];
                }
                unset($d);
            }
            $snap('tick');
            foreach ([$p, $o] as $q) {
                if ($s['bips'][$q]['lives'] > 0 && self::droneAt($s, $s['bips'][$q]['x'], $s['bips'][$q]['y']) !== null) {
                    $events[] = ['drone', $q];
                    $snap('drone', ['v' => $q]);
                    $home($q);
                }
            }
        }
        // Un cristal revenu sous un Bip est à lui
        foreach ([$p, $o] as $q) {
            if ($pick($q)) {
                $snap('gem');
            }
        }

        return [$s, $frames, $events];
    }

    /**
     * Fin du duel ?
     *
     * @return array{0: int, 1: string}|null gagnant (0, 1, ou 2 pour égalité) et raison
     */
    public static function outcome(array $s, int $moves): ?array
    {
        foreach ([0, 1] as $q) {
            if ($s['bips'][$q]['lives'] <= 0) {
                return [1 - $q, 'ko'];
            }
        }
        $held = self::held($s);
        // Nombre impair de cristaux : jamais d'égalité quand la carte est vide
        if (!\in_array(null, $s['gems'], true)) {
            return [$held[0] > $held[1] ? 0 : 1, 'gems'];
        }
        if ($moves >= 2 * self::MAX_TURNS) {
            $lives = [$s['bips'][0]['lives'], $s['bips'][1]['lives']];
            $score = $held[0] !== $held[1] ? $held : $lives;

            return [$score[0] === $score[1] ? 2 : ($score[0] > $score[1] ? 0 : 1), 'limit'];
        }

        return null;
    }

    /** @return array{int, int} cristaux de chacun */
    public static function held(array $s): array
    {
        $count = array_count_values(array_map(static fn (?int $h) => $h ?? -1, $s['gems']));

        return [$count[0] ?? 0, $count[1] ?? 0];
    }

    /** Ce que l'écran affiche : Bips [x, y, dir, vies], porteur de chaque cristal, drones [x, y] ou null s'ils sont zappés. */
    public static function snapshot(array $s): array
    {
        return [
            'b' => array_map(static fn (array $b) => [$b['x'], $b['y'], $b['d'], $b['lives']], $s['bips']),
            'g' => $s['gems'],
            'dr' => array_map(static fn (array $d) => $d['off'] > 0 ? null : [$d['x'], $d['y']], $s['drones']),
        ];
    }

    /** Retour d'un drone zappé : sur sa ligne, à la case la plus loin des Bip, et il part dans le sens qui s'en éloigne ; aucune case libre, il attend un coup de plus. */
    private static function respawn(array $def, array $s): array
    {
        $far = static function (int $x, int $y) use ($s): int {
            $min = PHP_INT_MAX;
            foreach ($s['bips'] as $b) {
                $min = min($min, abs($b['x'] - $x) + abs($b['y'] - $y));
            }

            return $min;
        };
        [$x, $y] = $def['from'];
        $best = null;
        while (true) {
            if ($far($x, $y) > 0 && ($best === null || $far($x, $y) > $far(...$best))) {
                $best = [$x, $y];
            }
            if ($x === $def['to'][0] && $y === $def['to'][1]) {
                break;
            }
            $x += $def['to'][0] <=> $x;
            $y += $def['to'][1] <=> $y;
        }
        if ($best === null) {
            return ['off' => 1];
        }

        return ['x' => $best[0], 'y' => $best[1], 's' => $far(...$def['to']) >= $far(...$def['from']) ? 1 : -1, 'off' => 0];
    }

    private static function open(array $map, int $x, int $y): bool
    {
        return $y >= 0 && $y < \count($map['grid']) && $x >= 0 && $x < \strlen($map['grid'][0]) && $map['grid'][$y][$x] !== '#';
    }

    private static function droneAt(array $s, int $x, int $y): ?int
    {
        foreach ($s['drones'] as $i => $d) {
            if ($d['off'] === 0 && $d['x'] === $x && $d['y'] === $y) {
                return $i;
            }
        }

        return null;
    }

    /**
     * Coup de Bip-Bot, niveau facile : il zappe souvent quand l'autre est en face, sinon il file vers le cristal le plus proche,
     * et il lui arrive de jouer un coup au hasard. $roll (0 à 99) fixe le hasard, pour les tests.
     */
    public static function botMove(array $map, array $s, int $p, int $roll): array
    {
        if ($roll < 70 && self::inSight($map, $s, $p)) {
            return ['k' => 'zap'];
        }
        $random = [['k' => 'move', 'n' => 1], ['k' => 'left'], ['k' => 'right']];
        if ($roll >= 85) {
            return $random[$roll % 3];
        }
        $o = 1 - $p;
        $blocked = static fn (int $x, int $y) => !self::open($map, $x, $y)
            || ($x === $s['bips'][$o]['x'] && $y === $s['bips'][$o]['y'])
            || ($x === $map['bases'][$o][0] && $y === $map['bases'][$o][1])
            || self::droneAt($s, $x, $y) !== null;
        $free = [];
        foreach (self::gems($map) as $i => [$x, $y]) {
            if ($s['gems'][$i] === null) {
                $free["$x,$y"] = true;
            }
        }
        // Plus court chemin en coups (avancer 1 à 3, tourner), vers une case où un cristal attend
        $b = $s['bips'][$p];
        $start = "{$b['x']},{$b['y']},{$b['d']}";
        $first = [$start => null];
        $todo = [[$b['x'], $b['y'], $b['d']]];
        while ($todo) {
            [$x, $y, $d] = array_shift($todo);
            $key = "$x,$y,$d";
            [$dx, $dy] = self::DIRS[$d];
            $passed = [];
            $moves = [];
            for ($n = 1; $n <= self::MAX_MOVE && !$blocked($x + $dx * $n, $y + $dy * $n); ++$n) {
                $passed[] = ($x + $dx * $n).','.($y + $dy * $n);
                $moves[] = [$x + $dx * $n, $y + $dy * $n, $d, ['k' => 'move', 'n' => $n], $passed];
            }
            // Les grands pas d'abord, puis les virages
            $next = [...array_reverse($moves), [$x, $y, ($d + 3) % 4, ['k' => 'left'], []], [$x, $y, ($d + 1) % 4, ['k' => 'right'], []]];
            foreach ($next as [$nx, $ny, $nd, $block, $cells]) {
                $nkey = "$nx,$ny,$nd";
                if (\array_key_exists($nkey, $first)) {
                    continue;
                }
                $first[$nkey] = $first[$key] ?? $block;
                if (array_intersect_key($free, array_flip($cells))) {
                    return $first[$nkey];
                }
                $todo[] = [$nx, $ny, $nd];
            }
        }

        return $random[$roll % 3];
    }

    /** L'autre Bip est-il à portée de zap, droit devant ? */
    public static function inSight(array $map, array $s, int $p): bool
    {
        [$dx, $dy] = self::DIRS[$s['bips'][$p]['d']];
        for ($r = 1; $r <= self::ZAP_RANGE; ++$r) {
            $x = $s['bips'][$p]['x'] + $dx * $r;
            $y = $s['bips'][$p]['y'] + $dy * $r;
            if (!self::open($map, $x, $y) || self::droneAt($s, $x, $y) !== null) {
                return false;
            }
            if ($x === $s['bips'][1 - $p]['x'] && $y === $s['bips'][1 - $p]['y']) {
                return true;
            }
        }

        return false;
    }
}
