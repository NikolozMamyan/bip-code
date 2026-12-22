import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DuelSnap } from '../src/api/types'
import { aimBlock, reach, sight, turned } from '../src/hub/duelAim'

const grid = ['...#...', '.G.#...', '.......', '##.G.##', '.......', '...#.G.', '...#...']
const bases: [number, number][] = [[0, 6], [6, 0]]
const view = (me: [number, number, number], other: [number, number] = [6, 0], dr: DuelSnap['dr'] = []) => ({ grid, bases, snap: { b: [[...me, 3], [...other, 1, 3]], g: [null, null, null], dr } as DuelSnap })

test('duel : cases où avancer, arrêtées par un mur, l\'autre Bip, sa base ou un drone', () => {
  assert.deepEqual(reach(view([0, 6, 3]), 0, 3), [[0, 5], [0, 4]])
  assert.deepEqual(reach(view([0, 2, 0]), 0, 3), [[1, 2], [2, 2], [3, 2]])
  assert.deepEqual(reach(view([0, 2, 0], [2, 2]), 0, 3), [[1, 2]])
  assert.deepEqual(reach(view([6, 2, 3], [0, 0]), 0, 3), [[6, 1]])
  assert.deepEqual(reach(view([0, 2, 0], [6, 0], [[1, 2]]), 0, 3), [[1, 2]])
  assert.deepEqual(reach(view([0, 0, 3]), 0, 3), [])
})

test('duel : le zap voit la première cible, pas derrière un mur ni trop loin', () => {
  assert.equal(sight(view([0, 2, 0], [3, 2]), 0, 0, 2, 0, 3).target, 'bip')
  assert.equal(sight(view([0, 2, 0], [4, 2]), 0, 0, 2, 0, 3).target, null)
  assert.equal(sight(view([0, 2, 0], [3, 2], [[2, 2]]), 0, 0, 2, 0, 3).target, 'drone')
  assert.equal(sight(view([2, 0, 0], [4, 0]), 0, 2, 0, 0, 3).target, null)
  assert.equal(sight(view([0, 2, 0], [3, 2], [null]), 0, 0, 2, 0, 3).target, 'bip')
})

test('duel : le coup préparé devient un bloc valide', () => {
  assert.equal(aimBlock({ n: 0, t: null }), null)
  assert.deepEqual(aimBlock({ n: 0, t: 'left' }), { id: 'new', k: 'left' })
  assert.deepEqual(aimBlock({ n: 2, t: null }), { id: 'new', k: 'move', n: 2 })
  assert.deepEqual(aimBlock({ n: 2, t: 'right' }), { id: 'new', k: 'move', n: 2, t: 'right' })
  assert.deepEqual([turned(0, 'left'), turned(3, 'right'), turned(2, null)], [3, 0, 2])
})
