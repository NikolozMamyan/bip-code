// Lance les tests du front sans dépendance : chaque *.test.ts est assemblé par rolldown (livré avec Vite) puis exécuté par Node.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { build } from 'rolldown'

const root = new URL('..', import.meta.url)
const out = new URL('node_modules/.cache/bip-tests/', root)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const files = readdirSync(new URL('tests/', root)).filter((f) => f.endsWith('.test.ts'))
const outputs = []
for (const f of files) {
  const file = new URL(f.replace('.ts', '.mjs'), out)
  await build({ input: new URL(`tests/${f}`, root).pathname.replace(/^\/(\w:)/, '$1'), platform: 'node', output: { file: file.pathname.replace(/^\/(\w:)/, '$1'), format: 'esm' }, logLevel: 'warn' })
  outputs.push(file.pathname.replace(/^\/(\w:)/, '$1'))
}
process.exit(spawnSync(process.execPath, ['--test', ...outputs], { stdio: 'inherit' }).status ?? 1)
