<?php

namespace App\Game;

/**
 * Vérifie un niveau dessiné par un joueur et le reconstruit à partir de zéro : rien d'inconnu n'est enregistré.
 * Éléments permis : sol, vide, mur, sortie, cristal, porte à code, pièges.
 */
final class DefinitionValidator
{
    public const MAX_WIDTH = 12;
    public const MAX_HEIGHT = 8;
    public const PALETTE = ['move', 'left', 'right', 'jump', 'open', 'setvar', 'repeat', 'loopwhile', 'cond', 'list', 'append', 'reverse', 'item', 'foreach', 'movex'];
    public const CONDS = ['trapA', 'clearA', 'wallA', 'notArr'];
    private const CELLS = '. #EcD';

    /**
     * @throws InvalidProgramException clé de traduction « creator.* »
     */
    public function validate(array $in): array
    {
        $map = $in['map'] ?? null;
        if (!\is_array($map) || !array_is_list($map) || !$map || \count($map) > self::MAX_HEIGHT) {
            self::fail('map');
        }
        $width = \is_string($map[0]) ? \strlen($map[0]) : 0;
        if ($width < 2 || $width > self::MAX_WIDTH) {
            self::fail('map');
        }
        foreach ($map as $row) {
            if (!\is_string($row) || \strlen($row) !== $width || strspn($row, self::CELLS) !== $width) {
                self::fail('map');
            }
        }
        $all = implode('', $map);
        if (substr_count($all, 'E') !== 1) {
            self::fail('exit');
        }
        $start = self::point($in['start'] ?? null, $map);
        if ($start === null || $map[$start[1]][$start[0]] !== '.') {
            self::fail('start');
        }
        $dir = $in['dir'] ?? 0;
        if (!\is_int($dir) || $dir < 0 || $dir > 3) {
            self::fail('start');
        }
        $traps = [];
        foreach (\is_array($in['traps'] ?? null) ? $in['traps'] : [] as $trap) {
            $p = self::point($trap, $map);
            if ($p === null || $map[$p[1]][$p[0]] !== '.' || $p === $start) {
                self::fail('traps');
            }
            $traps["$p[0],$p[1]"] = $p;
        }
        $palette = \is_array($in['palette'] ?? null) ? array_values(array_intersect(self::PALETTE, $in['palette'])) : [];
        if (!\in_array('move', $palette, true)) {
            self::fail('palette');
        }
        $def = [
            'map' => $map,
            'start' => $start,
            'palette' => $palette,
            'conds' => \in_array('cond', $palette, true) ? self::CONDS : [],
            'worlds' => [$traps ? ['trapsAt' => array_values($traps)] : []],
        ];
        if ($dir) {
            $def['dir'] = $dir;
        }
        if (str_contains($all, 'D')) {
            $code = $in['doorCode'] ?? null;
            if (!\is_int($code) || $code < 0 || $code > 999 || substr_count($all, 'D') > 1 || !\in_array('open', $palette, true) || !\in_array('setvar', $palette, true)) {
                self::fail('door');
            }
            $def['doorCode'] = $code;
        }

        return $def;
    }

    private static function point(mixed $p, array $map): ?array
    {
        return \is_array($p) && array_is_list($p) && \count($p) === 2 && \is_int($p[0]) && \is_int($p[1]) && isset($map[$p[1]]) && $p[0] >= 0 && $p[0] < \strlen($map[$p[1]]) ? $p : null;
    }

    private static function fail(string $what): never
    {
        throw new InvalidProgramException("creator.bad_$what");
    }
}
