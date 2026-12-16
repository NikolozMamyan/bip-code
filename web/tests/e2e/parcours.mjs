// Parcours qui font mal s'ils cassent, joués comme un joueur dans un vrai Chrome. Lancer : npm run e2e (MySQL démarré).
import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import fr from '../../src/i18n/locales/fr.json' with { type: 'json' }
import { launchBrowser } from './browser.mjs'
import { console_, sql, startStack } from './stack.mjs'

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

/** Attend que la mission soit jouable : chargement passé, présentations de blocs fermées. */
async function ready(p) {
  await p.see('[data-guide="run"]')
  await p.eval(() => document.querySelector('.loading-screen')?.click())
  await p.gone('.loading-screen')
  // Fenêtre « Nouveau bloc ! », ouverte juste après le chargement si le joueur découvre un bloc
  await p.see('.intro-card', null, 1500).catch(() => {})
  while (await p.has('.intro-card')) await p.click('.intro-actions .btn-next')
  if (await p.has('.speed')) await p.click('.speed-btn', t('game.speeds.fast'))
}

/** Lance le programme et attend que le serveur enregistre la victoire. */
async function run(p) {
  await p.click('[data-guide="run"]')
  await p.see('.win-actions')
  await p.gone('.save-note')
  assert.equal(await p.has('.save-error'), false)
}

