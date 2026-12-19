import { msg, type Msg, type Params } from '../i18n/i18n'
import type { Block, CellType, CheckRule, Drone, Frame, Fx, LevelDefinition, Program, SimResult, Turret, World } from './types'

/**
 * Simulateur côté client : produit les images (frames) de l'animation.
 * Le serveur rejoue le même programme avec api/src/Game/Simulator.php :
 * toute modification des règles doit être faite des deux côtés (et plus tard dans l'app Flutter).
 *
 * Temps du monde : chaque action de Bip (un pas, un virage, attendre…) dure une unité.
 * Après chaque unité, les drones avancent d'une case et les tourelles passent à la lettre suivante de leur motif.
 */

export const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]]
const MAX_STEPS = 300
/** x et result restent entre -MAX_VALUE et MAX_VALUE. */
const MAX_VALUE = 999
const DEFAULT_PATTERN = '-~*'
/** Portée de l'éclair de zapper() (et du détecteur « drone en vue »). */
export const ZAP_RANGE = 3

export function nodes(list: Program, out: Block[] = []): Block[] {
  for (const b of list) {
    out.push(b)
    if (b.body) nodes(b.body, out)
    if (b.then) nodes(b.then, out)
    if (b.other) nodes(b.other, out)
  }
  return out
}
export const has = (list: Program, k: Block['k']) => nodes(list).some((n) => n.k === k)
export const countBlocks = (list: Program) => nodes(list).length

export function cellType(def: LevelDefinition, w: World, x: number, y: number): CellType {
  const row = def.map[y]
  if (row === undefined || x < 0) return 'void'
  const ch = row.charAt(x)
  if (ch === '' || ch === ' ') return 'void'
  if (ch === '#') return 'wall'
  if (ch === 'T') return 'term'
  if (ch === 'E') return 'exit'
  if (ch === 'D') return 'door'
  if (ch === 'c') return 'crystal'
  if (ch === 'S') return 'signal'
  if (ch === 'G') return 'gear'
  if (ch === 'M') return 'motor'
  if (ch === 'X') return 'turret'
  if (ch === 'F') return 'rocket'
  if (ch === 'P') return 'pad'
  if (ch === 'u') return w.safe === 'haut' ? 'floor' : 'pit'
  if (ch === 'd') return w.safe === 'bas' ? 'floor' : 'pit'
  if (w.traps && y === def.start[1] && w.traps.includes(x)) return 'trap'
  if (w.trapsAt?.some(([tx, ty]) => tx === x && ty === y)) return 'trap'
  return 'floor'
}

/** Cases pleines : Bip s'y cogne, les rayons s'y arrêtent. */
export const isSolid = (t: CellType) => t === 'wall' || t === 'term' || t === 'gear' || t === 'motor' || t === 'turret'

/** État d'une tourelle au temps t : '-' éteinte, '~' en charge, '*' tir. */
export function turretState(tu: Turret, t: number, w: World): string {
  const p = tu.pattern || DEFAULT_PATTERN
  const i = (((t + (tu.phase ?? 0) + (w.phase ?? 0)) % p.length) + p.length) % p.length
  return p[i]
}

/** Cases traversées par le rayon d'une tourelle (jusqu'à une case pleine, une porte fermée ou le bord). */
export function beamCells(def: LevelDefinition, w: World, tu: Turret, doorOpen: boolean): [number, number][] {
  const [dx, dy] = DIRS[tu.dir]
  const out: [number, number][] = []
  let [x, y] = tu.at
  for (;;) {
    x += dx
    y += dy
    if (y < 0 || y >= def.map.length || x < 0 || x >= def.map[y].length) break
    const t = cellType(def, w, x, y)
    if (isSolid(t) || (t === 'door' && !doorOpen)) break
    out.push([x, y])
  }
  return out
}

/** Position d'un drone au temps t (aller-retour entre `from` et `to`). */
export function dronePos(d: Drone, t: number, w: World): [number, number] {
  const [fx, fy] = d.from
  const [tx, ty] = d.to
  const n = Math.max(Math.abs(tx - fx), Math.abs(ty - fy))
  if (n === 0) return [fx, fy]
  const k = (((t + (d.phase ?? 0) + (w.phase ?? 0)) % (2 * n)) + 2 * n) % (2 * n)
  const i = k <= n ? k : 2 * n - k
  return [fx + Math.sign(tx - fx) * i, fy + Math.sign(ty - fy) * i]
}

