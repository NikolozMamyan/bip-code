// Parcours qui font mal s'ils cassent, joués comme un joueur dans un vrai Chrome. Lancer : npm run e2e (MySQL démarré).
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { after, afterEach, before, test } from 'node:test'
import fr from '../../src/i18n/locales/fr.json' with { type: 'json' }
import { launchBrowser, until } from './browser.mjs'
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
afterEach(async () => {
  const done = pages.splice(0)
  // Sans cette fermeture, toutes les pages de la suite restent en mémoire (plus de 3 Go)
  for (const p of done) await p.close()
  for (const p of done) assert.deepEqual(p.errors, [], 'aucune erreur dans la page ni sur le serveur')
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

test('adresse à confirmer, puis mot de passe oublié sur un autre appareil', async () => {
  // Le jeton envoyé par e-mail n'est stocké que haché : on en pose un connu, comme s'il venait du lien reçu
  const link = (kind, token) => sql(`INSERT INTO mail_token (user_id, kind, token_hash, expires_at, created_at) SELECT id, '${kind}', SHA2('${token}', 256), NOW() + INTERVAL 1 DAY, NOW() FROM user WHERE email = 'zoe@example.test'`)
  const p = await guest()
  await account(p, 'register', 'zoe@example.test', 'Zoé')
  await p.click('.account-chip')
  await p.see('.account-verify', t('account.verifyNotice'))
  link('verify', 'e2e-confirmer-adresse')
  await p.open('/#verify/e2e-confirmer-adresse')
  await p.see('.mail-ok', t('mailLink.verifyOk'))
  await p.click('.mail-link .btn-primary')
  await p.see('.home-player-text', 'Zoé')
  await p.click('.account-chip')
  await p.see('.account-panel')
  assert.equal(await p.has('.account-verify'), false)
  // Case décochée à l'inscription ; on change d'avis dans le menu, gardé après rechargement
  assert.equal(await p.eval(() => document.querySelector('.account-panel input[type="checkbox"]').checked), false)
  await p.click('.account-panel .check-row input')
  await p.see('.account-panel .check-row input:checked')
  await p.open('/#home')
  await p.click('.account-chip')
  await p.see('.account-panel .check-row input:checked')

  const q = await guest()
  await q.click('.account-chip')
  await q.click('.account-panel button', t('account.haveAccount'))
  await q.click('.auth-forgot')
  await q.fill('.forgot input[type="email"]', 'zoe@example.test')
  await q.click('.forgot .btn-primary')
  await q.see('.forgot-sent', 'zoe@example.test')
  link('reset', 'e2e-nouveau-mot-de-passe')
  await q.open('/#reset/e2e-nouveau-mot-de-passe')
  await q.fill('.forgot input[autocomplete="new-password"]', 'nouveau-mot-2')
  await q.click('.forgot .btn-primary')
  await q.see('.mail-ok', t('mailLink.resetOk').slice(0, 20))
  // Le lien ne sert qu'une fois
  await q.open('/#reset/e2e-nouveau-mot-de-passe')
  await q.fill('.forgot input[autocomplete="new-password"]', 'encore-un-3')
  await q.click('.forgot .btn-primary')
  await q.see('.forgot [role="alert"]', t('mailLink.expired'))

  // Le premier appareil a été déconnecté ; le nouveau mot de passe ouvre le compte
  await p.open()
  await p.see('.welcome')
  await q.open('/#home')
  await q.click('.account-chip')
  await q.click('.account-panel button', t('account.haveAccount'))
  await q.fill('input[type="email"]', 'zoe@example.test')
  await q.fill('input[type="password"]', 'nouveau-mot-2')
  await q.click('.auth-card .btn-primary')
  await q.gone('.auth-dialog')
  await q.see('.home-player-text', 'Zoé')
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

  // Après sa réussite, il regarde la solution de l'autre se jouer sur le plateau
  await b.click('.link-btn', t('arena.solutions'))
  await b.click('.btn-sec', t('arena.solutionsShow'))
  await b.click('.arena-solutions details[open] .link-btn', t('replay.watch'))
  await b.see('.replay .board')
  // Animations réduites dans ce navigateur : la lecture attend qu'on la lance
  await b.click('.replay-tools button', t('replay.play'))
  await b.see('.replay-tools button', t('replay.again'))
  await b.press('Escape')
  await b.gone('.replay')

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

test('au clavier seul : jouer une mission, corriger un échec, déplacer un bloc', async () => {
  const p = await guest()
  const says = (text) => until(`entendre « ${text} »`, async () => (await p.eval(() => [...document.querySelectorAll('.sr-only[role="status"]')].map((e) => e.textContent).join(' '))).includes(text))
  await p.hash('play')
  await p.see('[data-guide="run"]')
  // Passe le chargement, puis les présentations de blocs, dont Tab ne sort pas
  await p.press('Enter')
  await p.gone('.loading-screen')
  await p.see('.intro-card')
  await p.press('Tab', 5)
  assert.equal(await p.eval(() => !!document.activeElement.closest('.intro-card')), true, 'Tab reste dans la fenêtre')
  // L'histoire du monde, puis le nouveau bloc
  await until('la fermeture des fenêtres', async () => { await p.press('Escape'); return !(await p.has('.intro-card')) })
  await p.see('.intro-card', null, 500).then(() => p.press('Escape'), () => {})
  assert.equal(await p.eval(() => document.activeElement.matches('h1')), true, 'le clavier repart du titre de la mission')
  assert.match(await p.text('.scene caption'), /Bip : colonne 1/)

  // Un bloc, trop court : échec, et le clavier est sur « Corriger »
  await p.tabTo('.skip-link', 'Shift+Tab')
  await p.press('Enter')
  assert.equal(await p.eval(() => document.activeElement.dataset.block), 'move')
  await p.press('Enter')
  await says('Ajouté. Ligne 1 : avancer(1)')
  await p.press('Control+Enter')
  await p.see('.btn-fix')
  await until('le clavier sur « Corriger »', async () => (await p.focused()) === t('overlay.fix'))
  await says('Bip : colonne 2')
  await p.press('Enter')
  await p.gone('.btn-fix')
  assert.equal(await p.eval(() => document.activeElement.dataset.block), 'move', 'le clavier revient où il était')

  // Trois avancer(1) de plus, l'un déplacé puis supprimé, et le bon nombre
  await p.press('Enter')
  await p.tabTo('.row-block .blk-handle')
  await p.press('+', 2)
  await says('Ligne 1 : avancer(3)')
  await p.press('Alt+ArrowDown')
  await says('Déplacé. Ligne 2 : avancer(3)')
  assert.equal(await p.focused(), t('program.handle'), 'le clavier suit le bloc')
  await p.press('Alt+ArrowUp')
  await says('Déplacé. Ligne 1 : avancer(3)')
  // Le jeu rend le clavier au bloc déplacé à l'image suivante : une touche plus rapide viserait le mauvais bloc
  await p.eval(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true)))))
  await p.press('ArrowDown')
  await p.press('Delete')
  await says('Supprimé : avancer(1)')
  await p.press('+')
  await says('Ligne 1 : avancer(4)')
  await p.press('n', 2)
  await says('Bip : colonne')
  await p.press('r')
  await p.press('Control+Enter')
  await p.see('.win-actions')
  await until('le clavier dans la victoire', () => p.eval(() => !!document.activeElement.closest('.win')))
  await p.gone('.save-note')
  await p.tabTo('.btn-next')
  await p.press('Enter')
  await p.gone('.win')
  await until('la mission suivante', () => p.eval(() => !!document.activeElement.closest('h1, [aria-modal="true"]')))
})

