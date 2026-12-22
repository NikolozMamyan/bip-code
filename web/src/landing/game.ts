import { cellType, countBlocks, dronePos, simulate, starsFor, worldDef } from '../game/engine'
import { keepIds, parsePython } from '../game/pyParse'
import { toPython } from '../game/python'
import { play, setSoundOn, soundOn } from '../game/sfx'
import type { Block, BlockKind, Branch, Frame, LevelDefinition, Program, World } from '../game/types'
import { translate, type Msg } from '../i18n/i18n'
import { block, GAMES } from './levels'

/**
 * Mini-jeu des pages de contenu : le vrai moteur (engine.ts), sans React ni compte.
 * Rien n'est enregistré ; le jeu complet commence avec le bouton « Jouer ».
 */

const LABEL: Partial<Record<BlockKind, string>> = { move: 'avancer', left: 'gauche', right: 'droite', jump: 'sauter', zap: 'zapper', repeat: 'répéter', cond: 'si' }
const COND_LABEL: Record<string, string> = { trapA: 'piège devant', sigG: 'feu vert' }
const ICON: Partial<Record<BlockKind, string>> = {
  move: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  left: '<path d="M9 5L4 10l5 5M4 10h9a6 6 0 0 1 6 6v3"/>',
  right: '<path d="M15 5l5 5-5 5M20 10h-9a6 6 0 0 0-6 6v3"/>',
  jump: '<path d="M4 18C5 6 17 6 19 16M14 13l5 4 3-6"/>',
  zap: '<path d="M13 2L5 13h6l-1 9 9-12h-6z"/>',
  repeat: '<path d="M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5"/>',
  cond: '<path d="M12 21v-7M12 14L5 7M12 14l7-7M5 12V7h5M19 12V7h-5"/>',
}
const SNIPPET: Partial<Record<BlockKind, string>> = { move: 'forward(1)', left: 'turn_left()', right: 'turn_right()', repeat: 'for i in range(3):' }
const DRONE = '<svg viewBox="0 0 60 60" aria-hidden="true"><rect x="6" y="12" width="16" height="4" rx="2" fill="#C9C3FF"/><rect x="38" y="12" width="16" height="4" rx="2" fill="#C9C3FF"/><path d="M14 16v6M46 16v6" stroke="#6156D6" stroke-width="3"/><rect x="12" y="20" width="36" height="22" rx="11" fill="#2A2466" stroke="#FF5D73" stroke-width="2.5"/><circle cx="30" cy="31" r="6" fill="#FF5D73"/><circle cx="30" cy="31" r="2.4" fill="#FFE1E6"/></svg>'
const CRYSTAL = '<svg class="mg-crystal" viewBox="0 0 26 34" aria-hidden="true"><path d="M13 1l12 11-12 21L1 12z" fill="#5FD3FF" stroke="#1F7FAE" stroke-width="2" stroke-linejoin="round"/><path d="M1 12h24M13 1l-5 11 5 21 5-21z" fill="none" stroke="#C9F1FF" stroke-width="1.5" stroke-linejoin="round"/></svg>'
const TRAP = '<svg class="mg-trap" viewBox="0 0 44 34" aria-hidden="true"><path d="M2 32L9 8l7 24zM15 32l7-28 7 28zM28 32l7-24 7 24z" fill="#FF7E67" stroke="#A83A2A" stroke-width="2" stroke-linejoin="round"/></svg>'

