import type { DuelBlock, DuelSnap } from '../api/types'
import { DIRS } from '../game/engine'

/** Le coup que je prépare : avancer de n cases (0 : rester), puis tourner si je veux. */
export interface Aim { n: number; t: 'left' | 'right' | null }
type Cell = [number, number]
interface View { grid: string[]; bases: Cell[]; snap: DuelSnap }

const same = (a: Cell, x: number, y: number) => a[0] === x && a[1] === y
const isOpen = (grid: string[], x: number, y: number) => grid[y]?.[x] !== undefined && grid[y][x] !== '#'
export const turned = (d: number, t: Aim['t']) => (d + (t === 'left' ? 3 : t === 'right' ? 1 : 0)) % 4

/** Cases où je peux m'arrêter en avançant, de la plus proche à la plus loin (mêmes obstacles que Duel::play). */
export function reach({ grid, bases, snap }: View, seat: 0 | 1, max: number): Cell[] {
  const [x, y, d] = snap.b[seat]
  const [ox, oy] = snap.b[1 - seat]
  const out: Cell[] = []
  for (let k = 1; k <= max; k++) {
    const c: Cell = [x + DIRS[d][0] * k, y + DIRS[d][1] * k]
    if (!isOpen(grid, ...c) || same(c, ox, oy) || same(bases[1 - seat], ...c)) break
    out.push(c)
    // Un drone sur la route renvoie Bip à sa base : on ne peut pas aller plus loin
    if (snap.dr.some((r) => r && same(r, ...c))) break
  }
  return out
}

/** Ce que voit un Bip placé là : les cases du zap, et ce qu'il toucherait (mêmes règles que le zap de Duel::play). */
export function sight({ grid, snap }: View, seat: 0 | 1, x: number, y: number, d: number, range: number): { cells: Cell[]; target: 'bip' | 'drone' | null } {
  const cells: Cell[] = []
  for (let k = 1; k <= range; k++) {
    const c: Cell = [x + DIRS[d][0] * k, y + DIRS[d][1] * k]
    if (!isOpen(grid, ...c)) break
    cells.push(c)
    if (snap.dr.some((r) => r && same(r, ...c))) return { cells, target: 'drone' }
    if (same(c, snap.b[1 - seat][0], snap.b[1 - seat][1])) return { cells, target: 'bip' }
  }
  return { cells, target: null }
}

export function aimBlock({ n, t }: Aim): DuelBlock | null {
  if (n > 0) return { id: 'new', k: 'move', n, ...(t && { t }) }
  return t && { id: 'new', k: t }
}
