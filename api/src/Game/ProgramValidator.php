<?php

namespace App\Game;

/**
 * Vérifie et nettoie un programme envoyé par un client (web, Flutter…).
 *
 * Format d'un bloc : {"id"?: string, "k": string, "n"?: int, "v"?: int, "l"?: int[], "c"?: string, "op"?: string,
 *                     "body"?: Bloc[], "then"?: Bloc[], "other"?: Bloc[]}
 */
final class ProgramValidator
{
    public const MAX_NODES = 60;
    public const MAX_DEPTH = 5;
    public const CONDITIONS = ['sigG', 'sigR', 'trapA', 'clearA', 'notArr', 'wallA', 'laserA', 'droneA', 'cometA', 'fitX', 'gtN', 'ltN', 'eqN', 'gtR', 'ltR'];
    /** Conditions qui comparent x à un nombre écrit dans le bloc (n). */
    private const WITH_NUMBER = ['gtN', 'ltN', 'eqN'];
    /** Conditions permises dans un « tant que », en plus de notArr, si la mission les propose. */
    private const LOOPS = ['gtN', 'ltN', 'eqN', 'gtR', 'ltR'];
    private const OPERATIONS = ['+', '-', '*', '//'];
    public const MAX_LIST = 8;

    /** @return array{0: array, 1: int} programme nettoyé et nombre de blocs */
    public function validate(array $def, mixed $program): array
    {
        if (!\is_array($program) || !array_is_list($program)) {
            throw new InvalidProgramException('program.not_a_list');
        }
        $count = 0;
        $clean = $this->list($program, $def['palette'], $def['conds'] ?? [], 1, $count);
        if ($count === 0) {
            throw new InvalidProgramException('program.empty');
        }

        return [$clean, $count];
    }

    private function list(mixed $list, array $palette, array $conds, int $depth, int &$count): array
    {
        if (!\is_array($list) || !array_is_list($list)) {
            throw new InvalidProgramException('program.bad_branch');
        }
        if ($depth > self::MAX_DEPTH) {
            throw new InvalidProgramException('program.too_deep');
        }
        $out = [];
        foreach ($list as $node) {
            if (++$count > self::MAX_NODES) {
                throw new InvalidProgramException('program.too_many_nodes');
            }
            $out[] = $this->node($node, $palette, $conds, $depth, $count);
        }

        return $out;
    }

    private function node(mixed $node, array $palette, array $conds, int $depth, int &$count): array
    {
        if (!\is_array($node) || !\is_string($node['k'] ?? null)) {
            throw new InvalidProgramException('program.bad_block');
        }
        $k = $node['k'];
        if (!\in_array($k, $palette, true)) {
            throw new InvalidProgramException('program.block_unavailable', ['%block%' => $k]);
        }
        $clean = ['k' => $k];
        if (\is_string($node['id'] ?? null) && \strlen($node['id']) <= 40) {
            $clean['id'] = $node['id'];
        }
        switch ($k) {
            case 'move':
            case 'wait':
            case 'append':
            case 'callx':
                $clean['n'] = $this->int($node, 'n', 1, 9);
                break;
            case 'setvar':
                $clean['v'] = $this->int($node, 'v', 0, 999);
                break;
            case 'repeat':
                $clean['n'] = $this->int($node, 'n', 1, 9);
                $clean['body'] = $this->list($node['body'] ?? null, $palette, $conds, $depth + 1, $count);
                break;
            case 'calc':
                if (!\in_array($node['op'] ?? null, self::OPERATIONS, true)) {
                    throw new InvalidProgramException('program.bad_operation');
                }
                $clean['op'] = $node['op'];
                $clean['n'] = $this->int($node, 'n', 1, 9);
                break;
            case 'setr':
                $clean['v'] = $this->int($node, 'v', 0, 9);
                break;
            case 'item':
                $clean['v'] = $this->int($node, 'v', 0, self::MAX_LIST);
                break;
            case 'list':
                $clean['l'] = $this->numbers($node['l'] ?? null);
                break;
            case 'func':
            case 'funcx':
            case 'foreach':
                $clean['body'] = $this->list($node['body'] ?? null, $palette, $conds, $depth + 1, $count);
                break;
            case 'loopwhile':
                $c = $node['c'] ?? null;
                if ($c !== 'notArr' && !(\in_array($c, self::LOOPS, true) && \in_array($c, $conds, true))) {
                    throw new InvalidProgramException('program.bad_loop_condition');
                }
                $clean += $this->condition($node);
                $clean['body'] = $this->list($node['body'] ?? null, $palette, $conds, $depth + 1, $count);
                break;
            case 'cond':
                if (!\in_array($node['c'] ?? null, $conds, true)) {
                    throw new InvalidProgramException('program.bad_condition');
                }
                $clean += $this->condition($node);
                $clean['then'] = $this->list($node['then'] ?? null, $palette, $conds, $depth + 1, $count);
                $clean['other'] = $this->list($node['other'] ?? null, $palette, $conds, $depth + 1, $count);
                break;
        }

        return $clean;
    }

    private function condition(array $node): array
    {
        return ['c' => $node['c']] + (\in_array($node['c'], self::WITH_NUMBER, true) ? ['n' => $this->int($node, 'n', 0, 9)] : []);
    }

    private function numbers(mixed $list): array
    {
        if (!\is_array($list) || !array_is_list($list) || \count($list) > self::MAX_LIST) {
            throw new InvalidProgramException('program.bad_list', ['%max%' => self::MAX_LIST]);
        }

        return array_map(fn (mixed $v) => $this->int(['l' => $v], 'l', 1, 9), $list);
    }

    private function int(array $node, string $key, int $min, int $max): int
    {
        $v = $node[$key] ?? null;
        if (!\is_int($v) || $v < $min || $v > $max) {
            throw new InvalidProgramException('program.out_of_range', ['%key%' => $key, '%min%' => $min, '%max%' => $max]);
        }

        return $v;
    }
}
