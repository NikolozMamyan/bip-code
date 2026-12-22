<?php

namespace App\Game;

/**
 * Exécute un programme dans un monde. Portage fidèle du simulateur du client
 * (web/src/game/engine.ts) : toute modification des règles doit être faite des deux côtés.
 */
final class Simulator
{
    /** À incrémenter si une règle change : les défis partagés gardent la version avec laquelle ils ont été créés. */
    public const ENGINE_VERSION = 1;

    private const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    private const MAX_STEPS = 300;
    private const DEFAULT_PATTERN = '-~*';
    private const ZAP_RANGE = 3;
    /** Un agent qui attaque tire sur un ennemi à AGENT_RANGE cases autour de lui au plus (diagonales comprises). */
    private const AGENT_RANGE = 2;
    /** x et result restent entre -MAX_VALUE et MAX_VALUE. */
    private const MAX_VALUE = 999;

    private array $map;
    private array $start;
    private int $doorCode;
    private array $world;
    private int $x;
    private int $y;
    private int $dir;
    private bool $door;
    private array $got;
    private array $vars;
    /** @var array<int, list<int>> Bip [x, y, direction] à chaque instant, puis chaque agent [x, y, direction] */
    private array $path;
    private int $steps;
    private int $total;
    /** Temps du monde : une unité par action de Bip (drones et tourelles bougent avec). */
    private int $t;
    private bool $power;
    private bool $launched;
    private array $zapped;
    private array $turrets;
    private array $drones;
    /** Cibles des comètes : Bip arrêté sur l'une d'elles reçoit une comète à l'action suivante, sauf bouclier() ; la cible s'éteint alors. */
    private array $targets;
    private bool $shield;
    private bool $armed;
    /** @var list<string> */
    private array $cleared;
    /**
     * Escorte (Nova, Zoé) : x, y, dir, on (activée), ko, p (rang dans les pas de Bip), px, py (case d'avant).
     * Elle marche dans les pas de Bip ; nova.attaquer() la fait tirer sur l'ennemi en vue ; un ennemi qui la touche la met KO.
     *
     * @var list<array{x: int, y: int, dir: int, on: bool, ko: bool, p: int, px: int, py: int}>
     */
    private array $agents;
    /** @var list<array{0: int, 1: int}> les pas de Bip, précédés des cases de départ des agents */
    private array $trail;
    /** @var list<int> blindés touchés une fois (il leur faut 2 tirs) */
    private array $hurt;
    /** Contenu de la fonction aide(), une fois définie, et si elle attend une valeur : aide(x). */
    private ?array $helper;
    private bool $param;
    /** Nombre d'appels de fonction en cours : « return » n'a de sens que dans une fonction. */
    private int $calls;
    /** La liste « numbers ». Un objet, pas un tableau : une boucle en cours voit les ajouts, comme en Python. */
    private ?\ArrayObject $list;
    private array $message;

    /** Vrai seulement si le programme réussit dans TOUS les mondes (tirages) du niveau. */
    public function runAllWorlds(array $definition, array $program): SimulationResult
    {
        $cost = 0;
        foreach (($definition['worlds'] ?? []) ?: [[]] as $world) {
            $result = $this->run($definition, $program, $world);
            if (!$result->success) {
                return $result;
            }
            $cost += $result->cost;
        }

        return new SimulationResult(true, '', $cost);
    }

