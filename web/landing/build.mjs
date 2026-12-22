// Dessins des pages de contenu, tirés des composants du jeu. Depuis web/ : node landing/build.mjs bips | galaxy
import { build } from 'rolldown'

const name = process.argv[2]
const file = `node_modules/.cache/landing-${name}.mjs`
await build({ input: `landing/${name}.tsx`, platform: 'node', output: { file, format: 'esm' }, logLevel: 'warn' })
await import(new URL(`../${file}`, import.meta.url))
