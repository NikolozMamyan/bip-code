// Monte le jeu complet pour les tests : base jetable, API en mode test et front compilé. Rien ne touche la base locale du jeu.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { until } from './browser.mjs'

const API = fileURLToPath(new URL('../../../api/', import.meta.url))
const WEB = fileURLToPath(new URL('../../', import.meta.url))
const API_PORT = 8098
const WEB_PORT = 5198
// Base bipcode_test_e2e : ni la base du jeu, ni celle de PHPUnit
const env = { ...process.env, APP_ENV: 'test', APP_DEBUG: '0', TEST_TOKEN: '_e2e' }

export const console_ = (...args) => execFileSync('php', ['-d', 'variables_order=EGPCS', 'bin/console', '--no-interaction', ...args], { cwd: API, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
export const sql = (query) => console_('dbal:run-sql', query)

/** Supprime la base jetable. Sans --force, Doctrine annonce seulement la base visée : on vérifie son nom avant. */
function dropDatabase() {
  let target = ''
  try {
    target = console_('doctrine:database:drop')
  } catch (e) {
    target = `${e.stdout ?? ''}${e.stderr ?? ''}`
  }
  if (!target.includes('_test_e2e')) throw new Error(`Base inattendue, rien n'est supprimé : ${target.trim()}`)
  console_('doctrine:database:drop', '--force', '--if-exists')
}

/** @param webRoot dossier web/ à compiler : celui du dépôt, sauf pour vérifier une autre branche */
export async function startStack(webRoot = process.env.E2E_WEB ?? WEB) {
  console_('cache:clear')
  dropDatabase()
  console_('doctrine:database:create')
  console_('doctrine:migrations:migrate')
  console_('app:content:load')
  console_('cache:pool:clear', 'cache.rate_limiter')

  const php = spawn('php', ['-d', 'variables_order=EGPCS', '-S', `127.0.0.1:${API_PORT}`, '-t', 'public'], { cwd: API, env, stdio: 'ignore' })
  const out = mkdtempSync(join(tmpdir(), 'bip-e2e-web-'))
  let web
  const stop = async () => {
    await web?.close()
    php.kill()
    rmSync(out, { recursive: true, force: true })
    dropDatabase()
  }
  try {
    const config = () => fetch(`http://127.0.0.1:${API_PORT}/api/config`).then((r) => r.json())
    await until('l\'API de test', () => config().then(() => true, () => false))
    // L'API lit-elle bien la base jetable ? Un réglage posé là, et là seulement, doit apparaître puis disparaître.
    for (const on of [true, false]) {
      sql(on ? "INSERT INTO feature_flag (name, enabled) VALUES ('founder_interest', 1)" : 'DELETE FROM feature_flag')
      if ((await config()).features.founder_interest !== on) throw new Error('L\'API ne lit pas la base de test : arrêt avant de créer des joueurs.')
    }

    process.env.API_TARGET = `http://127.0.0.1:${API_PORT}`
    const { build, preview } = await import('vite')
    await build({ root: webRoot, logLevel: 'warn', build: { outDir: out, emptyOutDir: true } })
    web = await preview({ root: webRoot, logLevel: 'warn', build: { outDir: out }, preview: { port: WEB_PORT, strictPort: true, host: '127.0.0.1' } })
  } catch (e) {
    await stop()
    throw e
  }
  return { origin: `http://127.0.0.1:${WEB_PORT}`, stop }
}