    public function run(array $definition, array $program, array $world): SimulationResult
    {
        // Un tirage peut avoir sa propre carte (missions « autonomie ») et sa propre orientation de départ
        $this->map = $world['map'] ?? $definition['map'];
        $this->start = $world['start'] ?? $definition['start'];
        $this->doorCode = $world['code'] ?? $definition['doorCode'] ?? 0;
        $this->world = $world;
        [$this->x, $this->y] = $this->start;
        $this->dir = $world['dir'] ?? $definition['dir'] ?? 0;
        $this->path = [];
        $this->door = false;
        $this->got = [];
        $this->vars = [];
        $this->steps = 0;
        $this->total = substr_count(implode('', $this->map), 'c');
        $this->t = 0;
        $this->power = false;
        $this->launched = false;
        $this->zapped = [];
        $this->turrets = $definition['turrets'] ?? [];
        // Un tirage avec sa propre carte peut aussi avoir ses ennemis et son escorte
        $this->drones = $world['drones'] ?? $definition['drones'] ?? [];
        $this->targets = $world['cometsAt'] ?? $definition['cometsAt'] ?? [];
        $this->shield = false;
        $this->cleared = [];
        $this->armed = $this->onTarget();
        $this->agents = [];
        $this->trail = [];
        $agents = $world['agents'] ?? $definition['agents'] ?? [];
        $n = \count($agents);
        foreach ($agents as $i => $a) {
            [$ax, $ay] = $a['at'];
            $this->agents[] = ['x' => $ax, 'y' => $ay, 'dir' => $a['dir'] ?? 0, 'on' => false, 'ko' => false, 'p' => $n - 1 - $i, 'px' => $ax, 'py' => $ay];
            array_unshift($this->trail, [$ax, $ay]);
        }
        $this->trail[] = [$this->x, $this->y];
        $this->hurt = [];
        $this->helper = null;
        $this->param = false;
        $this->calls = 0;
        $this->list = null;
        $this->message = $world['list'] ?? $definition['list'] ?? [];

        $this->mark();
        try {
            $this->runList($program);
            if ($this->at($this->x, $this->y) === 'exit') {
                return $this->result(false, 'missingCrystals');
            }

            return $this->result(false, 'notOnExit');
        } catch (SimulationEnd $end) {
            return $this->result($end->success, $end->getMessage());
        }
    }

    private function result(bool $success, string $reason): SimulationResult
    {
        $this->mark();

        return new SimulationResult($success, $reason, $this->t, $this->path);
    }

    /** Position de Bip à l'instant t (la dernière connue pour cet instant) : sert aux tests de parité et au coût d'exécution. */
    private function mark(): void
    {
        $pose = [$this->x, $this->y, $this->dir];
        foreach ($this->agents as $a) {
            array_push($pose, $a['x'], $a['y'], $a['dir'], (int) $a['ko']);
        }
        $this->path[$this->t] = $pose;
    }

    public static function cellType(array $map, array $start, array $world, int $x, int $y): string
    {
        $row = $map[$y] ?? null;
        if ($row === null || $x < 0 || $x >= \strlen($row)) {
            return 'void';
        }

        return match ($row[$x]) {
            ' ' => 'void',
            '#' => 'wall',
            'T' => 'term',
            'E' => 'exit',
            'D' => 'door',
            'c' => 'crystal',
            'S' => 'signal',
            'G' => 'gear',
            'M' => 'motor',
            'X' => 'turret',
            'F' => 'rocket',
            'P' => 'pad',
            'u' => ($world['safe'] ?? null) === 'haut' ? 'floor' : 'pit',
            'd' => ($world['safe'] ?? null) === 'bas' ? 'floor' : 'pit',
            default => (isset($world['traps']) && $y === $start[1] && \in_array($x, $world['traps'], true))
                || \in_array([$x, $y], $world['trapsAt'] ?? [], true) ? 'trap' : 'floor',
        };
    }

    public static function isSolid(string $t): bool
    {
        return \in_array($t, ['wall', 'term', 'gear', 'motor', 'turret'], true);
    }

    private function turretState(array $tu, int $t): string
    {
        $p = ($tu['pattern'] ?? '') !== '' ? $tu['pattern'] : self::DEFAULT_PATTERN;
        $n = \strlen($p);
        $i = ((($t + ($tu['phase'] ?? 0) + ($this->world['phase'] ?? 0)) % $n) + $n) % $n;

        return $p[$i];
    }

