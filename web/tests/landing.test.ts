import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { countBlocks, simulate } from '../src/game/engine'
import { parsePython } from '../src/game/pyParse'
import { toPython } from '../src/game/python'
import type { Program } from '../src/game/types'
import { GAMES } from '../src/landing/levels'

for (const [slug, game] of Object.entries(GAMES)) {
  test(`mini-jeu ${slug} : la solution gagne, le départ ne gagne pas`, () => {
    for (const { def, solution, optimal, starter, code } of game.levels) {
      const wins = (p: Program) => def.worlds.every((w) => simulate(def, p, w).ok)
      assert.ok(wins(solution))
      assert.ok(countBlocks(solution) <= optimal)
      assert.ok(!wins(starter ?? []))
      const text = toPython(solution).map((l) => '    '.repeat(l.depth) + l.text).join('\n')
      const parsed = parsePython(text, def)
      assert.ok(parsed.ok && wins(parsed.prog))
      if (code) {
        const start = parsePython(code, def)
        assert.ok(start.ok && !wins(start.prog))
      }
    }
  })
  test(`page ${slug} : adresse, plan du site et mini-jeu`, () => {
    const html = readFileSync(`${slug}/index.html`, 'utf8')
    const url = `https://playbipcode.com/${slug}/`
    assert.ok(html.includes(`rel="canonical" href="${url}"`))
    assert.ok(html.includes(`data-game="${slug}"`))
    assert.equal(html.match(/<h1/g)?.length, 1)
    assert.ok((/<title>(.*)<\/title>/.exec(html)?.[1].length ?? 99) <= 65)
    assert.ok((/name="description" content="([^"]*)"/.exec(html)?.[1].length ?? 999) <= 165)
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json)
    assert.ok(readFileSync('public/sitemap.xml', 'utf8').includes(`<loc>${url}</loc>`))
    assert.ok(existsSync(`public/og/${slug}.jpg`))
  })
}