test('au clavier seul : dessiner une mission dans le Créateur', async () => {
  const p = await guest('/#creator/edit')
  await p.see('.creator-grid')
  await p.tabTo('.creator-tool')
  await until('l\'outil Mur', async () => { await p.press('Tab'); return (await p.focused()).includes(t('creator.tool.wall')) })
  await p.press('Enter')
  await p.tabTo('[role="gridcell"]')
  assert.match(await p.focused(), /Colonne 1, ligne 1 : Bip, tourné vers la droite/)
  await p.press('ArrowRight', 2)
  await p.press('ArrowDown')
  await p.press('Enter')
  assert.equal(await p.focused(), t('creator.cell', { x: 3, y: 2, what: t('creator.tool.wall') }))
  // Un seul arrêt de Tab pour tout le plateau
  await p.press('Tab')
  assert.equal(await p.eval(() => !!document.activeElement.closest('.creator-grid')), false)
  await p.press('Shift+Tab')
  assert.match(await p.focused(), /Colonne 3, ligne 2/)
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
    ['La machine à moitiés', 'def helper(x):\n    x = x // 2\n    return x\nx = distance()\nresult = helper(x)\nforward(result)\nturn_left()\nforward(x)\nturn_right()\nforward(result)'],
    ['Le grand miroir', 'while not arrived():\n    x = distance()\n    if x > 1:\n        x = x - 1\n        forward(x)\n        turn_left()\n    else:\n        turn_right()'],
  ])
  await p.see('.win-badge', t('badges.zenith.name'))
})