    /** @return list<array{0: int, 1: int}> */
    private function beamCells(array $tu): array
    {
        [$dx, $dy] = self::DIRS[$tu['dir']];
        [$x, $y] = $tu['at'];
        $out = [];
        while (true) {
            $x += $dx;
            $y += $dy;
            if ($y < 0 || $y >= \count($this->map) || $x < 0 || $x >= \strlen($this->map[$y])) {
                break;
            }
            $c = $this->at($x, $y);
            if (self::isSolid($c) || ($c === 'door' && !$this->door)) {
                break;
            }
            $out[] = [$x, $y];
        }

        return $out;
    }

    /** @return array{0: int, 1: int} */
    private function dronePos(array $d, int $t): array
    {
        [$fx, $fy] = $d['from'];
        [$tx, $ty] = $d['to'];
        $n = max(abs($tx - $fx), abs($ty - $fy));
        if ($n === 0) {
            return [$fx, $fy];
        }
        $k = ((($t + ($d['phase'] ?? 0) + ($this->world['phase'] ?? 0)) % (2 * $n)) + 2 * $n) % (2 * $n);
        $i = $k <= $n ? $k : 2 * $n - $k;

        return [$fx + ($tx <=> $fx) * $i, $fy + ($ty <=> $fy) * $i];
    }

    /** @param callable(string): bool $active */
    private function inBeam(int $x, int $y, callable $active): bool
    {
        foreach ($this->turrets as $tu) {
            if ($active($this->turretState($tu, $this->t)) && \in_array([$x, $y], $this->beamCells($tu), true)) {
                return true;
            }
        }

        return false;
    }

    private function droneAt(int $x, int $y): ?int
    {
        foreach ($this->drones as $i => $d) {
            if (!\in_array($i, $this->zapped, true) && $this->dronePos($d, $this->t) === [$x, $y]) {
                return $i;
            }
        }

        return null;
    }

    /** Premier drone en ligne droite devant Bip, à ZAP_RANGE cases au plus. */
    private function droneInSight(): ?int
    {
        [$dx, $dy] = self::DIRS[$this->dir];
        for ($k = 1; $k <= self::ZAP_RANGE; ++$k) {
            $x = $this->x + $dx * $k;
            $y = $this->y + $dy * $k;
            $c = $this->at($x, $y);
            if (self::isSolid($c) || ($c === 'door' && !$this->door)) {
                return null;
            }
            $i = $this->droneAt($x, $y);
            if ($i !== null) {
                return $i;
            }
        }

        return null;
    }

    private function danger(?int $px = null, ?int $py = null): void
    {
        if ($this->inBeam($this->x, $this->y, static fn (string $st) => $st === '*')) {
            $this->stop(false, 'laser');
        }
        $crossed = false;
        if ($px !== null) {
            foreach ($this->drones as $i => $d) {
                if (!\in_array($i, $this->zapped, true) && $this->dronePos($d, $this->t) === [$px, $py] && $this->dronePos($d, $this->t - 1) === [$this->x, $this->y]) {
                    $crossed = true;
                }
            }
        }
        if ($this->droneAt($this->x, $this->y) !== null || $crossed) {
            $this->stop(false, 'drone');
        }
    }

    /** @return list<array{0: int, 1: int}> cases vues par une sentinelle : ZAP_RANGE cases devant elle, jusqu'au premier mur ou porte fermée */
    private function watchCells(array $d): array
    {
        $out = [];
        [$dx, $dy] = self::DIRS[$d['dir'] ?? 0];
        for ($k = 1; $k <= self::ZAP_RANGE; ++$k) {
            $x = $d['from'][0] + $dx * $k;
            $y = $d['from'][1] + $dy * $k;
            $c = $this->at($x, $y);
            if (self::isSolid($c) || ($c === 'door' && !$this->door)) {
                break;
            }
            $out[] = [$x, $y];
        }

        return $out;
    }

