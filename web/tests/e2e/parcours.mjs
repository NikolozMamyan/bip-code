// Parcours qui font mal s'ils cassent, joués comme un joueur dans un vrai Chrome. Lancer : npm run e2e (MySQL démarré).
import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import fr from '../../src/i18n/locales/fr.json' with { type: 'json' }
import { launchBrowser } from './browser.mjs'
import { console_, startStack } from './stack.mjs'

const t = (key, params = {}) => key.split('.').reduce((o, k) => o[k], fr).replace(/\{(\w+)\}/g, (_, k) => params[k])
const PASSWORD = 'robot-de-test-1'
let stack, browser
const pages = []

before(async () => {
  stack = await startStack()
  browser = await launchBrowser()
})
after(async () => {
  await browser?.close()
  await stack?.stop()
})
afterEach(() => {
  for (const p of pages.splice(0)) assert.deepEqual(p.errors, [], 'aucune erreur dans la page ni sur le serveur')
})

async function visitor(path = '/', size) {
  const p = await browser.player(stack.origin, size)
  pages.push(p)
  await p.open(path)
  return p
}

async function guest(path, size) {
  const p = await visitor(path, size)
  await p.click('.welcome-play')
  await p.gone('.welcome')
  return p
}

/** Connexion ou inscription depuis le menu du compte. */
async function account(p, mode, email, name) {
  await p.hash('home')
  await p.click('.account-chip')
  await p.click('.account-panel button', t(mode === 'register' ? 'account.saveProgress' : 'account.haveAccount'))
  if (mode === 'register') await p.fill('input[autocomplete="nickname"]', name)
  await p.fill('input[type="email"]', email)
  await p.fill('input[type="password"]', PASSWORD)
  await p.click('.auth-card .btn-primary')
  await p.gone('.auth-dialog')
}

/** Construit le programme avec les blocs, le lance et attend que le serveur enregistre la victoire. */
async function win(p, program) {
  await p.see('[data-guide="run"]')
  await p.eval(() => document.querySelector('.loading-screen')?.click())
  await p.gone('.loading-screen')
  // Fenêtre « Nouveau bloc ! », ouverte juste après le chargement si le joueur découvre un bloc
  await p.see('.intro-card', null, 1500).catch(() => {})
  while (await p.has('.intro-card')) await p.click('.intro-actions .btn-next')
  await p.click('.speed-btn', t('game.speeds.fast'))
  for (const step of program.split(' ')) {
    const [k, n = 1] = step.split(':')
    await p.click(`.palette [data-block="${k}"]`)
    for (let i = 1; i < n; i++) await p.click('.row-block:nth-last-child(2) .stepper-btn:last-child')
  }
  await p.click('[data-guide="run"]')
  await p.see('.win-actions')
  await p.gone('.save-note')
  assert.equal(await p.has('.save-error'), false)
}

const missions = (p, done) => p.see('.home-play-sub', `Missions ${done}/`)
const session = (p) => p.eval(() => localStorage.getItem('bipcode.session'))

test('une panne passagère ne fait pas perdre la partie d\'un invité', async () => {
  const p = await guest()
  await p.see('.home-play')
  const before = await session(p)
  await p.block(true)
  await p.open()
  await p.see('[role="alert"]', t('common.networkError'))
  assert.equal(await session(p), before, 'la session reste sur l\'appareil')
  await p.block(false)
  await p.click('button', t('common.retry'))
  await p.see('.home-play')
  assert.equal(await session(p), before, 'même invité')
})

test('invité → inscription → fusion d\'une autre partie', async () => {
  const p = await guest()
  await p.hash('play')
  await win(p, 'move:4')
  await p.hash('home')
  await missions(p, 1)
  await account(p, 'register', 'lea@example.test', 'Léa')
  await p.see('.home-player-text', 'Léa')
  await missions(p, 1)
  await p.open()
  await p.see('.home-player-text', 'Léa')
  await missions(p, 1)

  // Autre appareil : un invité va plus loin, puis retrouve son compte
  const q = await guest()
  await q.hash('play')
  await win(q, 'move:4')
  await q.click('.win-actions .btn-next')
  await win(q, 'move:4 left move:2')
  await account(q, 'login', 'lea@example.test')
  await q.see('.toast', '1')
  await q.see('.home-player-text', 'Léa')
  await missions(q, 2)

  // Le premier appareil voit aussi la partie fusionnée
  await p.open()
  await missions(p, 2)
})