/** Construit le programme avec les blocs, puis le lance. */
async function win(p, program) {
  await ready(p)
  for (const step of program.split(' ')) {
    const [k, n = 1] = step.split(':')
    await p.click(`.palette [data-block="${k}"]`)
    for (let i = 1; i < n; i++) await p.click('.row-block:nth-last-child(2) .stepper-btn:last-child')
  }
  await run(p)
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
  // Les autres modes se voient dès le début, fermés
  await p.see('.modes-locked', t('hub.modesLocked_other', { count: 2 }))
  await p.click('.mode.m-lab')
  assert.equal(await p.eval(() => window.location.hash), '')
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

/** Finit tous les mondes d'avant, sans les jouer. */
const finish = (...tracks) => sql(`INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT (SELECT MAX(id) FROM user), id, 1, 9, '[]', 1, NOW(), NOW() FROM level WHERE track IN (${tracks.map((x) => `'${x}'`).join(',')})`)

/** Joue des missions à la suite, en Python tapé, depuis la première affichée. */
async function winInPython(p, missions) {
  for (const [i, [name, code]] of missions.entries()) {
    if (i) await p.click('.win-actions .btn-next')
    await p.see('.card-intro h1', name)
    await ready(p)
    if (!(await p.has('.py-input'))) await p.click('.view-switch button', 'Python')
    await p.fill('.py-input', code)
    await p.see('.py-status', t('py.ok'))
    await run(p)
  }
}

test('Observatoire Zénith : calculs et comparaisons, en blocs puis en Python', async () => {
  const p = await guest()
  await p.see('.home-play')
  finish('tutorial', 'world1', 'world2', 'echo', 'cargo')
  await p.open('/#play')
  await winInPython(p, [['Le télémètre', 'x = distance()\nforward(x)\nturn_left()\nx = distance()\nforward(x)']])
  // Deuxième mission en blocs : le signe du calcul se change au toucher
  await p.click('.win-actions .btn-next')
  await p.see('.card-intro h1', 'Une case de moins')
  await ready(p)
  await p.click('.view-switch button', t('program.viewBlocks'))
  for (const k of ['scan', 'calc', 'movex', 'left', 'scan', 'movex']) await p.click(`.palette [data-block="${k}"]`)
  await p.click('.op-btn', '+')
  await p.see('.op-btn', '-')
  await run(p)
  await p.see('.win-badge', t('badges.math.name'))
  await p.click('.win-actions .btn-next')
  await winInPython(p, [
    ['Toujours le double', 'x = distance()\nfor i in range(3):\n    forward(x)\n    turn_left()\n    x = x * 2'],
    ['À mi-chemin', 'x = distance()\nx = x // 2\nforward(x)\nturn_left()\nx = distance()\nforward(x)'],
    ['Assez long ?', 'x = distance()\nif x < 3:\n    turn_left()\n    x = distance()\nforward(x)'],
    ["L'escalier de la tour", 'x = distance()\nturn_right()\nwhile x > 0:\n    forward(1)\n    turn_left()\n    forward(1)\n    turn_right()\n    x = x - 1\nforward(2)'],
    ['Le total', 'result = 0\nfor i in range(3):\n    x = distance()\n    forward(x)\n    result = result + x\n    turn_left()\nforward(result)\nturn_left()\nforward(1)'],
    ['Le grand miroir', 'while not arrived():\n    x = distance()\n    if x > 1:\n        x = x - 1\n        forward(x)\n        turn_left()\n    else:\n        turn_right()'],
  ])
  await p.see('.win-badge', t('badges.zenith.name'))
})

test('Nébuleuse Dédale : compter, chercher le meilleur, choisir', async () => {
  const p = await guest()
  await p.see('.home-play')
  finish('tutorial', 'world1', 'world2', 'echo', 'cargo', 'zenith')
  await p.open('/#play')
  const best = (start, sign) => `numbers = read_list()\nresult = ${start}\nfor x in numbers:\n    if x ${sign} result:\n        result = x\nforward(result)\n`
  const choose = '    turn_left()\n    x = distance()\n    result = x\n    turn_right()\n    turn_right()\n    x = distance()\n    while x < result:\n        turn_left()\n        x = distance()\n    forward(x)\n'
  await winInPython(p, [
    ['Les balises 7', 'numbers = read_list()\nresult = 0\nfor x in numbers:\n    if x == 7:\n        result = result + 1\nforward(result)\nturn_left()\nforward(2)'],
    ['Le plus grand', `${best(0, '>')}turn_left()\nforward(2)`],
    ['Le plus court', `${best(9, '<')}turn_right()\nforward(2)`],
    ['La spirale', 'x = distance()\nwhile x > 0:\n    forward(x)\n    turn_left()\n    x = x // 2'],
    ['Quatre directions', 'result = 0\nfor i in range(4):\n    turn_left()\n    x = distance()\n    if x > result:\n        result = x\nwhile x < result:\n    turn_left()\n    x = distance()\nforward(x)\njump()'],
    ['Les carrefours', `while not arrived():\n${choose}    jump()`],
    ['Le cœur du dédale', `while not arrived():\n${choose}    if ahead() == "trap":\n        jump()`],
  ])
  await p.see('.win-badge', t('badges.dedale.name'))
  await p.see('.win-part', 'Boussole stellaire')
  await p.open('/#certificates')
  await p.see('.cert-title', t('badges.choices.name'))
})

test('carte de la galaxie, histoire d\'un monde, puis révision expliquée', async () => {
  const p = await guest('/', { width: 375, height: 740 })
  await p.see('.home-play')
  finish('tutorial', 'world1', 'world2', 'echo')
  await p.open('/#map')
  await p.click('.map-world', 'Comète Cargo')
  await p.see('.map-facts', '0/7')
  await p.click('.picker .btn-primary')
  await p.see('[data-guide="run"]')
  await p.eval(() => document.querySelector('.loading-screen')?.click())
  await p.see('.story', 'Comète Cargo')
  await p.click('.intro-actions .btn-next')
  await p.click('.intro-actions .btn-next')
  await p.gone('.story')
  // Le monde en cours est centré dans la liste, sans décaler l'écran
  for (const [width, height] of [[375, 740], [1000, 480], [1366, 768]]) {
    await p.resize({ width, height })
    await p.open('/#home')
    await p.see('.home-modes')
    await p.hash('map')
    await p.see('.map-world.here')
    assert.deepEqual(await p.eval(() => [document.querySelector('.hub').scrollTop, document.querySelector('.hub').scrollLeft, document.querySelector('.hub-top').getBoundingClientRect().top]), [0, 0, 0])
  }
  await p.resize({ width: 375, height: 740 })
  // L'histoire ne revient pas toute seule
  await p.open('/#play/l-liste')
  await ready(p)
  assert.equal(await p.has('.story'), false)

  // Carte des missions, depuis le jeu : on change de monde, un monde fermé ne s'ouvre pas, on choisit une mission
  await p.click('.m-logo')
  await p.see('.route-node.on')
  await p.click('.pick-world', 'Nébuleuse Dédale')
  await p.see('.world-hero.locked', 'Nébuleuse Dédale')
  assert.equal(await p.has('.route-node:not(:disabled)'), false)
  await p.click('.pick-world', 'Station Orbite')
  await p.see('.world-hero', 'Station Orbite')
  await p.click('.route-node:not(:disabled)')
  await p.gone('.picker')
  await ready(p)

  // Deux étoiles avec des indices, il y a dix jours
  sql("UPDATE level_progress SET stars = 3, updated_at = NOW() WHERE user_id = (SELECT * FROM (SELECT MAX(id) FROM user) u)")
  sql("UPDATE level_progress p JOIN level l ON l.id = p.level_id SET p.stars = 2, p.updated_at = NOW() - INTERVAL 10 DAY, p.best_program = '[{\"k\":\"move\",\"n\":4}]' WHERE l.slug = 'tuto-pas' AND p.user_id = (SELECT * FROM (SELECT MAX(id) FROM user) u)")
  sql("INSERT INTO game_event (name, user_id, mode, ref, value, created_at) SELECT 'hint_used', MAX(id), 'adventure', 'tuto-pas', 2, NOW() - INTERVAL 10 DAY FROM user")
  await p.open('/#review')
  await p.see('.review-list', t('review.why.hints_other', { count: 2 }))
  await p.click('.review-list .ui-row')
  await ready(p)
  assert.equal(await p.has('.row-block'), false, 'la révision repart d\'un programme vide')
  await p.click('[data-block="move"]')
  for (let i = 1; i < 4; i++) await p.click('.stepper-btn:last-child')
  await run(p)
  await p.click('.win-actions .btn-next', t('review.back'))
  await p.see('.ui-empty')
})

test('Comète Cargo : les 7 missions, en blocs puis en Python, le badge et le certificat', async () => {
  const p = await guest()
  await p.see('.home-play')
  // Les mondes d'avant sont déjà finis
  finish('tutorial', 'world1', 'world2', 'echo')
  await p.open('/#play')
  await p.see('.card-intro h1', 'La première liste')
  await ready(p)
  for (const k of ['list', 'foreach', 'movex', 'left', 'move', 'right']) await p.click(`.palette [data-block="${k}"]`)
  await p.click('.list-box .stepper-btn:last-child')
  for (const [i, n] of [3, 1, 4].entries()) await p.fill(`.list-num:nth-child(${i + 1})`, n)
  await run(p)
  assert.match(await p.text('.mem-list'), /nombres\s*\[3, 1, 4\]/)

  await p.click('.win-actions .btn-next')
  await winInPython(p, [
    ['Le message du cargo', 'numbers = read_list()\nfor x in numbers:\n    forward(x)\n    jump()'],
    ['La bonne case', 'numbers = read_list()\nx = numbers[2]\nforward(x)\nturn_left()\nx = numbers[0]\nforward(x)'],
    ['Le nombre manquant', 'numbers = read_list()\nnumbers.append(4)\nfor x in numbers:\n    forward(x)\n    turn_right()\n    forward(2)\n    turn_left()'],
    ["Le message à l'envers", 'numbers = read_list()\nnumbers.reverse()\nfor x in numbers:\n    forward(x)\n    jump()'],
    ['La bonne clé', 'forward(2)\nnumbers = read_list()\nfor x in numbers:\n    if fits_door(x):\n        open_door(x)\nforward(4)'],
    ['Le cœur du cargo', 'numbers = read_list()\nnumbers.append(2)\nnumbers.reverse()\nfor x in numbers:\n    forward(x)\n    if ahead() == "trap":\n        jump()\n    else:\n        turn_left()'],
  ])
  await p.see('.win-badge', t('badges.cargo.name'))
  await p.open('/#certificates')
  await p.see('.cert-title', t('badges.lists.name'))
})