    /** Une sentinelle encore active voit-elle cette case ? */
    private function seen(int $x, int $y): bool
    {
        foreach ($this->drones as $i => $d) {
            if (($d['kind'] ?? null) === 'sentry' && !\in_array($i, $this->zapped, true) && \in_array([$x, $y], $this->watchCells($d), true)) {
                return true;
            }
        }

        return false;
    }

    /** Un tir (de Bip ou d'un agent) : le blindé encaisse un premier coup, tout le reste tombe. */
    private function strike(int $i): void
    {
        if (($this->drones[$i]['kind'] ?? null) === 'tank' && !\in_array($i, $this->hurt, true)) {
            $this->hurt[] = $i;

            return;
        }
        $this->zapped[] = $i;
    }

    /** @return array{0: int, 1: int}|null ennemi le plus proche autour d'un agent (anneau après anneau, AGENT_RANGE cases au plus, diagonales comprises) : [indice, direction] */
    private function enemyAround(array $a): ?array
    {
        for ($r = 1; $r <= self::AGENT_RANGE; ++$r) {
            for ($dy = -$r; $dy <= $r; ++$dy) {
                for ($dx = -$r; $dx <= $r; ++$dx) {
                    if (max(abs($dx), abs($dy)) !== $r) {
                        continue;
                    }
                    $i = $this->droneAt($a['x'] + $dx, $a['y'] + $dy);
                    if ($i !== null) {
                        return [$i, abs($dx) >= abs($dy) ? ($dx > 0 ? 0 : 2) : ($dy > 0 ? 1 : 3)];
                    }
                }
            }
        }

        return null;
    }

    /** L'escorte activée agit, dans l'ordre (Nova puis Zoé) : jusqu'à 2 pas dans les pas de Bip (pour rattraper un saut), puis un tir si un ennemi est à portée. */
    private function escort(): void
    {
        if (!$this->agents) {
            return;
        }
        [$lx, $ly] = end($this->trail);
        if ([$lx, $ly] !== [$this->x, $this->y]) {
            // un saut : la case sautée compte aussi dans le chemin de Bip
            if (($this->x === $lx && abs($this->y - $ly) === 2) || ($this->y === $ly && abs($this->x - $lx) === 2)) {
                $this->trail[] = [intdiv($this->x + $lx, 2), intdiv($this->y + $ly, 2)];
            }
            $this->trail[] = [$this->x, $this->y];
        }
        $rank = 0;
        foreach ($this->agents as &$a) {
            $a['px'] = $a['x'];
            $a['py'] = $a['y'];
            if ($a['ko'] || !$a['on']) {
                continue;
            }
            ++$rank;
            $goal = min($a['p'] + 2, \count($this->trail) - 1 - $rank);
            if ($a['p'] < $goal) {
                $a['p'] = $goal;
                [$x, $y] = $this->trail[$a['p']];
                $a['dir'] = match (true) {
                    $x > $a['x'] => 0,
                    $x < $a['x'] => 2,
                    $y > $a['y'] => 1,
                    $y < $a['y'] => 3,
                    default => $a['dir'],
                };
                $a['x'] = $x;
                $a['y'] = $y;
            }
            $e = $this->enemyAround($a);
            if ($e !== null) {
                $a['dir'] = $e[1];
                $this->strike($e[0]);
            }
        }
        unset($a);
    }

    /** Ennemis contre escorte : un agent activé touché (ou croisé, ou vu par une sentinelle) est KO ; éteint, les ennemis l'ignorent. */
    private function escortHit(): void
    {
        foreach ($this->agents as &$a) {
            if ($a['ko'] || !$a['on']) {
                continue;
            }
            $crossed = false;
            if ($a['px'] !== $a['x'] || $a['py'] !== $a['y']) {
                foreach ($this->drones as $j => $d) {
                    if (!\in_array($j, $this->zapped, true) && $this->dronePos($d, $this->t) === [$a['px'], $a['py']] && $this->dronePos($d, $this->t - 1) === [$a['x'], $a['y']]) {
                        $crossed = true;
                    }
                }
            }
            if ($this->droneAt($a['x'], $a['y']) !== null || $crossed || $this->seen($a['x'], $a['y'])) {
                $a['ko'] = true;
            }
        }
        unset($a);
    }

