import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { countBlocks, simulate } from '../src/game/engine'
import { parsePython } from '../src/game/pyParse'
import { textOf } from '../src/game/python'

const { courses } = JSON.parse(readFileSync('../api/content/catalog/courses.json', 'utf8'))
const python = courses.find((c: { id: string }) => c.id === 'python').missions

test('chaque mission de parcours se gagne avec sa solution, dans tous ses tirages', () => {
  for (const c of courses) for (const m of c.missions) {
    assert.equal(countBlocks(m.reference), m.optimalBlocks, m.code)
    for (const w of m.definition.worlds) assert.equal(simulate(m.definition, m.reference, w).ok, true, m.code)
  }
})

test('Vrai Python : la solution écrite se relit, le code de départ ne gagne pas', () => {
  for (const m of python) {
    const rules = { ...m.definition, free: true }
    const r = parsePython(textOf(m.reference), rules)
    assert.equal(r.ok, true, m.code)
    for (const l of ['fr', 'en']) {
      const s = parsePython(m.content.i18n[l].code, rules)
      if (s.ok && s.prog.length) assert.equal(m.definition.worlds.every((w: never) => simulate(m.definition, s.prog, w).ok), false, `${m.code} ${l}`)
    }
  }
})

test('Vrai Python : le joueur choisit ses noms', () => {
  const door = { ...python[3].definition, free: true }
  const run = (s: string) => parsePython(s, door)
  assert.equal(run('mon_code = read_terminal()\nforward(3)\nopen_door(mon_code)').ok, true)
  const key = (s: string) => { const r = run(s); return r.ok ? null : r.error.msg.key }
  assert.equal(key('secret = read_terminal()\nopen_door(secrte)'), 'py.noName')
  assert.equal(key('forward = read_terminal()'), 'py.reserved')
})
