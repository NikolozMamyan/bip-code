import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import fixtures from '../../api/tests/fixtures/engine.json'
import { simulate } from '../src/game/engine'
import type { LevelDefinition, Program } from '../src/game/types'

/** Parité avec api/src/Game/Simulator.php : même verdict, même raison, même coût, même trajet. */
interface Case { name: string; definition: LevelDefinition; programs: { program: Program; runs: [boolean, string, number, string][] }[] }

for (const c of fixtures.cases as unknown as Case[]) {
  test(`moteur : ${c.name}`, () => {
    const worlds = c.definition.worlds.length ? c.definition.worlds : [{}]
    c.programs.forEach((p, i) => {
      worlds.forEach((w, j) => {
        const r = simulate(c.definition, p.program, w)
        const path = new Map<number, string>()
        r.frames.forEach((f) => path.set(f.t, `${f.x},${f.y},${f.dir}${(f.agents ?? []).map((g) => `,${g.x},${g.y},${g.dir},${g.ko ? 1 : 0}`).join('')}`))
        const text = [...path].map(([t, s]) => `${t}:${s}`).join(';')
        const reason = r.ok ? '' : r.msg?.key.split('.').pop() ?? ''
        assert.deepEqual([r.ok, reason, r.frames.at(-1)!.t, createHash('md5').update(text).digest('hex')], p.runs[j], `programme ${i}, tirage ${j}`)
      })
    })
  })
}