    private function pass(?int $px = null, ?int $py = null): void
    {
        ++$this->t;
        $this->escort();
        $this->danger($px, $py);
        if ($this->seen($this->x, $this->y)) {
            $this->stop(false, 'sentry');
        }
        $this->escortHit();
        $this->mark();
        if ($this->armed) {
            if (!$this->shield) {
                $this->stop(false, 'comet');
            }
            $this->cleared[] = "{$this->x},{$this->y}";
        }
        $this->armed = $this->onTarget();
    }

    private function onTarget(): bool
    {
        foreach ($this->targets as [$x, $y]) {
            if ($x === $this->x && $y === $this->y) {
                return !\in_array("$x,$y", $this->cleared, true);
            }
        }

        return false;
    }

    /** @return array{0: int, 1: int} */
    private function ahead(): array
    {
        [$dx, $dy] = self::DIRS[$this->dir];

        return [$this->x + $dx, $this->y + $dy];
    }

    private function at(int $x, int $y): string
    {
        return self::cellType($this->map, $this->start, $this->world, $x, $y);
    }

    private function front(): string
    {
        [$dx, $dy] = self::DIRS[$this->dir];

        return $this->at($this->x + $dx, $this->y + $dy);
    }

    private function stop(bool $success, string $message = ''): never
    {
        throw new SimulationEnd($success, $message);
    }

    private function tick(): void
    {
        if (++$this->steps > self::MAX_STEPS) {
            $this->stop(false, 'infinite');
        }
    }

    private function enter(int $x, int $y): void
    {
        $t = $this->at($x, $y);
        if (self::isSolid($t)) {
            $this->stop(false, 'wall');
        }
        if ($t === 'door' && !$this->door) {
            $this->stop(false, 'doorClosed');
        }
        [$px, $py] = [$this->x, $this->y];
        $this->x = $x;
        $this->y = $y;
        match ($t) {
            'void' => $this->stop(false, 'void'),
            'pit' => $this->stop(false, 'pit'),
            'trap' => $this->stop(false, 'trap'),
            default => null,
        };
        $this->danger();
        $this->pass($px, $py);
        if ($t === 'crystal') {
            $this->got["$x,$y"] = true;
        }
        if ($t === 'rocket' && $this->power && !$this->launched) {
            $this->launched = true;
            foreach ($this->map as $py2 => $row) {
                $px2 = strpos($row, 'P');
                if ($px2 !== false) {
                    [$this->x, $this->y] = [$px2, $py2];
                    break;
                }
            }
            $this->danger();
        }
        if ($t === 'exit' && \count($this->got) === $this->total) {
            $this->stop(true);
        }
    }

    private function cond(array $b): bool
    {
        return match ($b['c']) {
            'sigG' => ($this->world['signal'] ?? null) === 'vert',
            'sigR' => ($this->world['signal'] ?? null) === 'rouge',
            'trapA' => $this->front() === 'trap',
            'clearA' => $this->front() !== 'trap',
            'notArr' => $this->at($this->x, $this->y) !== 'exit',
            'wallA' => self::isSolid($this->front()) || ($this->front() === 'door' && !$this->door),
            'laserA' => $this->inBeam(...[...$this->ahead(), static fn (string $st) => $st !== '-']),
            'droneA' => $this->droneInSight() !== null,
            'cometA' => $this->armed,
            'fitX' => $this->front() === 'door' && ($this->vars['x'] ?? null) === $this->doorCode,
            'gtN' => $this->value() > $b['n'],
            'ltN' => $this->value() < $b['n'],
            'eqN' => $this->value() === $b['n'],
            'gtR' => $this->value() > $this->total(),
            'ltR' => $this->value() < $this->total(),
            default => false,
        };
    }