const icon = (k: BlockKind) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] ?? ''}</svg>`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const fr = (m: Msg) => translate('fr', m.key, m.params)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const list = (b: Block, br: Branch) => (b[br] ??= [])

/** Le bloc, la liste qui le contient et son rang. */
function find(prog: Program, id: string): { b: Block; from: Program; i: number } | null {
  for (const [i, b] of prog.entries()) {
    if (b.id === id) return { b, from: prog, i }
    for (const br of ['body', 'then', 'other'] as const) {
      const hit = b[br] && find(b[br], id)
      if (hit) return hit
    }
  }
  return null
}

export function mountGame(root: HTMLElement) {
  const game = GAMES[root.dataset.game ?? '']
  if (!game) return
  const python = game.mode === 'python'
  let at = 0
  let prog: Program = []
  let code = ''
  /** Où va le prochain bloc : « id:branche », ou vide pour la fin du programme. */
  let slot = ''
  let world = 0
  /** Numéro de l'exécution : le changer arrête celle en cours. */
  let run = 0
  let running = false
  let fails = 0

  root.innerHTML = `
    <div class="mg-top">
      <div class="mg-steps" role="group" aria-label="Mini-niveaux">${game.levels.map((_, i) => `<button type="button" data-level="${i}" aria-label="Mini-niveau ${i + 1}">${i + 1}</button>`).join('')}</div>
      <p class="mg-goal"></p>
      <button type="button" class="mg-sound" data-act="sound"></button>
    </div>
    <div class="mg-main">
      <div class="mg-stage">
        <span class="mg-world" hidden></span>
        <div class="mg-board" aria-hidden="true"></div>
        <p class="mg-say" role="status"></p>
        <div class="mg-win" hidden></div>
      </div>
      <div class="mg-code">
        <div class="mg-prog"></div>
        <div class="mg-py"${python ? ' hidden' : ''}><span>En Python</span><pre></pre></div>
      </div>
    </div>
    <div class="mg-bar">
      <div class="mg-palette" role="group" aria-label="${python ? 'Insérer une ligne de code' : 'Ajouter un bloc'}"></div>
      <button type="button" class="mg-reset" data-act="reset">Recommencer</button>
      <button type="button" class="mg-run" data-act="run"></button>
    </div>`
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!
  const level = () => game.levels[at]
  const shown = (): [LevelDefinition, World] => {
    const w = level().def.worlds[world]
    return [worldDef(level().def, w), w]
  }

  function say(text: string, tone = '') {
    const el = $('.mg-say')
    el.textContent = text
    el.dataset.tone = tone
  }

  function drawBoard() {
    const [def, w] = shown()
    const rows = def.map.length
    const cols = def.map[0].length
    const board = $('.mg-board')
    board.style.setProperty('--cols', String(cols))
    board.style.setProperty('--rows', String(rows))
    let html = ''
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = cellType(def, w, x, y)
        const inner = t === 'crystal' ? CRYSTAL : t === 'trap' ? TRAP : t === 'exit' ? '<i class="mg-ring"></i>' : t === 'signal' ? `<i class="mg-light" style="--l:${w.signal === 'rouge' ? '#FF5D73' : '#57E389'}"></i>` : ''
        html += `<div class="mg-cell t-${t}${(x + y) % 2 ? ' odd' : ''}" data-xy="${x},${y}">${inner}</div>`
      }
    }
    html += (def.drones ?? []).map((_, i) => `<div class="mg-actor mg-drone" data-drone="${i}">${DRONE}</div>`).join('')
    board.innerHTML = `${html}<div class="mg-actor mg-bot"><i class="mg-dir"></i><i class="mg-bolt"></i><img src="/art/bip-bip.svg" alt="" width="60" height="60"></div>`
    const badge = $('.mg-world')
    badge.hidden = level().def.worlds.length < 2
    badge.textContent = `Cas ${world + 1} sur ${level().def.worlds.length}`
    pose(null, 0)
  }

  function face(mood: string) {
    const img = $<HTMLImageElement>('.mg-bot img')
    const src = `/art/bip-${mood}.svg`
    if (!img.src.endsWith(src)) img.src = src
  }

  /** Place Bip, les drones et les cristaux comme sur cette image de la simulation. */
  function pose(f: Frame | null, ms: number) {
    const [def, w] = shown()
    const bot = $('.mg-bot')
    const [x, y] = f ? [f.x, f.y] : def.start
    bot.style.transition = `transform ${ms}ms ease`
    bot.style.transform = `translate(${x * 100}%, ${y * 100}%)`
    $('.mg-dir').style.transform = `rotate(${f ? f.rot : (def.dir ?? 0) * 90}deg)`
    bot.dataset.fx = ''
    if (f?.fx) {
      void bot.offsetWidth
      bot.dataset.fx = f.fx
    }
    if (f?.fx === 'zap' && f.boom) $('.mg-bolt').style.setProperty('--len', String(Math.max(Math.abs(f.boom[0] - x), Math.abs(f.boom[1] - y))))
    def.drones?.forEach((d, i) => {
      const el = $(`[data-drone="${i}"]`)
      const [dx, dy] = dronePos(d, f?.t ?? 0, w)
      el.style.transition = `transform ${ms}ms ease`
      el.style.transform = `translate(${dx * 100}%, ${dy * 100}%)`
      el.classList.toggle('gone', !!f?.zapped.includes(i))
    })
    root.querySelectorAll<HTMLElement>('.t-crystal').forEach((c) => c.classList.toggle('got', !!f?.got[c.dataset.xy!]))
    root.querySelectorAll('.on').forEach((e) => e.classList.remove('on'))
    if (f?.active) root.querySelectorAll(`[data-line="${f.active}"]`).forEach((e) => e.classList.add('on'))
  }

  const number = (b: Block) => `<span class="mg-num"><button type="button" data-n="-1" data-id="${b.id}" aria-label="Diminuer">−</button><b>${b.n}</b><button type="button" data-n="1" data-id="${b.id}" aria-label="Augmenter">+</button></span>`
  const slotButton = (key: string, text: string) => `<button type="button" class="mg-slot${slot === key ? ' active' : ''}" data-slot="${key}" aria-pressed="${slot === key}">${text}</button>`

  function blockHtml(b: Block): string {
    const inside = (br: Branch) => `<div class="mg-body">${list(b, br).map(blockHtml).join('')}${slotButton(`${b.id}:${br}`, slot === `${b.id}:${br}` ? 'Le prochain bloc ira ici' : '+ ajouter ici')}</div>`
    const name = b.k === 'cond' ? `si ${COND_LABEL[b.c ?? '']}` : LABEL[b.k]
    const line = `<div class="mg-line" data-line="${b.id}">${icon(b.k)}<span>${name}</span>${b.n === undefined ? '' : number(b)}${b.k === 'repeat' ? '<span>fois</span>' : ''}<button type="button" class="mg-del" data-del="${b.id}" aria-label="Supprimer ${name}">×</button></div>`
    return `<div class="mg-block k-${b.k}">${line}${b.k === 'repeat' ? inside('body') : ''}${b.k === 'cond' ? `${inside('then')}<div class="mg-line mg-else"><span>sinon</span></div>${inside('other')}` : ''}</div>`
  }

  const pyHtml = () => toPython(prog).map((l) => `<span class="mg-pl"${l.id ? ` data-line="${l.id}"` : ''}>${'    '.repeat(l.depth)}${esc(l.text).replace(/\b(for|in|if|else|def|while|pass)\b/g, '<em>$1</em>').replace(/\b(\d+)\b/g, '<u>$1</u>')}</span>`).join('')

  function drawProgram() {
    const box = $('.mg-prog')
    if (python) {
      if (running) box.innerHTML = `<pre class="mg-live">${pyHtml()}</pre>`
      else if (!box.querySelector('textarea')) {
        box.innerHTML = '<label><span>Ton code Python</span><textarea spellcheck="false" autocapitalize="off" autocomplete="off" rows="8"></textarea></label>'
        box.querySelector('textarea')!.value = code
      }
      return
    }
    const focus = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? { ...document.activeElement.dataset } : null
    const nested = prog.some((b) => b.body || b.then)
    box.innerHTML = prog.map(blockHtml).join('') + (prog.length && !nested ? '' : slotButton('', prog.length ? (slot ? '+ ajouter à la fin' : 'Le prochain bloc ira ici') : 'Touche un bloc coloré pour commencer'))
    $('.mg-py pre').innerHTML = pyHtml() || '<span class="mg-pl mg-dim"># ton programme apparaît ici</span>'
    // Le contenu vient d'être redessiné : le clavier reste sur le même bouton
    if (focus) [...box.querySelectorAll<HTMLElement>('button')].find((e) => JSON.stringify({ ...e.dataset }) === JSON.stringify(focus))?.focus()
  }

  function drawControls() {
    root.classList.toggle('running', running)
    $('.mg-run').innerHTML = running ? 'Stop' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg>Lancer'
    $('.mg-sound').textContent = soundOn() ? 'Son activé' : 'Son coupé'
    $('.mg-sound').setAttribute('aria-pressed', String(soundOn()))
    root.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((b, i) => b.setAttribute('aria-current', String(i === at)))
    root.querySelectorAll<HTMLButtonElement>('.mg-palette button').forEach((b) => { b.disabled = running })
  }

  /** Sur téléphone, un long programme repousse le plateau hors de l'écran : on y revient pour voir Bip. */
  function showStage() {
    const stage = $('.mg-stage')
    const { top, bottom } = stage.getBoundingClientRect()
    if (top < 0 || bottom > innerHeight - $('.mg-bar').offsetHeight) stage.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
  }

  function stop() {
    run++
    running = false
  }

  function load(i: number) {
    stop()
    at = i
    world = 0
    fails = 0
    slot = ''
    prog = structuredClone(level().starter ?? [])
    code = level().code ?? ''
    $('.mg-prog').innerHTML = ''
    $('.mg-goal').textContent = level().goal
    $('.mg-win').hidden = true
    $('.mg-palette').innerHTML = level().def.palette.map((k) => `<button type="button" class="k-${k}" data-add="${k}">${icon(k)}${python ? `<code>${SNIPPET[k]}</code>` : LABEL[k]}</button>`).join('')
    say(python ? 'Tape ton code, ou touche une ligne toute prête.' : level().starter ? 'Lance-le tel quel pour voir le bug.' : "Ajoute tes blocs, puis appuie sur « Lancer ».")
    drawBoard()
    drawProgram()
    drawControls()
  }

  /** Une modification du programme : on revient au départ. */
  function edited() {
    if (world) {
      world = 0
      drawBoard()
    } else pose(null, 0)
    face('bip')
    drawProgram()
  }

  function add(k: BlockKind) {
    play('add')
    if (python) return insert(SNIPPET[k]!)
    const b = block(k, k === 'move' ? { n: 1 } : k === 'repeat' ? { n: 2, body: [] } : k === 'cond' ? { c: level().def.conds[0], then: [], other: [] } : {})
    const [id, br] = slot.split(':')
    const parent = id ? find(prog, id)?.b : undefined
    ;(parent ? list(parent, br as Branch) : prog).push(b)
    if (b.body) slot = `${b.id}:body`
    if (b.then) slot = `${b.id}:then`
    edited()
  }

  /** Ajoute une ligne de code sous le curseur, avec la bonne indentation. */
  function insert(text: string) {
    const area = $<HTMLTextAreaElement>('textarea')
    const before = area.value.slice(0, area.selectionStart)
    const lastLine = before.trimEnd().split('\n').at(-1) ?? ''
    const indent = ' '.repeat(lastLine.length - lastLine.trimStart().length + (lastLine.endsWith(':') ? 4 : 0))
    const head = before.trimEnd() ? `${before.trimEnd()}\n` : ''
    const tail = area.value.slice(area.selectionEnd).trimStart()
    const start = `${head}${indent}${text}`
    area.value = code = start + (tail ? `\n${tail}` : '')
    // Sans clavier tactile : ne pas l'ouvrir à chaque ligne ajoutée
    if (matchMedia('(hover: hover)').matches) area.focus()
    area.setSelectionRange(start.length, start.length)
    pose(null, 0)
    face('bip')
  }

  async function start() {
    if (python) {
      const parsed = parsePython(code, level().def)
      if (!parsed.ok) {
        play('fail')
        face('surprised')
        return say(`Ligne ${parsed.error.line} : ${fr(parsed.error.msg)}`, 'bad')
      }
      prog = keepIds(parsed.prog, [])
    }
    if (!prog.length) return say("Ton programme est vide : ajoute d'abord un ordre.", 'bad')
    const me = ++run
    running = true
    play('run')
    drawProgram()
    drawControls()
    showStage()
    say('Bip exécute tes ordres…')
    const { def } = level()
    const ms = calm() ? 0 : 340
    for (let i = 0; i < def.worlds.length; i++) {
      world = i
      drawBoard()
      if (def.worlds.length > 1) say(`Cas ${i + 1} : on lance le même programme.`)
      await sleep(300)
      const sim = simulate(def, prog, def.worlds[i])
      let prev: Frame | null = null
      for (const f of sim.frames) {
        if (me !== run) return
        const moved = !prev || f.x !== prev.x || f.y !== prev.y
        pose(f, ms)
        if (f.fx === 'win') face('happy')
        else if (prev && Object.keys(f.got).length > Object.keys(prev.got).length) play('crystal')
        else if (f.fx === 'jump' || f.fx === 'zap' || f.fx === 'bump' || f.fx === 'fall') play(f.fx)
        else if (prev && f.rot !== prev.rot) play('turn')
        else if (moved && prev) play('step')
        await sleep(moved || f.fx || f.rot !== prev?.rot ? 380 : 170)
        prev = f
      }
      if (me !== run) return
      if (!sim.ok) return lose(sim.msg)
    }
    win()
  }

  function lose(m: Msg | null) {
    stop()
    fails++
    play('fail')
    face('angry')
    say(`${m ? fr(m) : ''}${fails > 1 ? ` Indice : ${level().hint}` : ''}`, 'bad')
    drawProgram()
    drawControls()
  }

  function win() {
    stop()
    const stars = starsFor(countBlocks(prog), level().optimal)
    play('win')
    say(level().win, 'good')
    drawProgram()
    drawControls()
    const last = at === game.levels.length - 1
    const box = $('.mg-win')
    box.innerHTML = `
      ${calm() ? '' : Array.from({ length: 24 }, (_, k) => `<i style="--a:${k * 15}deg;--d:${90 + ((k * 37) % 80)}px;--c:${['#B6F36B', '#FFD25E', '#5FD3FF', '#FF7E67', '#FF8FD0'][k % 5]}"></i>`).join('')}
      <strong>${level().win}</strong>
      <span class="mg-stars" role="img" aria-label="${stars} étoile${stars > 1 ? 's' : ''} sur 3">${[1, 2, 3].map((n) => `<b class="${n <= stars ? 'lit' : ''}">★</b>`).join('')}</span>
      <p>${stars < 3 ? `Réussi ! Essaie en ${level().optimal} blocs pour avoir 3 étoiles.` : last ? 'Le jeu complet commence ici, gratuitement et sans compte.' : 'Trois étoiles. Prêt pour plus dur ?'}</p>
      <div>${last ? '<a class="btn" href="/" data-play>Continuer dans le jeu</a>' : '<button type="button" class="btn" data-level="1">Niveau suivant</button>'}<button type="button" class="btn ghost" data-act="close">Revoir mon code</button></div>`
    box.hidden = false
    showStage()
    box.querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true })
  }

  root.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('button')
    if (!el) return
    const { act, level: to, add: k, slot: s, del, n, id } = el.dataset
    if (to) return load(Number(to))
    if (act === 'sound') {
      setSoundOn(!soundOn())
      return drawControls()
    }
    if (act === 'close') {
      $('.mg-win').hidden = true
      return
    }
    if (act === 'reset') return load(at)
    if (act === 'run') {
      $('.mg-win').hidden = true
      if (!running) return void start()
      stop()
      edited()
      say('Arrêté. Modifie ton programme, puis relance.')
      return drawControls()
    }
    if (running) return
    if (k) return add(k as BlockKind)
    if (s !== undefined) {
      slot = s
      return drawProgram()
    }
    if (del) {
      const hit = find(prog, del)
      hit?.from.splice(hit.i, 1)
      if (slot && !find(prog, slot.split(':')[0])) slot = ''
      return edited()
    }
    if (n && id) {
      const b = find(prog, id)?.b
      if (b) b.n = Math.min(9, Math.max(1, (b.n ?? 1) + Number(n)))
      play('tap')
      edited()
    }
  })
  root.addEventListener('input', (e) => {
    if (e.target instanceof HTMLTextAreaElement) code = e.target.value
  })
  load(0)
}