test('Lune Écho : une fonction avec un paramètre, en blocs puis en Python', async () => {
  const p = await guest()
  await p.see('.home-play')
  finish('tutorial', 'world1', 'world2')
  sql("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT (SELECT MAX(id) FROM user), id, 1, 9, '[]', 1, NOW(), NOW() FROM level WHERE track = 'echo' AND position < 6")
  await p.open('/#play/e-marches')
  await ready(p)
  const block = (k) => p.click(`.palette [data-block="${k}"], .m-palette [data-block="${k}"]`)
  for (const k of ['funcx', 'movex', 'left', 'move', 'right']) await block(k)
  // Les appels vont après la fonction, au premier niveau
  await p.click('.slot[data-slot="end"]')
  for (const n of [3, 1, 2]) {
    await block('callx')
    for (let i = 1; i < n; i++) await p.click('.prog .row-block:nth-last-child(2) .stepper-btn:last-child')
  }
  await run(p)
  await p.click('.win-actions .btn-next')
  await winInPython(p, [['Les puits profonds', 'def helper(x):\n    turn_left()\n    forward(x)\n    turn_left()\n    turn_left()\n    forward(x)\n    turn_left()\n    forward(2)\nhelper(1)\nhelper(3)\nhelper(2)']])
  await p.click('.win-actions .btn-next')
  await p.see('.card-intro h1', "Le cœur d'Écho")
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
    ['Le message codé', 'def helper(x):\n    x = x // 2\n    return x\nnumbers = read_list()\nfor x in numbers:\n    result = helper(x)\n    turn_left()\n    forward(result)\n    turn_right()\n    forward(x)'],
    ['Le cœur du dédale', `while not arrived():\n${choose}    if ahead() == "trap":\n        jump()`],
  ])
  await p.see('.win-badge', t('badges.dedale.name'))
  await p.see('.win-part', 'Boussole stellaire')
  await p.open('/#certificates')
  await p.see('.cert-title', t('badges.choices.name'))
})