    private function runList(array $list): void
    {
        foreach ($list as $block) {
            $this->exec($block);
        }
    }

    private function numbers(): \ArrayObject
    {
        return $this->list ?? $this->stop(false, 'noList');
    }

    private function value(): int
    {
        return $this->vars['x'] ?? $this->stop(false, 'noX');
    }

    private function total(): int
    {
        return $this->vars['result'] ?? $this->stop(false, 'noResult');
    }

    private function store(string $name, int $value): void
    {
        if (abs($value) > self::MAX_VALUE) {
            $this->stop(false, 'tooBig');
        }
        $this->vars[$name] = $value;
        $this->pass();
    }

    /** Cases libres devant Bip, jusqu'au premier obstacle : mur, porte fermée, piège ou vide. */
    private function distance(): int
    {
        [$dx, $dy] = self::DIRS[$this->dir];
        for ($k = 1; ; ++$k) {
            $c = $this->at($this->x + $dx * $k, $this->y + $dy * $k);
            if (self::isSolid($c) || ($c === 'door' && !$this->door) || \in_array($c, ['void', 'pit', 'trap'], true)) {
                return $k - 1;
            }
        }
    }

    /**
     * Appelle aide(), avec ou sans valeur pour x. Comme en Python, le x de aide(x) n'existe que pendant l'appel :
     * celui du programme est rendu intact. Donne la valeur renvoyée, ou null.
     */
    private function invoke(?int $arg): ?int
    {
        if ($this->helper === null) {
            $this->stop(false, 'noFunc');
        }
        if ($this->param !== ($arg !== null)) {
            $this->stop(false, $arg === null ? 'needArg' : 'extraArg');
        }
        $outer = $this->vars['x'] ?? null;
        if ($arg !== null) {
            $this->vars['x'] = $arg;
        }
        $value = null;
        ++$this->calls;
        try {
            $this->runList($this->helper);
        } catch (FunctionReturn $return) {
            $value = $return->value;
        }
        --$this->calls;
        if ($arg !== null) {
            $this->vars['x'] = $outer;
            if ($outer === null) {
                unset($this->vars['x']);
            }
        }

        return $value;
    }

    private function forward(int $steps): void
    {
        for ($i = 0; $i < $steps; ++$i) {
            [$dx, $dy] = self::DIRS[$this->dir];
            $this->enter($this->x + $dx, $this->y + $dy);
        }
    }

    private function openDoor(string $var): void
    {
        if ($this->front() !== 'door') {
            $this->stop(false, 'noDoor');
        }
        if (!\array_key_exists($var, $this->vars)) {
            $this->stop(false, $var === 'x' ? 'noX' : 'noVar');
        }
        if ($this->vars[$var] !== $this->doorCode) {
            $this->stop(false, $var === 'x' ? 'wrongKey' : 'wrongCode');
        }
        $this->door = true;
        $this->pass();
    }