class SimEnd {
  ok: boolean
  msg: Msg | null
  constructor(ok: boolean, msg: Msg | null) {
    this.ok = ok
    this.msg = msg
  }
}

/** « return » : quitte la fonction en cours, d'où qu'il soit écrit dedans. */
class Returned {
  value: number
  constructor(value: number) {
    this.value = value
  }
}

const condMsg = (b: Block) => msg(`code.cond.${b.c ?? 'notArr'}`, { n: b.n ?? 0 })
const boolMsg = (b: boolean) => msg(b ? 'common.true' : 'common.false')

/** Définition telle que jouée dans un tirage : il peut avoir sa propre carte et sa propre orientation de départ. */
export function worldDef(def: LevelDefinition, w: World): LevelDefinition {
  // L'API renvoie un tirage vide sous la forme [] : [].map est une fonction, pas une carte
  const map = Array.isArray(w.map) ? w.map : undefined
  if (!map && !w.start && w.dir === undefined) return def
  return { ...def, map: map ?? def.map, start: w.start ?? def.start, dir: w.dir ?? def.dir }
}

/** Coût d'exécution : nombre d'actions de Bip, additionné sur tous les tirages. */
export function programCost(def: LevelDefinition, prog: Program): number {
  const worlds = def.worlds.length ? def.worlds : [{}]
  return worlds.reduce((n, w) => n + (simulate(def, prog, w).frames.at(-1)?.t ?? 0), 0)
}