test('vaisseau : une pièce mène à sa mission, un monde terminé offre son skin', async () => {
  const p = await guest()
  await p.see('.home-ship-tag', '0/7', 40_000)
  await p.click('.home-ship')
  await p.see('.part-text', 'Tableau de bord')
  await p.click('.dock-part:nth-child(3)')
  await p.see('.part-wait', 'Tutoriel')
  // Skin verrouillé : essayé, pas gardé
  await p.click('.ui-tab', t('ship.tabs.skin'))
  await p.click('.dock-item', 'Abeille')
  await p.see('.dock-state', `${t('ship.trying')} : Abeille`)
  await p.see('.dock-item.on', 'Éclaireur')
  // Dernière mission du Tutoriel : le vaisseau revient avec sa pièce
  sql("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT (SELECT MAX(id) FROM user), id, 1, 9, '[]', 1, NOW(), NOW() FROM level WHERE track = 'tutorial' AND slug <> 'tuto-defi'")
  const solution = [{ id: 'a', k: 'loopwhile', c: 'notArr', body: [{ id: 'b', k: 'cond', c: 'trapA', then: [{ id: 'c', k: 'jump' }], other: [{ id: 'd', k: 'move', n: 1 }] }] }]
  await p.eval((id, prog) => localStorage.setItem(`bipcode.drafts.${id}`, JSON.stringify({ 'tuto-defi': prog })), sql('SELECT BIN_TO_UUID(uuid) FROM user ORDER BY id DESC LIMIT 1').match(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/)[0], solution)
  await p.open('/#play/tuto-defi')
  await p.see('.prog .row-block')
  await ready(p)
  // Six tirages de pièges à la suite : plus long qu'une mission ordinaire
  await p.click('[data-guide="run"]')
  await p.see('.win-actions', null, 45_000)
  await p.gone('.save-note')
  await p.see('.win-part', 'Tableau de bord')
  await p.see('.win-ship')
  await p.open('/#ship')
  await p.see('.dock-state', t('ship.fixed', { n: 1, total: 7 }))
  await p.see('.part-text', 'Panneaux solaires')
  await p.click('.ui-tab', t('ship.tabs.skin'))
  await p.click('.dock-item', 'Abeille')
  await p.see('.dock-item.on', 'Abeille')
  await p.gone('.dock-item.on', 'Éclaireur')
  await until('l\'enregistrement du skin', () => sql('SELECT items FROM ship_layout').includes('bee'))
  await p.open('/#ship')
  await p.click('.ui-tab', t('ship.tabs.skin'))
  await p.see('.dock-item.on', 'Abeille')
  await p.click('.ui-tab', t('ship.tabs.repair'))
  await p.click('.part-card .btn-primary')
  await ready(p)
  assert.match(await p.eval(() => location.hash), /^#play/)
})

test('boutique : un objet se vise, s\'achète en cristaux et se porte', async () => {
  const p = await guest()
  await p.see('.home-ship-tag', '0/7', 40_000)
  sql("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT (SELECT MAX(id) FROM user), id, 1, 9, '[]', 1, NOW(), NOW() FROM level WHERE slug = 'tuto-pas'")
  sql("INSERT INTO xp_event (user_id, kind, dedupe_key, amount, created_at) SELECT (SELECT MAX(id) FROM user), 'daily', CONCAT('daily:test:', id), 1, NOW() FROM level LIMIT 12")
  await p.open('/')
  await p.see('.home-goal', '120')
  await p.click('.home-goal')
  await p.see('.shop-wallet', '120')
  // Trop cher : essayé, puis choisi comme objectif
  await p.click('.shop-try', 'Licorne')
  await p.see('.dock-state', 'Licorne')
  await p.click('.shop-item.trying .shop-buy', t('shop.setGoal'))
  await p.see('.shop-item.trying .shop-buy', t('shop.goal'))
  // Essayé, puis acheté : porté aussitôt
  await p.click('.shop-try', 'Cœurs')
  await p.click('.shop-item.trying .shop-buy', t('shop.buy'))
  await p.see('.shop-wallet', '20')
  await until('la traînée portée', () => sql('SELECT items FROM ship_layout').includes('heart'))
  await p.open('/')
  await p.see('.home-goal', 'Licorne')
})

test('espace parents : l\'enfant entre le code, le parent suit ses progrès, l\'enfant peut arrêter', async () => {
  sql("INSERT INTO feature_flag (name, enabled) VALUES ('parents', 1), ('founder_interest', 1)")
  const parent = await guest()
  await account(parent, 'register', 'parent@example.test', 'Parent')
  await parent.click('.home-more .link-btn', t('parents.title'))
  await parent.click('.parents .btn-primary', t('parents.getCode'))
  await parent.see('.parent-code')
  const code = (await parent.eval(() => document.querySelector('.parent-code').textContent)).trim()

  const child = await guest('/', { width: 375, height: 740 })
  sql("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT (SELECT MAX(id) FROM user), id, 3, 1, '[]', 1, NOW(), NOW() FROM level WHERE slug = 'tuto-pas'")
  await child.hash('parents')
  await child.fill('.parent-join .mono', code)
  await child.fill('.parent-join label:nth-of-type(2) input', 'Lou')
  await child.click('.parent-join .btn-primary')
  await child.see('.parent-by', 'Parent')

  await parent.open('/#parents')
  await parent.see('.parent-child h2', 'Lou')
  await parent.see('.parent-stats', '1/')
  // Rien en vente sans clé Stripe : les offres le disent, sans bouton d'achat
  await parent.click('.parent-more .btn-sec')
  await parent.see('.offer.main', t('offers.notYet'))
  await parent.gone('.offer .btn-primary')

  await child.click('.parent-by .link-btn')
  await child.click('.parent-by .link-btn', t('parents.yes'))
  await child.gone('.parent-by')
})

test('tutoriel sur téléphone : la main guide les gestes des missions 3 à 6, et l\'indice s\'ouvre depuis l\'échec', async () => {
  const p = await guest('/', { width: 390, height: 740 })
  await p.see('.home-play')
  sql("INSERT INTO level_progress (user_id, level_id, stars, best_block_count, best_program, completions, first_completed_at, updated_at) SELECT (SELECT MAX(id) FROM user), id, 1, 9, '[]', 1, NOW(), NOW() FROM level WHERE slug IN ('tuto-pas', 'tuto-virage')")
  const block = (k) => p.click(`.palette [data-block="${k}"], .m-palette [data-block="${k}"]`)
  const guide = (key) => p.see('.guide-tip', t(`guide.${key}`))
  const steps = async (n) => { for (let i = 1; i < n; i++) await p.click('.prog .row-block:nth-last-child(2) .stepper-btn:last-child') }
  await p.open('/#play/tuto-variables')
  await ready(p)
  await guide('setvar')
  await block('setvar')
  await guide('setval')
  // Programme incomplet : l'indice se demande depuis le panneau d'échec, et Bip le dit
  await p.click('[data-guide="run"]')
  await p.click('.btn-ask')
  await p.see('.hint', 'terminal vert')
  await p.see('.m-bubble', 'terminal vert')
  // Comme un vrai joueur, touche par touche : le 0 de départ s'efface tout seul, et la case peut se vider
  const typed = () => p.eval(() => document.querySelector('.prog input.num').value)
  assert.equal(await typed(), '0')
  await p.click('.prog input.num')
  assert.equal(await typed(), '')
  await p.press('7')
  assert.equal(await typed(), '7')
  await p.press('Backspace')
  assert.equal(await typed(), '')
  await p.press('4')
  await p.press('2')
  assert.equal(await typed(), '42')
  await p.gone('.guide-tip')
  await block('move')
  await steps(3)
  await block('open')
  await block('move')
  await steps(4)
  await run(p)

  await p.click('.win-actions .btn-next')
  await p.see('[data-block="cond"]')
  await ready(p)
  await block('move')
  await steps(2)
  await guide('cond')
  await block('cond')
  await guide('condThen')
  await block('left')
  await guide('condElse')
  await p.click('.slot[data-slot="other"]')
  await p.gone('.guide-tip')
  await block('right')
  await guide('condAfter')
  await p.click('.slot[data-slot="end"]')
  await block('move')
  await steps(2)
  await run(p)

  await p.click('.win-actions .btn-next')
  await p.see('[data-block="repeat"]')
  await ready(p)
  await guide('loop')
  await block('repeat')
  await guide('loopBody')
  for (const k of ['move', 'left', 'move', 'right']) await block(k)
  await guide('loopAfter')
  await p.click('.slot[data-slot="end"]')
  await block('move')
  await run(p)

  // Mission 6 : « tant que », « si » dedans, « sauter », un geste à la fois
  await p.click('.win-actions .btn-next')
  await p.see('[data-block="loopwhile"]')
  await ready(p)
  await guide('defiLoop')
  await block('loopwhile')
  await guide('defiCond')
  await block('cond')
  await guide('defiJump')
  await block('jump')
  await guide('defiElse')
  await p.click('.slot[data-slot="other"]')
  await guide('defiMove')
  await block('move')
  await guide('defiRun')
  await run(p)
})

test('après une victoire : l\'accueil est déjà à jour, sans repasser par les anciens chiffres', async () => {
  const p = await guest('/', { width: 390, height: 740 })
  await p.see('.modes-locked')
  const home = () => p.eval(() => performance.getEntriesByType('resource').filter((r) => /\/(me\/(profile|progress|progression)|daily)$/.test(r.name)).length)
  const block = (k) => p.click(`.m-palette [data-block="${k}"]`)
  const steps = async (n) => { for (let i = 1; i < n; i++) await p.click('.prog .row-block:nth-last-child(2) .stepper-btn:last-child') }
  await p.hash('play')
  await ready(p)
  await block('move')
  await steps(4)
  await run(p)
  await p.click('.win-actions .btn-next')
  await p.see('[data-block="left"]')
  await ready(p)
  await block('move')
  await steps(4)
  await block('left')
  await block('move')
  await steps(2)
  const before = await home()
  await run(p)
  await p.see('.win-find', t('story.found'))
  await until('relire l\'accueil pendant la victoire', async () => (await home()) >= before + 4)
  // API coupée : ce qui s'affiche ne peut venir que de la relecture faite pendant la victoire
  await p.block(true)
  await p.hash('home')
  await p.see('.home-play', t('hub.continue'))
  assert.match(await p.text('.home-stars'), /6/)
  assert.equal(await p.has('.modes-locked'), false, 'les modes sont ouverts dès l\'arrivée')
  await p.block(false)
  await p.hash('map/tutorial')
  await p.see('.map-finds summary', '1/3')
})

test('changer d\'écran sur téléphone : ni chargeur entre deux, ni défilement gardé, ciel visible', async () => {
  const p = await guest('/', { width: 375, height: 740 })
  await p.see('.home-play')
  finish('tutorial')
  await p.open('/')
  await p.see('.home-modes')
  await until('les écrans téléchargés en avance', () => p.eval(() => ['MapScreen', 'ArenaScreen'].every((n) => performance.getEntriesByType('resource').some((r) => r.name.includes(n)))))
  await p.eval(() => new Promise((ok) => requestIdleCallback(() => ok(true))))
  for (const screen of ['map', 'profile', 'arena']) {
    await p.hash('home')
    await p.see('.home-modes')
    await p.eval(() => {
      window.scrollTo(0, 200)
      window.sawLoader = false
      new MutationObserver(() => { if (document.querySelector('.screen-center, .bip-loader')) window.sawLoader = true }).observe(document.body, { childList: true, subtree: true })
    })
    assert.equal(await p.eval(() => window.scrollY), 200)
    await p.hash(screen)
    await p.see(`.hub.${screen}`)
    assert.deepEqual(await p.eval(() => [window.scrollY, window.sawLoader, getComputedStyle(document.querySelector('.hub')).backgroundImage]), [0, false, 'none'], screen)
  }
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

test('certificat final : page publique, image avec QR code et portfolio', async () => {
  const p = await guest()
  await p.see('.home-play')
  finish('tutorial', 'world1', 'world2', 'echo', 'cargo', 'zenith', 'dedale')
  await p.open('/#certificates')
  await p.click('.cert:first-of-type .cert-head', t('badges.graduate.name'))
  await p.see('.cert[open] .cert-code', t('cert.py.finalTitle'))
  // Le fichier fabriqué dans la page est gardé au lieu d'être enregistré
  await p.eval(() => { URL.createObjectURL = (b) => { window.lastFile = b; return '#' } })
  await p.click('.cert[open] .link-btn', t('cert.publish'))
  await p.see('.cert[open] a.link-btn', t('cert.see'))
  await p.click('.cert[open] .btn-replay', t('cert.image'))
  const png = await until('recevoir l\'image', () => p.eval(() => window.lastFile && createImageBitmap(window.lastFile).then((i) => [window.lastFile.type, i.width, i.height])))
  assert.deepEqual(png, ['image/png', 1200, 630])
  const certificate = await p.eval(() => document.querySelector('.cert[open] a.link-btn').hash)
  await p.click('.folio-link .link-btn', t('portfolio.publish'))
  await p.see('.folio-link a.link-btn')
  const portfolio = await p.eval(() => document.querySelector('.folio-link a.link-btn').hash)

  const visit = await visitor(`/${portfolio}`)
  await visit.see('.folio-skills a', t('badges.graduate.name'))
  await visit.see('.qr')
  assert.equal(await visit.eval(() => document.querySelectorAll('.folio-skills a').length), 1, 'les autres certificats restent privés')
  await visit.open(`/${certificate}`)
  await visit.see('.pubcert-card h1', t('badges.graduate.name'))
  await p.click('.folio-link .link-btn', t('cert.withdraw'))
  await p.see('.folio-link .link-btn', t('portfolio.publish'))
  await visit.open(`/${portfolio}`)
  await visit.see('[role="alert"]', 'n\'est plus public')
})

test('collection partagée, puis concours jusqu\'au gagnant', async () => {
  const author = await guest()
  await account(author, 'register', 'zoe@example.test', 'Zoé')
  await author.see('.home-player-text', 'Zoé')
  for (const name of ['Petit saut', 'Grand saut']) {
    await author.hash('creator/edit')
    await author.fill('.v2-field .v2-input', name)
    await author.click('.creator-tool', t('creator.tool.exit'))
    await author.click('.creator-grid button:nth-child(6)')
    await author.click('.btn-primary', t('creator.tryIt'))
    await win(author, 'move:5')
    await author.click('.win-actions .btn-next')
    await author.see('.ui-item', name)
  }
  await author.click('.ui-tab', t('collection.tab'))
  await author.click('.btn-primary', t('collection.new'))
  await author.fill('.v2-field .v2-input', 'Le monde de Zoé')
  await author.click('.adm-chip', 'Grand saut')
  await author.click('.adm-chip', 'Petit saut')
  await author.click('.ui-wide', t('admin.event.save'))
  await author.see('.review-list li:first-child', 'Grand saut')
  const link = await author.eval(() => window.location.hash)

  const player = await visitor(`/${link}`)
  await player.see('.welcome-invite', t('collection.welcome'))
  await player.click('.welcome-play')
  await player.click('.btn-primary', t('arena.play'))
  await win(player, 'move:5')
  await player.click('.win-actions .btn-next', t('collection.back'))
  await player.see('.ui-empty', '1/2')

  const admin = await guest()
  await account(admin, 'register', 'jury@example.test', 'Jury')
  console_('app:user:admin', 'jury@example.test')
  await admin.open('/#admin')
  await admin.click('button', t('admin.tabGame'))
  const fill = (n, v) => admin.eval((i, text) => {
    const e = document.querySelectorAll('[data-contest] .adm-form input')[i]
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, text)
    e.dispatchEvent(new Event('input', { bubbles: true }))
  }, n, v)
  await admin.see('[data-contest] .adm-form')
  for (const [i, v] of ['Sauts', 'La plus belle mission à sauts.', 'Jumps', 'The best jumping mission.'].entries()) await fill(i + 3, v)
  await admin.click('[data-contest] .btn-sec', t('admin.school.create'))
  await admin.see('[data-contest] .creation', t('admin.contest.open'))

  await author.open('/#creator')
  await author.click('.ui-tab', t('contest.tab'))
  await author.see('.contest', 'Sauts')
  await author.eval(() => {
    const s = document.querySelector('.contest select')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, s.options[1].value)
    s.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await author.click('.contest .btn-primary', t('contest.enter'))
  await author.see('.contest', t('creator.status.pending'))
  await admin.open('/#admin')
  await admin.click('button', t('admin.tabGame'))
  await admin.click('.creation .adm-chip', t('admin.decide.public'))
  await admin.see('.adm-empty', t('admin.moderationEmpty'))
  sql("UPDATE contest SET starts_on = '2026-01-01', ends_on = '2026-01-31'")
  await admin.open('/#admin')
  await admin.click('button', t('admin.tabGame'))
  await admin.click('[data-contest] .adm-chip', t('admin.contest.choose'))
  await admin.click('[data-contest] .adm-chip', t('admin.contest.sure'))
  await admin.see('[data-contest] .creation', '★')
  await author.open('/#creator')
  await author.click('.ui-tab', t('contest.tab'))
  await author.see('.contest .v2-list', t('contest.winner'))
})

test('page de contenu : mini-jeu en blocs, puis partie lancée sans second clic', async () => {
  const p = await visitor('/boucle-python/', { width: 390, height: 844 })
  await p.click('.mg-palette button', 'répéter')
  await p.click('[data-n="1"]')
  await p.click('.mg-palette button', 'sauter')
  await p.click('.mg-run')
  await p.click('.mg-win .btn', 'Niveau suivant')
  await p.click('.mg-palette button', 'répéter')
  for (let i = 0; i < 2; i++) await p.click('[data-n="1"]')
  for (const b of ['avancer', 'gauche', 'avancer', 'droite']) await p.click('.mg-palette button', b)
  await p.click('.mg-run')
  // Sur téléphone, le plateau revient à l'écran tout seul quand Bip démarre
  await until('voir le plateau', () => p.eval(() => { const r = document.querySelector('.mg-board').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }))
  await p.click('.mg-win .btn', 'Continuer dans le jeu')
  await p.see('.account-chip')
  assert.equal(await p.has('.welcome'), false)
  assert.match(sql('SELECT campaign, user_id IS NOT NULL AS joueur FROM visit'), /page-boucle-python\s+1/)
})

test('textes légaux : ouverts depuis l\'accueil et l\'inscription, visites refusées puis acceptées', async () => {
  const p = await visitor('/', { width: 375, height: 740 })
  for (const page of ['mentions-legales', 'conditions', 'confidentialite']) await p.see(`.welcome .legal-links a[href="/${page}/"]`)
  await p.click('.welcome-login')
  await p.click('.auth-card button', t('auth.tabRegister'))
  await p.see('.auth-legal .legal-links')
  for (const page of ['mentions-legales', 'conditions', 'confidentialite']) {
    await p.open(`/${page}/`)
    await p.see('.legal h2')
    assert.equal(await p.eval(() => document.documentElement.scrollWidth <= innerWidth), true, `${page} tient dans la largeur`)
  }
  const refused = () => p.eval(() => localStorage.getItem('bipcode.nomeasure') === '1' && !localStorage.getItem('bipcode.visitor'))
  await p.click('[data-measure]', 'Ne plus compter mes visites')
  assert.equal(await refused(), true)
  await p.click('[data-measure]', 'Compter de nouveau mes visites')
  assert.equal(await refused(), false)
})

test('page de contenu : mini-jeu en Python, erreur expliquée puis réussite', async () => {
  const p = await visitor('/apprendre-python/')
  await p.fill('.mg textarea', 'foward(3)')
  await p.click('.mg-run')
  await p.see('.mg-say', 'Tu voulais dire forward')
  await p.fill('.mg textarea', 'forward(3)\nturn_left()\nforward(2)')
  await p.click('.mg-run')
  await p.see('.mg-win .btn', 'Niveau suivant')
})

test('duel contre Bip-Bot : on vise sur le plateau, le fantôme montre le virage, puis on joue', async () => {
  const p = await guest('/', { width: 375, height: 740 })
  await p.see('.home-play')
  await p.hash('arena')
  await p.click('button', t('versus.botShort'))
  await p.see('.vs-screen')
  // Toujours la même carte : base en bas à gauche, tournée vers le haut
  sql("UPDATE versus SET map = 'cross'")
  await p.open(await p.eval(() => window.location.pathname + window.location.hash))
  await p.click('.vs-rules .btn-run')
  await p.see('.aim-cell.on', '1')
  await p.click('.aim-cell', '2')
  await p.click('.aim-turn', t('versus.then_right'))
  await p.see('.vs-send', `${t('versus.aimMove_other', { count: 2 })}, puis ${t('versus.aim_right')}`)
  await p.see('.aim-ghost')
  // Personne en face : le zap ne se gaspille pas
  assert.equal(await p.eval(() => document.querySelector('.vs-zap').disabled), true)
  await p.click('.vs-send')
  // Bip-Bot a répondu : c'est de nouveau à moi, au bon endroit et dans le bon sens
  await p.see('.vs-bar-chip', t('versus.turn', { n: 2, max: 25 }))
  await p.see('.vs-send:not(:disabled)')
  assert.match(await p.eval(() => document.querySelector('.duel-bot').style.transform), /translate\(0px, 240px\)/)
  assert.match(await p.eval(() => document.querySelector('.duel-bot .bot-dir').style.transform), /rotate\(360deg\)|rotate\(0deg\)/)
})

test('Vrai Python : écrire, corriger une faute, enchaîner, puis arriver à l\'offre', async () => {
  sql("INSERT INTO feature_flag (name, enabled) VALUES ('courses', 1) ON DUPLICATE KEY UPDATE enabled = 1")
  const p = await guest('/', { width: 375, height: 740 })
  await p.see('.home-play')
  await p.hash('course')
  await p.click('.course .btn-primary', t('course.start'))
  await ready(p)
  await p.fill('.py-input', 'forward(4)\nturn_lft()\nforward(2)')
  await p.click('[data-guide="run"]')
  await p.see('body', t('py.failTitle', { n: 2 }))
  await p.fill('.py-input', 'forward(4)\nturn_left()\nforward(2)')
  await p.click('[data-guide="run"]')
  await p.click('button', t('overlay.next'))
  await p.see('body', 'Trois fautes de frappe')
  await ready(p)
  await p.fill('.py-input', 'for i in range(3):\n    forward(2)\n    turn_left()\n    forward(1)\n    turn_right()')
  await p.click('[data-guide="run"]')
  // La mission suivante est dans l'offre : retour à la liste, qui l'explique
  await p.click('button', t('overlay.next'))
  await p.see('.course-offer', t('course.seeOffer'))
  assert.equal(await p.eval(() => document.querySelectorAll('.course-mission.done').length), 2)
})

test('offres : une mission verrouillée mène à la boutique, une formule, un bouton, puis le merci', async () => {
  sql("INSERT INTO feature_flag (name, enabled) VALUES ('payments', 1), ('courses', 1), ('parents', 1) ON DUPLICATE KEY UPDATE enabled = 1")
  const p = await guest('/', { width: 390, height: 844 })
  await p.see('.home-play')
  await p.hash('course')
  await p.click('.course-mission.locked', t('course.family'))
  await p.see('.offer.main .store-buy', '39,99')
  await p.click('.store-plan', t('offers.monthly'))
  await p.see('.offer.main .store-buy', '4,99')
  // Stripe et la relecture du paiement sont imités : aucun appel ne sort de la page
  await p.eval(() => {
    const real = window.fetch
    window.asked = []
    window.fetch = async (...a) => {
      const url = String(a[0]?.url ?? a[0])
      if (url.endsWith('/checkout')) { window.asked.push(url); return new Promise(() => {}) }
      if (!url.endsWith('/offers/confirm')) return real(...a)
      const r = await real(url.replace('/confirm', ''), { ...a[1], method: 'GET', body: undefined })
      return new Response(JSON.stringify({ ...(await r.json()), plans: ['free', 'family'] }), { headers: { 'Content-Type': 'application/json' } })
    }
  })
  await p.click('.offer.main .store-buy')
  await p.see('.store-buy[aria-busy="true"]', t('offers.opening'))
  assert.deepEqual(await p.eval(() => window.asked.map((u) => u.split('/').at(-2))), ['family_monthly'])
  await p.hash('offers/cs_test_0123456789')
  await p.see('.offer-back.done', t('offers.backDone'))
  await p.see('.offer-back.done .store-buy', t('offers.needAccount'))
  await p.click('.offer-back.done button', t('offers.playNow'))
  await p.see('.course')
})

test('alertes joueurs : l\'admin règle son adresse, le bouton de l\'e-mail fait apparaître le message chez l\'invité', async () => {
  const admin = await guest()
  await account(admin, 'register', 'admin-alertes@example.test', 'Chef')
  sql("UPDATE `user` SET admin = 1 WHERE display_name = 'Chef'")
  await admin.open('/#admin')
  await admin.click('.ui-tabs button, [role="tab"]', t('mailAdmin.tab'))
  await admin.fill('.adm-alerts input[type="email"]', 'equipe@example.test')
  await admin.click('.adm-check', t('playerAlerts.onPlay'))
  await admin.click('.adm-alerts .btn-primary', t('playerAlerts.save'))
  await admin.see('.adm-alerts .btn-sec', t('playerAlerts.test'))

  const p = await guest('/', { width: 390, height: 844 })
  await p.see('.home-play')
  assert.equal(await p.has('.save-ask'), false)
  // Le lien de l'e-mail, signé comme par le serveur (PlayerAlerts::token)
  const hex = sql('SELECT LOWER(HEX(uuid)) AS u FROM `user` ORDER BY id DESC LIMIT 1').match(/[0-9a-f]{32}/)[0]
  const secret = readFileSync(new URL('../../../api/.env.test', import.meta.url), 'utf8').match(/^APP_SECRET='?([^'\r\n]+)/m)[1]
  const body = `${hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')}.${Math.floor(Date.now() / 1000) + 3600}`
  const link = `/#nudge/${body}.${createHmac('sha256', secret).update(`player-nudge:${body}`).digest('hex').slice(0, 32)}`
  const mail = await visitor(link)
  await mail.see('.mail-ok', 'Message envoyé')
  await mail.open(link)
  await mail.see('[role="status"]', 'demain')

  await p.open('/')
  await p.see('.save-ask', t('saveAsk.title'))
  await p.click('.save-ask .store-buy', t('account.saveProgress'))
  await p.see('.auth-card')
  await p.open('/')
  await p.see('.home-play')
  assert.equal(await p.has('.save-ask'), false, 'une seule fois')
})