test('un mauvais mot de passe ne touche pas à la partie d\'invité', async () => {
  const p = await guest()
  await p.hash('play')
  await win(p, 'move:4')
  await p.hash('home')
  await p.click('.account-chip')
  await p.click('.account-panel button', t('account.haveAccount'))
  await p.fill('input[type="email"]', 'personne@example.test')
  await p.fill('input[type="password"]', PASSWORD)
  await p.click('.auth-card .btn-primary')
  await p.see('.auth-card [role="alert"]')
  await p.click('.auth-head .icon-btn')
  await p.gone('.auth-dialog')
  await p.open()
  await missions(p, 1)
})

test('duel par lien : l\'ami joue sans compte et le classement se met à jour', async () => {
  const a = await guest()
  await a.hash('play')
  await win(a, 'move:4')
  await a.hash('arena')
  await a.click('.ui-fold .adm-chip')
  await a.click('.btn-primary', t('arena.createDuel'))
  await a.see('h2', t('arena.myChallenge'))
  const link = await a.eval(() => window.location.hash)
  assert.match(link, /^#duel\/\w+$/)

  const b = await visitor(`/${link}`)
  await b.see('.welcome-invite', t('arena.welcome'))
  await b.click('.welcome-play')
  await b.click('.btn-primary', t('arena.join'))
  await win(b, 'move:2 move:2')
  await b.click('.win-actions .btn-next')
  await b.see('.lb-row.me .lb-stars', t('overlay.blocks_other', { count: 2 }))
  assert.equal(await b.text('.lb-row.me .lb-rank'), '2')

  await a.open(`/${link}`)
  await a.see('.lb-row.me .lb-stars', t('overlay.blocks_one', { count: 1 }))
  assert.equal(await a.eval(() => document.querySelectorAll('.lb-row').length), 2)
})

test('création → vérification → bibliothèque → partie d\'un autre joueur', async () => {
  const author = await guest()
  await account(author, 'register', 'noe@example.test', 'Noé')
  await author.see('.home-player-text', 'Noé')
  await author.hash('creator')
  await author.click('.btn-primary', t('creator.new'))
  await author.fill('.v2-field .v2-input', 'Le grand saut')
  // Sortie au bout de la première ligne : la nouvelle remplace celle du modèle
  await author.click('.creator-tool', t('creator.tool.exit'))
  await author.click('.creator-grid button:nth-child(6)')
  await author.click('.btn-primary', t('creator.tryIt'))
  await win(author, 'move:5')
  await author.click('.win-actions .btn-next')
  await author.see('.ui-item', 'Le grand saut')
  await author.see('.ui-item', t('creator.status.private'))
  await author.click('.ui-item .link-btn', t('creator.propose'))
  await author.see('.ui-item', t('creator.status.pending'))

  const player = await guest('/#creator')
  await player.click('.ui-tab', t('creator.library'))
  await player.see('.ui-empty', t('creator.libraryEmpty'))

  const admin = await guest()
  await account(admin, 'register', 'admin@example.test', 'Vigie')
  console_('app:user:admin', 'admin@example.test')
  await admin.open('/#admin')
  await admin.click('button', t('admin.tabGame'))
  await admin.see('.creation', 'Le grand saut')
  await admin.click('.creation .adm-chip', t('admin.decide.public'))
  await admin.see('.adm-empty', t('admin.moderationEmpty'))

  await player.open('/#creator')
  await player.click('.ui-tab', t('creator.library'))
  await player.click('.ui-item-main', 'Le grand saut')
  await win(player, 'move:5')
  await player.click('.win-actions .btn-next')
  await player.see('.ui-tabs')
})