export function simulate(base: LevelDefinition, prog: Program, w: World): SimResult {
  const def = worldDef(base, w)
  const startDir = def.dir ?? 0
  const s = {
    x: def.start[0], y: def.start[1], dir: startDir, rot: startDir * 90, door: false,
    got: {} as Record<string, true>, vars: {} as Record<string, number>, list: null as number[] | null, loops: {} as Record<string, string | number>,
    t: 0, power: false, launched: false, zapped: [] as number[], boom: null as [number, number] | null,
  }
  const frames: Frame[] = []
  const log: Msg[] = []
  const total = def.map.join('').split('c').length - 1
  let steps = 0
  const doorCode = w.code ?? def.doorCode ?? 0
  const message = w.list ?? def.list ?? []
  const turrets = def.turrets ?? []
  const drones = def.drones ?? []

  const snap = (active: string | null, fx: Fx = '', say: Msg | null = null) => {
    frames.push({
      x: s.x, y: s.y, dir: s.dir, rot: s.rot, door: s.door, got: { ...s.got }, vars: { ...s.vars }, list: s.list && [...s.list], loops: { ...s.loops },
      logLen: log.length, active, fx, say, t: s.t, power: s.power, launched: s.launched, zapped: [...s.zapped], boom: s.boom,
    })
    s.boom = null
  }
  const stop = (ok: boolean, m: Msg | null): never => {
    throw new SimEnd(ok, m)
  }
  const fail = (key: string, params?: Params) => stop(false, msg(`sim.fail.${key}`, params))
  const say = (key: string, params?: Params) => msg(`sim.say.${key}`, params)
  const at = (x: number, y: number) => cellType(def, w, x, y)
  const nGot = () => Object.keys(s.got).length
  const ahead = (): [number, number] => [s.x + DIRS[s.dir][0], s.y + DIRS[s.dir][1]]
  const front = () => at(...ahead())
  const same = (a: [number, number], x: number, y: number) => a[0] === x && a[1] === y
  const inBeam = (x: number, y: number, active: (state: string) => boolean) =>
    turrets.some((tu) => active(turretState(tu, s.t, w)) && beamCells(def, w, tu, s.door).some((c) => same(c, x, y)))
  const droneAt = (x: number, y: number, t = s.t) => drones.findIndex((d, i) => !s.zapped.includes(i) && same(dronePos(d, t, w), x, y))
  /** Premier drone en ligne droite devant Bip, à ZAP_RANGE cases au plus (les murs et portes fermées arrêtent la vue). */
  function droneInSight(): { i: number; at: [number, number] } | null {
    for (let k = 1; k <= ZAP_RANGE; k++) {
      const x = s.x + DIRS[s.dir][0] * k
      const y = s.y + DIRS[s.dir][1] * k
      const c = at(x, y)
      if (isSolid(c) || (c === 'door' && !s.door)) return null
      const i = droneAt(x, y)
      if (i >= 0) return { i, at: [x, y] }
    }
    return null
  }

  /** Bip est-il touché à sa position actuelle ? (px, py : case qu'il vient de quitter, pour un drone qui le croise) */
  function danger(id: string, px?: number, py?: number) {
    if (inBeam(s.x, s.y, (st) => st === '*')) { snap(id, 'hit', say('laser')); fail('laser') }
    const crossed = px !== undefined && py !== undefined
      && drones.some((d, i) => !s.zapped.includes(i) && same(dronePos(d, s.t, w), px, py) && same(dronePos(d, s.t - 1, w), s.x, s.y))
    if (droneAt(s.x, s.y) >= 0 || crossed) { snap(id, 'hit', say('caught')); fail('drone') }
  }
  /** Une unité de temps passe : le monde bouge, puis on vérifie que Bip est encore entier. */
  function pass(id: string, px?: number, py?: number) {
    s.t++
    danger(id, px, py)
  }

  function enter(id: string, x: number, y: number, fx: Fx) {
    const t = at(x, y)
    if (isSolid(t)) { snap(id, 'bump', say('wall')); fail('wall') }
    if (t === 'door' && !s.door) { snap(id, 'bump', say('closed')); fail('doorClosed') }
    const px = s.x
    const py = s.y
    s.x = x
    s.y = y
    if (t === 'void') { snap(id, 'fall', say('fall')); fail('void') }
    if (t === 'pit') { snap(id, 'fall', say('fall')); fail('pit') }
    if (t === 'trap') { snap(id, 'fall', say('trap')); fail('trap') }
    danger(id)
    pass(id, px, py)
    const key = `${x},${y}`
    if (t === 'crystal' && !s.got[key]) {
      s.got[key] = true
      log.push(msg('sim.log.crystal', { got: nGot(), total }))
      snap(id, fx, say('crystal', { got: nGot(), total }))
    } else {
      snap(id, fx, t === 'rocket' && !s.power && !s.launched ? say('rocketOff') : null)
    }
    if (t === 'rocket' && s.power && !s.launched) launch(id)
    if (t === 'exit' && nGot() === total) {
      snap(id, 'win', say('exit'))
      stop(true, null)
    }
  }

  /** La fusée emmène Bip sur l'aire d'atterrissage (case P). */
  function launch(id: string) {
    s.launched = true
    log.push(msg('sim.log.launch'))
    snap(id, 'launch', say('launch'))
    const y = def.map.findIndex((row) => row.includes('P'))
    if (y >= 0) {
      s.x = def.map[y].indexOf('P')
      s.y = y
    }
    snap(id, 'land', say('land'))
    danger(id)
  }

  function cond(b: Block): boolean {
    switch (b.c) {
      case 'sigG': return w.signal === 'vert'
      case 'sigR': return w.signal === 'rouge'
      case 'trapA': return front() === 'trap'
      case 'clearA': return front() !== 'trap'
      case 'notArr': return at(s.x, s.y) !== 'exit'
      case 'wallA': { const f = front(); return isSolid(f) || (f === 'door' && !s.door) }
      case 'laserA': return inBeam(...ahead(), (st) => st !== '-')
      case 'droneA': return droneInSight() !== null
      case 'fitX': return front() === 'door' && s.vars.x === doorCode
      case 'gtN': return needX(b.id) > (b.n ?? 0)
      case 'ltN': return needX(b.id) < (b.n ?? 0)
      case 'eqN': return needX(b.id) === (b.n ?? 0)
      case 'gtR': return needX(b.id) > needResult(b.id)
      case 'ltR': return needX(b.id) < needResult(b.id)
      default: return false
    }
  }

  function tick() {
    steps++
    if (steps > MAX_STEPS) fail('infinite')
  }
  const run = (list: Program) => list.forEach(exec)

  let helper: { body: Program; param: boolean } | null = null
  /** Nombre d'appels de fonction en cours : « return » n'a de sens que dans une fonction. */
  let calls = 0

  /**
   * Appelle aide(), avec ou sans valeur pour x. Comme en Python, le x de aide(x) n'existe que pendant l'appel :
   * celui du programme est rendu intact. Donne la valeur renvoyée, ou null.
   */
  function invoke(b: Block, arg: number | null): number | null {
    if (!helper) { snap(b.id, 'bump', say('whichFunc')); return fail('noFunc') }
    if (helper.param !== (arg !== null)) { snap(b.id, 'bump', say('whichFunc')); fail(arg === null ? 'needArg' : 'extraArg') }
    const x: number | undefined = s.vars.x
    const loops = { ...s.loops }
    if (arg !== null) s.vars.x = arg
    snap(b.id, '', arg === null ? say('call') : say('callx', { v: arg }))
    let value: number | null = null
    calls++
    try {
      run(helper.body)
    } catch (e) {
      if (!(e instanceof Returned)) throw e
      value = e.value
      s.loops = loops
    }
    calls--
    if (arg !== null) {
      if (x === undefined) delete s.vars.x
      else s.vars.x = x
    }
    return value
  }

  /** Le bloc a besoin de la liste : elle doit avoir été créée avant, comme en Python. */
  function numbers(id: string): number[] {
    if (!s.list) { snap(id, 'bump', say('whichList')); fail('noList') }
    return s.list!
  }
  function needX(id: string): number {
    if (!('x' in s.vars)) { snap(id, 'bump', say('whichX')); fail('noX') }
    return s.vars.x
  }
  function needResult(id: string): number {
    if (!('result' in s.vars)) { snap(id, 'bump', say('whichResult')); fail('noResult') }
    return s.vars.result
  }
  function store(id: string, name: 'x' | 'result', v: number, what: string) {
    if (Math.abs(v) > MAX_VALUE) { snap(id, 'bump', say('tooBig')); fail('tooBig', { max: MAX_VALUE }) }
    s.vars[name] = v; pass(id); snap(id, '', say(what, { v }))
  }
  /** Cases libres devant Bip, jusqu'au premier obstacle : mur, porte fermée, piège ou vide. */
  function distance(): number {
    for (let k = 1; ; k++) {
      const c = at(s.x + DIRS[s.dir][0] * k, s.y + DIRS[s.dir][1] * k)
      if (isSolid(c) || (c === 'door' && !s.door) || c === 'void' || c === 'pit' || c === 'trap') return k - 1
    }
  }
  function forward(id: string, n: number) {
    log.push(msg('code.move', { n }))
    for (let i = 0; i < n; i++) enter(id, s.x + DIRS[s.dir][0], s.y + DIRS[s.dir][1], '')
  }
  function openDoor(id: string, name: 'code' | 'x') {
    if (front() !== 'door') { snap(id, 'bump', say('whichDoor')); fail('noDoor') }
    if (name === 'x') needX(id)
    else if (!('code' in s.vars)) { log.push(msg('sim.log.noVar')); snap(id, 'bump', say('whatCode')); fail('noVar') }
    if (s.vars[name] !== doorCode) {
      log.push(msg('sim.log.codeRejected'))
      snap(id, 'bump', say('codeRejected'))
      fail(name === 'x' ? 'wrongKey' : 'wrongCode', { value: s.vars[name], expected: doorCode })
    }
    s.door = true; log.push(msg('sim.log.doorOpened')); pass(id); snap(id, '', say('doorOpens'))
  }

  function exec(b: Block) {
    tick()
    const d = DIRS[s.dir]
    switch (b.k) {
      case 'move':
        forward(b.id, b.n ?? 1)
        break
      case 'left':
        s.dir = (s.dir + 3) % 4; s.rot -= 90; log.push(msg('code.left')); pass(b.id); snap(b.id, '', say('turnLeft'))
        break
      case 'right':
        s.dir = (s.dir + 1) % 4; s.rot += 90; log.push(msg('code.right')); pass(b.id); snap(b.id, '', say('turnRight'))
        break
      case 'jump': {
        log.push(msg('code.jump'))
        const mid = at(s.x + d[0], s.y + d[1])
        if (isSolid(mid) || (mid === 'door' && !s.door)) { snap(b.id, 'bump', say('tooHigh')); fail('jumpWall') }
        enter(b.id, s.x + 2 * d[0], s.y + 2 * d[1], 'jump')
        break
      }
      case 'read':
        s.vars.code = doorCode; log.push(msg('code.read')); pass(b.id); snap(b.id, '', say('read', { v: doorCode }))
        break
      case 'setvar': {
        const v = b.v ?? 0
        s.vars.code = v; log.push(msg('code.setvar', { v })); pass(b.id); snap(b.id, '', say('store', { v }))
        break
      }
      case 'open':
        log.push(msg('code.open'))
        openDoor(b.id, 'code')
        break
      case 'openx':
        log.push(msg('code.openx'))
        openDoor(b.id, 'x')
        break
      case 'list':
        s.list = [...(b.l ?? [])]; log.push(msg('code.list', { l: s.list.join(', ') })); pass(b.id); snap(b.id, '', say('storeList', { l: s.list.join(', ') }))
        break
      case 'readlist':
        s.list = [...message]; log.push(msg('code.readlist')); pass(b.id); snap(b.id, '', say('readList', { l: s.list.join(', ') }))
        break
      case 'append': {
        const v = b.n ?? 1
        const list = numbers(b.id)
        list.push(v); log.push(msg('code.append', { n: v })); pass(b.id); snap(b.id, '', say('append', { v }))
        break
      }
      case 'reverse': {
        const list = numbers(b.id)
        list.reverse(); log.push(msg('code.reverse')); pass(b.id); snap(b.id, '', say('reverse', { l: list.join(', ') }))
        break
      }
      case 'item': {
        const i = b.v ?? 0
        const list = numbers(b.id)
        log.push(msg('code.item', { v: i }))
        if (i >= list.length) { snap(b.id, 'bump', say('noItem', { i })); fail('badIndex', { i, count: list.length, last: list.length - 1 }) }
        s.vars.x = list[i]; pass(b.id); snap(b.id, '', say('item', { i, v: s.vars.x }))
        break
      }
      case 'movex':
        forward(b.id, needX(b.id))
        break
      case 'mover':
        forward(b.id, needResult(b.id))
        break
      case 'scan':
        log.push(msg('code.scan')); store(b.id, 'x', distance(), 'scan')
        break
      case 'calc': {
        const n = b.n ?? 1
        log.push(msg('code.calc', { op: b.op ?? '+', n }))
        const x = needX(b.id)
        store(b.id, 'x', b.op === '-' ? x - n : b.op === '*' ? x * n : b.op === '//' ? Math.floor(x / n) : x + n, 'calc')
        break
      }
      case 'setr':
        log.push(msg('code.setr', { v: b.v ?? 0 })); store(b.id, 'result', b.v ?? 0, 'result')
        break
      case 'keep':
        log.push(msg('code.keep')); store(b.id, 'result', needX(b.id), 'result')
        break
      case 'addr':
        log.push(msg('code.addr')); store(b.id, 'result', needResult(b.id) + needX(b.id), 'result')
        break
      case 'inc':
        log.push(msg('code.inc')); store(b.id, 'result', needResult(b.id) + 1, 'result')
        break
      case 'foreach': {
        // La boucle suit la liste de départ, même si « numbers » désigne ensuite une autre liste ; elle voit les ajouts
        const list = numbers(b.id)
        log.push(msg('code.foreach'))
        for (let i = 0; i < list.length; i++) {
          s.vars.x = list[i]
          s.loops.tour = `${i + 1} / ${list.length}`
          snap(b.id, '', say('eachTurn', { v: list[i], r: i + 1, n: list.length }))
          tick()
          run(b.body ?? [])
        }
        delete s.loops.tour
        break
      }
      case 'activate':
        log.push(msg('code.activate'))
        if (front() !== 'gear') { snap(b.id, 'bump', say('noGear')); fail('noGear') }
        s.power = true; log.push(msg('sim.log.engine')); pass(b.id); snap(b.id, 'activate', say('engineOn'))
        break
      case 'wait': {
        const n = b.n ?? 1
        log.push(msg('code.wait', { n }))
        for (let i = 0; i < n; i++) {
          pass(b.id)
          snap(b.id, '', say('wait'))
        }
        break
      }
      case 'zap': {
        log.push(msg('code.zap'))
        const target = droneInSight()
        if (!target) { snap(b.id, 'bump', say('zapMiss')); return fail('noDrone') }
        s.zapped.push(target.i)
        s.boom = target.at
        log.push(msg('sim.log.zapped'))
        pass(b.id)
        snap(b.id, 'zap', say('zapped'))
        break
      }
      case 'repeat': {
        const n = b.n ?? 1
        log.push(msg('code.repeat', { n }))
        for (let r = 1; r <= n; r++) {
          s.loops.tour = `${r} / ${n}`
          snap(b.id, '', say('loopTurn', { r, n }))
          tick()
          run(b.body ?? [])
        }
        delete s.loops.tour
        break
      }
      // Comme en Python : définir ne fait rien bouger, et il faut définir avant d'appeler
      case 'func':
      case 'funcx':
        helper = { body: b.body ?? [], param: b.k === 'funcx' }
        snap(b.id, '', say('define'))
        break
      case 'call':
        log.push(msg('code.call'))
        invoke(b, null)
        break
      case 'callx':
        log.push(msg('code.callx', { n: b.n ?? 1 }))
        invoke(b, b.n ?? 1)
        break
      case 'getr': {
        log.push(msg('code.getr'))
        const v = invoke(b, needX(b.id))
        if (v === null) { snap(b.id, 'bump', say('noReturn')); return fail('noReturn') }
        store(b.id, 'result', v, 'result')
        break
      }
      case 'ret': {
        log.push(msg('code.ret'))
        if (!calls) { snap(b.id, 'bump', say('strayReturn')); fail('strayReturn') }
        const v = needX(b.id)
        snap(b.id, '', say('return', { v }))
        throw new Returned(v)
      }
      case 'cond': {
        const ok = cond(b)
        log.push(msg('sim.log.cond', { code: msg('code.if', { cond: condMsg(b) }), result: boolMsg(ok) }))
        snap(b.id, '', say('condResult', { cond: condMsg(b), result: boolMsg(ok) }))
        run((ok ? b.then : b.other) ?? [])
        break
      }
      case 'loopwhile': {
        let n = 0
        for (;;) {
          tick()
          const go = cond(b)
          log.push(msg('sim.log.cond', { code: msg('code.while', { cond: condMsg(b) }), result: boolMsg(go) }))
          if (!go) { snap(b.id, '', say('loopExit')); break }
          n++
          s.loops.passage = n
          snap(b.id, '', say('loopPass', { n }))
          run(b.body ?? [])
        }
        delete s.loops.passage
        break
      }
    }
  }

  snap(null, '', say('start'))
  let ok = false
  let result: Msg | null = null
  try {
    run(prog)
    result = at(s.x, s.y) === 'exit'
      ? msg('sim.fail.missingCrystals', { count: total - nGot() })
      : msg('sim.fail.notOnExit')
    snap(null, '', say('end'))
  } catch (e) {
    if (!(e instanceof SimEnd)) throw e
    ok = e.ok
    result = e.msg
  }
  return { frames, log, ok, msg: result }
}

/** Objectifs du carnet de mission, décrits en JSON par l'API. */
export function checkRule(rule: CheckRule, prog: Program, won: boolean): boolean {
  switch (rule.type) {
    case 'has':
      return has(prog, rule.block)
    case 'varEquals':
      return nodes(prog).some((b) => b.k === 'setvar' && b.v === rule.value)
    case 'condBranches':
      return nodes(prog).some((b) => b.k === 'cond' && rule.options.some((o) => b.c === o.c && has(b.then ?? [], o.then) && has(b.other ?? [], o.other)))
    case 'loopBody':
      return nodes(prog).some((b) => b.k === rule.loop && (b.body ?? []).length >= (rule.minLength ?? 1) && rule.contains.every((k) => has(b.body ?? [], k)))
    case 'won':
      return won
    case 'maxBlocks': {
      const n = countBlocks(prog)
      return n > 0 && n <= rule.max
    }
  }
}

export function starsFor(blockCount: number, optimal: number): number {
  return blockCount <= optimal ? 3 : blockCount <= optimal + 2 ? 2 : 1
}
