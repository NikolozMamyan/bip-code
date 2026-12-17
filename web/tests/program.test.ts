import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeChange, edit, findNode, moveNode, removeNode, stepDest } from '../src/game/program'
import type { Block, Program } from '../src/game/types'

const b = (id: string, extra: Partial<Block> = {}): Block => ({ id, k: 'left', ...extra })
const PROG: Program = [
  b('a'),
  b('r', { k: 'repeat', n: 4, body: [b('x'), b('y')] }),
  b('c', { k: 'cond', c: 'sigG', then: [b('p')], other: [] }),
  b('z'),
]
/** Forme lisible : a r(x y) c(p|) z */
const shape = (list: Program): string => list.map((n) => n.id + (n.body ? `(${shape(n.body)})` : n.then ? `(${shape(n.then)}|${shape(n.other!)})` : '')).join(' ')
const step = (p: Program, id: string, way: -1 | 1) => {
  const dest = stepDest(p, id, way)
  return dest ? edit(p, (d) => { moveNode(d, id, dest) }) : null
}

test('au clavier, un bloc passe par tous les emplacements, dans les deux sens', () => {
  const seen = [shape(PROG)]
  let p = PROG
  for (let next = step(p, 'a', 1); next; next = step(p, 'a', 1)) seen.push(shape(p = next))
  assert.deepEqual(seen, [
    'a r(x y) c(p|) z',
    'r(a x y) c(p|) z',
    'r(x a y) c(p|) z',
    'r(x y a) c(p|) z',
    'r(x y) a c(p|) z',
    'r(x y) c(a p|) z',
    'r(x y) c(p a|) z',
    'r(x y) c(p|a) z',
    'r(x y) c(p|) a z',
    'r(x y) c(p|) z a',
  ])
  const back = [shape(p)]
  for (let next = step(p, 'a', -1); next; next = step(p, 'a', -1)) back.push(shape(p = next))
  assert.deepEqual(back, seen.reverse())
})

test('une boucle se déplace avec son contenu, jamais dans elle-même', () => {
  assert.equal(shape(step(PROG, 'r', -1)!), 'r(x y) a c(p|) z')
  assert.equal(shape(step(PROG, 'r', 1)!), 'a c(r(x y) p|) z')
  assert.equal(step([b('r', { k: 'repeat', n: 2, body: [b('x')] })], 'r', 1), null)
})

test('chaque changement du programme est annoncé en une phrase', () => {
  const says = (next: Program, focused?: string) => describeChange(PROG, next, focused)
  const heard = (next: Program, focused?: string) => {
    const m = says(next, focused)!
    const line = m.params?.line
    return [m.key, typeof line === 'object' ? line.params?.n : undefined]
  }
  assert.equal(says(structuredClone(PROG)), null)
  assert.deepEqual(heard([...PROG, b('new')]), ['voice.added', 8])
  assert.deepEqual(heard(edit(PROG, (d) => { removeNode(d, 'r') })), ['voice.removed', undefined])
  assert.deepEqual(heard([]), ['voice.cleared', undefined])
  // Deux voisins échangés : c'est celui où se trouve le clavier qui a bougé
  const swapped = edit(PROG, (d) => { moveNode(d, 'y', { before: 'x' }) })
  assert.deepEqual(heard(swapped, 'y'), ['voice.moved', 3])
  assert.deepEqual(heard(swapped, 'x'), ['voice.moved', 4])
  const more = says(edit(PROG, (d) => { findNode(d, 'r')!.n = 5 }))!
  assert.deepEqual([more.key, more.params?.n], ['program.line', 2])
  assert.equal(says([b('q'), b('s')])!.key, 'voice.changed')
})