    private function exec(array $b): void
    {
        $this->tick();
        [$dx, $dy] = self::DIRS[$this->dir];
        switch ($b['k']) {
            case 'move':
                $this->forward($b['n']);
                break;
            case 'left':
                $this->dir = ($this->dir + 3) % 4;
                $this->pass();
                break;
            case 'right':
                $this->dir = ($this->dir + 1) % 4;
                $this->pass();
                break;
            case 'jump':
                $mid = $this->at($this->x + $dx, $this->y + $dy);
                if (self::isSolid($mid) || ($mid === 'door' && !$this->door)) {
                    $this->stop(false, 'jumpWall');
                }
                $this->enter($this->x + 2 * $dx, $this->y + 2 * $dy);
                break;
            case 'read':
                $this->vars['code'] = $this->doorCode;
                $this->pass();
                break;
            case 'setvar':
                $this->vars['code'] = $b['v'];
                $this->pass();
                break;
            case 'activate':
                if ($this->front() !== 'gear') {
                    $this->stop(false, 'noGear');
                }
                $this->power = true;
                $this->pass();
                break;
            case 'wait':
                for ($i = 0; $i < $b['n']; ++$i) {
                    $this->pass();
                }
                break;
            case 'zap':
                $i = $this->droneInSight();
                if ($i === null) {
                    $this->stop(false, 'noDrone');
                }
                $this->strike($i);
                $this->pass();
                break;
            case 'shield':
                $this->shield = true;
                $this->pass();
                $this->shield = false;
                break;
            case 'open':
                $this->openDoor('code');
                break;
            case 'openx':
                $this->openDoor('x');
                break;
            case 'list':
                $this->list = new \ArrayObject($b['l']);
                $this->pass();
                break;
            case 'readlist':
                $this->list = new \ArrayObject($this->message);
                $this->pass();
                break;
            case 'append':
                $this->numbers()->append($b['n']);
                $this->pass();
                break;
            case 'reverse':
                $list = $this->numbers();
                $list->exchangeArray(array_reverse($list->getArrayCopy()));
                $this->pass();
                break;
            case 'item':
                $list = $this->numbers();
                if (!isset($list[$b['v']])) {
                    $this->stop(false, 'badIndex');
                }
                $this->vars['x'] = $list[$b['v']];
                $this->pass();
                break;
            case 'movex':
                $this->forward($this->value());
                break;
            case 'mover':
                $this->forward($this->total());
                break;
            case 'scan':
                $this->store('x', $this->distance());
                break;
            case 'calc':
                $x = $this->value();
                $this->store('x', match ($b['op']) {
                    '+' => $x + $b['n'],
                    '-' => $x - $b['n'],
                    '*' => $x * $b['n'],
                    '//' => (int) floor($x / $b['n']),
                });
                break;
            case 'setr':
                $this->store('result', $b['v']);
                break;
            case 'keep':
                $this->store('result', $this->value());
                break;
            case 'addr':
                $this->store('result', $this->total() + $this->value());
                break;
            case 'inc':
                $this->store('result', $this->total() + 1);
                break;
            case 'foreach':
                // La boucle suit la liste de départ, même si « numbers » désigne ensuite une autre liste
                $list = $this->numbers();
                for ($i = 0; $i < \count($list); ++$i) {
                    $this->vars['x'] = $list[$i];
                    $this->tick();
                    $this->runList($b['body']);
                }
                break;
            case 'repeat':
                for ($r = 1; $r <= $b['n']; ++$r) {
                    $this->tick();
                    $this->runList($b['body']);
                }
                break;
            // Comme en Python : définir ne fait rien bouger, et il faut définir avant d'appeler
            case 'func':
            case 'funcx':
                $this->helper = $b['body'];
                $this->param = $b['k'] === 'funcx';
                break;
            case 'call':
                $this->invoke(null);
                break;
            // Activer un agent ne prend pas de temps : dès le pas suivant, il suit Bip et tire tout seul
            case 'nova':
            case 'zoe':
                $i = $b['k'] === 'nova' ? 0 : 1;
                if ($i >= \count($this->agents)) {
                    $this->stop(false, 'noAgent');
                }
                $this->agents[$i]['on'] = true;
                break;
            case 'callx':
                $this->invoke($b['n']);
                break;
            case 'getr':
                $this->store('result', $this->invoke($this->value()) ?? $this->stop(false, 'noReturn'));
                break;
            case 'ret':
                if ($this->calls === 0) {
                    $this->stop(false, 'strayReturn');
                }
                throw new FunctionReturn($this->value());
            case 'cond':
                $this->runList($this->cond($b) ? $b['then'] : $b['other']);
                break;
            case 'loopwhile':
                while (true) {
                    $this->tick();
                    if (!$this->cond($b)) {
                        break;
                    }
                    $this->runList($b['body']);
                }
                break;
        }
    }
}
