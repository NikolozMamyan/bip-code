import { msg, type Msg } from '../i18n/i18n'
import { loopConds } from './program'
import { COND } from './python'
import type { Block, BlockKind, CalcOp, CondKey, Program } from './types'

/**
 * Lit un petit sous-ensemble de Python et le traduit en blocs. Rien n'est exécuté : chaque ligne doit correspondre
 * à une instruction connue, sinon elle est refusée avec une explication. Le serveur revérifie ensuite les blocs obtenus.
 */

export interface PyError { line: number; msg: Msg }
/** Noms choisis par le joueur pour les boîtes et la fonction du jeu (« total » pour « result »…). */
export type PyNames = Partial<Record<Role, string>>
type Role = 'helper' | 'numbers' | 'code' | 'x' | 'result'
export type PyResult = { ok: true; prog: Program; names: PyNames } | { ok: false; error: PyError }

/** `free` : le joueur choisit ses noms de variables et de fonction (parcours « Vrai Python »). */
interface Rules { palette: BlockKind[]; conds: CondKey[]; free?: boolean }

/** Appels sans argument (open_door accepte aussi « code »). */
const CALLS: Record<string, BlockKind> = {
  turn_left: 'left', turn_right: 'right', jump: 'jump', open_door: 'open', activate: 'activate', zap: 'zap', shield: 'shield', helper: 'call', forward: 'move', wait: 'wait',
}
const WORDS = [...Object.keys(CALLS), 'nova', 'zoe', 'read_terminal', 'code', 'numbers', 'read_list', 'fits_door', 'distance', 'result', 'def', 'for', 'while', 'if', 'else', 'elif', 'pass', 'return']
const X_BLOCKS: BlockKind[] = ['scan', 'calc']
const R_BLOCKS: BlockKind[] = ['setr', 'keep', 'addr', 'inc', 'getr']
const MAX_LINES = 200
const MAX_LIST = 8

class Stop extends Error {
  readonly error: PyError
  constructor(line: number, key: string, params?: Msg['params']) {
    super(key)
    this.error = { line, msg: msg(`py.${key}`, params) }
  }
}

interface Line { n: number; indent: number; text: string }

/** Retire un commentaire, sauf si le # est dans un texte entre guillemets. */
function stripComment(s: string): string {
  let quote = ''
  for (let i = 0; i < s.length; i++) {
    if (quote) { if (s[i] === quote) quote = '' }
    else if (s[i] === '"' || s[i] === "'") quote = s[i]
    else if (s[i] === '#') return s.slice(0, i)
  }
  return s
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/** Le mot connu le plus proche, s'il ressemble vraiment. */
function closest(word: string): string | null {
  const best = WORDS.map((w) => ({ w, d: distance(word.toLowerCase(), w) })).sort((a, b) => a.d - b.d)[0]
  return best.d > 0 && best.d <= Math.max(1, Math.floor(word.length / 3)) ? best.w : best.d === 0 && best.w !== word ? best.w : null
}

const squash = (s: string) => s.replace(/\s+/g, '').replaceAll("'", '"')
const CONDS = Object.entries(COND).map(([key, text]) => ({ key: key as CondKey, text, flat: squash(text) }))

const RESERVED = new Set([...WORDS, 'range', 'in', 'not', 'and', 'or', 'arrived', 'ahead', 'signal', 'beam_ahead', 'drone_in_sight', 'comet_coming', 'True', 'False', 'None', 'print', 'numbers', 'result', 'helper', 'x'])
const NAME = '([A-Za-z_]\\w*)'
/** Ce qui donne son rôle à un nom : la première ligne qui le crée. */
const BIRTHS: [RegExp, Role][] = [
  [new RegExp(`^def\\s+${NAME}\\s*\\(`), 'helper'],
  [new RegExp(`^def\\s+\\w+\\s*\\(\\s*${NAME}\\s*\\)`), 'x'],
  [new RegExp(`^for\\s+\\w+\\s+in\\s+${NAME}\\s*:`), 'numbers'],
  [new RegExp(`^for\\s+${NAME}\\s+in\\s+(?!range\\b)\\w+\\s*:`), 'x'],
  [new RegExp(`^${NAME}\\s*=\\s*(?:\\[|read_list\\b)`), 'numbers'],
  [new RegExp(`^${NAME}\\s*=\\s*read_terminal\\b`), 'code'],
  [new RegExp(`^${NAME}\\s*=\\s*(?:distance\\s*\\(|\\w+\\s*\\[)`), 'x'],
]

/** Remplace les noms du joueur par ceux du jeu, hors des textes entre guillemets. */
export const swapNames = (text: string, map: Record<string, string>) =>
  text.replace(/"[^"]*"|'[^']*'|[A-Za-z_]\w*/g, (w) => (Object.hasOwn(map, w) ? map[w] : w))

/** Trouve le rôle de chaque nom inventé. Une mission n'a qu'une boîte de chaque sorte. */
function findNames(lines: { n: number; text: string }[], palette: BlockKind[]): PyNames {
  const names: PyNames = {}
  const claim = (n: number, name: string, role: Role) => {
    if (Object.values(names).includes(name)) return
    if (name !== role && RESERVED.has(name)) throw new Stop(n, 'reserved', { name })
    if (names[role]) throw new Stop(n, 'oneName', { name, used: names[role] })
    names[role] = name
  }
  for (const { n, text } of lines) for (const [re, role] of BIRTHS) { const m = re.exec(text); if (m) claim(n, m[1], role) }
  // « total = 0 » : un compteur si la mission en a un, sinon un code
  const number: Role | null = palette.includes('setr') ? 'result' : palette.includes('setvar') ? 'code' : null
  if (number) for (const { n, text } of lines) { const m = /^([A-Za-z_]\w*)\s*=\s*\w+$/.exec(text); if (m && !/=\s*(?:read_|distance)/.test(text)) claim(n, m[1], number) }
  return names
}

export function parsePython(source: string, rules: Rules): PyResult {
  const lines: Line[] = []
  source.split(/\r?\n/).forEach((raw, i) => {
    const text = stripComment(raw).replaceAll('\t', '    ').trimEnd()
    if (text.trim()) lines.push({ n: i + 1, indent: text.length - text.trimStart().length, text: text.trim() })
  })
  let at = 0
  let names: PyNames = {}

  const make = (line: Line, k: BlockKind, extra: Partial<Block> = {}): Block => {
    if (!rules.palette.includes(k)) throw new Stop(line.n, 'unavailable', { code: line.text.slice(0, 40) })
    return { id: '', k, ...extra }
  }
  const int = (line: Line, raw: string, min: number, max: number): number => {
    const v = raw.trim()
    if (!/^\d+$/.test(v)) throw new Stop(line.n, 'number', { value: v || '…' })
    const n = Number(v)
    if (n < min || n > max) throw new Stop(line.n, 'range', { min, max })
    return n
  }
  const condition = (line: Line, raw: string, loop: boolean): Pick<Block, 'c' | 'n'> => {
    const allowed = loop ? loopConds(rules.conds) : rules.conds
    // Comparer x à un nombre : le nombre fait partie du bloc
    const cmp = /^x(>|<|==)([^=].*)$/.exec(squash(raw).replace(/^\((.*)\)$/, '$1'))
    const key = cmp && ({ '>': 'gtN', '<': 'ltN', '==': 'eqN' } as const)[cmp[1] as '>' | '<' | '==']
    if (key && cmp[2] !== 'result' && allowed.includes(key)) return { c: key, n: int(line, cmp[2], 0, 9) }
    const c = CONDS.find((x) => x.flat === squash(raw).replace(/^\((.*)\)$/, '$1') || x.flat === squash(raw))
    if (!c || !allowed.includes(c.key)) {
      throw new Stop(line.n, 'condition', { options: CONDS.filter((x) => allowed.includes(x.key)).map((x) => swapNames(x.text, names)).join('  |  ') })
    }
    return { c: c.key }
  }
  /** Lignes indentées sous `head`. */
  const body = (head: Line): Program => {
    const first = lines[at]
    if (!first || first.indent <= head.indent) throw new Stop(head.n, 'emptyBody')
    return block(first.indent)
  }
  const elseBranch = (head: Line): Program => {
    const next = lines[at]
    if (!next || next.indent !== head.indent) return []
    if (/^else\s*:$/.test(next.text)) {
      at++
      return body(next)
    }
    const elif = /^elif\b\s*(.*?)\s*:$/.exec(next.text)
    if (!elif) {
      if (/^(else|elif)\b/.test(next.text)) throw new Stop(next.n, 'colon')
      return []
    }
    at++
    const node = make(next, 'cond', condition(next, elif[1], false))
    node.then = body(next)
    node.other = elseBranch(next)
    return [node]
  }

  const statement = (line: Line): Block | null => {
    const s = line.text
    if (s === 'pass') return null
    const head = /^(def|for|while|if)\b/.exec(s)?.[1]
    if (head && !s.endsWith(':')) throw new Stop(line.n, 'colon')
    if (/^(else|elif)\b/.test(s)) throw new Stop(line.n, 'lonelyElse')
    if (head === 'def') {
      const param = /^def\s+helper\s*\(\s*(x?)\s*\)\s*:$/.exec(s)?.[1]
      const k = param ? 'funcx' : 'func'
      if (param === undefined || !rules.palette.includes(k)) throw new Stop(line.n, 'defShape', { code: rules.palette.includes('funcx') ? 'def helper(x):' : 'def helper():' })
      const node = make(line, k)
      node.body = body(line)
      return node
    }
    if (head === 'for' && rules.palette.includes('foreach') && /\bin\s+numbers\b/.test(s)) {
      if (!/^for\s+x\s+in\s+numbers\s*:$/.test(s)) throw new Stop(line.n, 'forEachShape')
      const node = make(line, 'foreach')
      node.body = body(line)
      return node
    }
    if (head === 'for') {
      const m = /^for\s+[A-Za-z_]\w*\s+in\s+range\s*\((.*)\)\s*:$/.exec(s)
      if (!m) throw new Stop(line.n, 'forShape')
      const node = make(line, 'repeat', { n: int(line, m[1], 1, 9) })
      node.body = body(line)
      return node
    }
    if (head === 'while') {
      const node = make(line, 'loopwhile', condition(line, s.slice(5, -1).trim(), true))
      node.body = body(line)
      return node
    }
    if (head === 'if') {
      const node = make(line, 'cond', condition(line, s.slice(2, -1).trim(), false))
      node.then = body(line)
      node.other = elseBranch(line)
      return node
    }
    if (/^return\b/.test(s)) {
      if (!/^return\s+x$/.test(s)) throw new Stop(line.n, 'returnShape')
      return make(line, 'ret')
    }
    const set = /^([A-Za-z_]\w*)\s*=(?!=)\s*(.*)$/.exec(s)
    if (set?.[1] === 'numbers') {
      if (/^read_list\s*\(\s*\)$/.test(set[2])) return make(line, 'readlist')
      const items = /^\[(.*)\]$/.exec(set[2])?.[1].trim()
      if (items === undefined) throw new Stop(line.n, 'listShape')
      const l = items ? items.split(',').map((v) => int(line, v, 1, 9)) : []
      if (l.length > MAX_LIST) throw new Stop(line.n, 'listLong', { max: MAX_LIST })
      return make(line, 'list', { l })
    }
    // x et result : seulement les calculs qui ont un bloc ; « x += 2 » vaut « x = x + 2 »
    const short = /^(x|result)\s*(\+|-|\*|\/\/)=\s*(.*)$/.exec(s)
    const name = short?.[1] ?? set?.[1]
    const value = (short ? `${short[1]}${short[2]}${short[3]}` : set?.[2] ?? '').replace(/\s+/g, '')
    if (name === 'x' && X_BLOCKS.some((k) => rules.palette.includes(k))) {
      if (value === 'distance()') return make(line, 'scan')
      const calc = /^x(\+|-|\*|\/\/)(.*)$/.exec(value)
      if (calc) return make(line, 'calc', { op: calc[1] as CalcOp, n: int(line, calc[2], 1, 9) })
      if (!rules.palette.includes('item')) throw new Stop(line.n, 'calcShape')
    }
    if (name === 'result' && R_BLOCKS.some((k) => rules.palette.includes(k))) {
      if (value === 'x') return make(line, 'keep')
      if (value === 'helper(x)') return make(line, 'getr')
      if (value === 'result+x' || value === 'x+result') return make(line, 'addr')
      if (value === 'result+1') return make(line, 'inc')
      if (!/^\d+$/.test(value)) throw new Stop(line.n, 'resultShape')
      return make(line, 'setr', { v: int(line, value, 0, 9) })
    }
    if (set?.[1] === 'x' && rules.palette.includes('item')) {
      const i = /^numbers\s*\[(.*)\]$/.exec(set[2])
      if (!i) throw new Stop(line.n, 'itemShape')
      return make(line, 'item', { v: int(line, i[1], 0, MAX_LIST) })
    }
    // Activer un agent de l'escorte : nova.activate(), zoe.activate()
    const agent = /^(nova|zoe)\s*\.\s*(\w*)\s*\((.*)\)$/.exec(s)
    if (agent) {
      const [, name, method, arg] = agent
      if (method !== 'activate') throw new Stop(line.n, 'agentOrder', { name })
      if (arg.trim()) throw new Stop(line.n, 'noArg', { name: `${name}.activate` })
      return make(line, name === 'nova' ? 'nova' : 'zoe')
    }
    const method = /^numbers\s*\.\s*(append|reverse)\s*\((.*)\)$/.exec(s)
    if (method) {
      if (method[1] === 'append') return make(line, 'append', { n: int(line, method[2], 1, 9) })
      if (method[2].trim()) throw new Stop(line.n, 'noArg', { name: 'numbers.reverse' })
      return make(line, 'reverse')
    }
    if (set) {
      if (set[1] !== 'code') throw new Stop(line.n, rules.free ? 'unknown' : 'variable', { name: set[1], code: s.slice(0, 40) })
      if (/^read_terminal\s*\(\s*\)$/.test(set[2])) return make(line, 'read')
      return make(line, 'setvar', { v: int(line, set[2], 0, 999) })
    }
    const call = /^([A-Za-z_]\w*)\s*\((.*)\)$/.exec(s)
    if (call) {
      const [, name, arg] = call
      if (name === 'read_terminal') throw new Stop(line.n, 'readAlone')
      const k = Object.hasOwn(CALLS, name) ? CALLS[name] : undefined
      if (arg.trim() === 'x' && k === 'move' && rules.palette.includes('movex')) return make(line, 'movex')
      if (arg.trim() === 'x' && k === 'open' && rules.palette.includes('openx')) return make(line, 'openx')
      if (arg.trim() === 'result' && k === 'move' && rules.palette.includes('mover')) return make(line, 'mover')
      if (k === 'call' && (arg.trim() || !rules.palette.includes('call')) && rules.palette.includes('callx')) {
        if (!arg.trim()) throw new Stop(line.n, 'argMissing')
        return make(line, 'callx', { n: int(line, arg, 1, 9) })
      }
      if (k === 'move' || k === 'wait') return make(line, k, { n: arg.trim() ? int(line, arg, 1, 9) : 1 })
      if (k) {
        // Nom de boîte mal écrit, dans une mission où le joueur choisit ses noms
        if (rules.free && k === 'open' && /^[A-Za-z_]\w*$/.test(arg.trim()) && arg.trim() !== 'code') throw new Stop(line.n, 'noName', { name: arg.trim() })
        if (arg.trim() && !(k === 'open' && arg.trim() === 'code')) throw new Stop(line.n, 'noArg', { name })
        return make(line, k)
      }
    }
    const word = /^[A-Za-z_]\w*/.exec(s)?.[0] ?? ''
    if (word && Object.hasOwn(CALLS, word)) throw new Stop(line.n, 'parens', { name: word })
    const near = word && closest(word)
    throw near ? new Stop(line.n, 'didYouMean', { word, near }) : new Stop(line.n, 'unknown', { code: s.slice(0, 40) })
  }

  function block(indent: number): Program {
    const out: Program = []
    while (at < lines.length && lines[at].indent >= indent) {
      const line = lines[at]
      if (line.indent > indent) throw new Stop(line.n, 'indent')
      at++
      const node = statement(line)
      if (node) out.push(node)
    }
    // Un retour à gauche doit retomber sur un niveau déjà ouvert
    if (at < lines.length && lines[at].indent > 0 && !openIndents.includes(lines[at].indent)) throw new Stop(lines[at].n, 'indent')
    return out
  }
  // Niveaux d'indentation ouverts, pour refuser un retrait qui ne correspond à rien
  const openIndents: number[] = lines.filter((l) => l.text.endsWith(':')).map((l) => l.indent)

  try {
    if (lines.length > MAX_LINES) throw new Stop(MAX_LINES, 'tooLong')
    if (lines[0]?.indent) throw new Stop(lines[0].n, 'indent')
    if (rules.free) {
      names = findNames(lines, rules.palette)
      const map = Object.fromEntries(Object.entries(names).map(([role, name]) => [name, role]))
      for (const l of lines) l.text = swapNames(l.text, map)
    }
    return { ok: true, prog: block(0), names }
  } catch (e) {
    if (e instanceof Stop) return { ok: false, error: e.error }
    throw e
  }
}

const shape = (list: Program | undefined): unknown => list?.map((b) => [b.k, b.n, b.v, b.l, b.c, b.op, shape(b.body), shape(b.then), shape(b.other)])
/** Empreinte d'un programme sans ses identifiants : deux programmes identiques ont la même. */
export const signature = (prog: Program) => JSON.stringify(shape(prog))

/** Reprend les identifiants de l'ancien programme, bloc par bloc, pour garder points d'arrêt et repères pendant la frappe. */
export function keepIds(next: Program, old: Program): Program {
  return next.map((b, i) => {
    const o = old[i]?.k === b.k ? old[i] : undefined
    const c: Block = { ...b, id: o?.id ?? `p${crypto.randomUUID().slice(0, 12)}` }
    if (b.body) c.body = keepIds(b.body, o?.body ?? [])
    if (b.then) c.then = keepIds(b.then, o?.then ?? [])
    if (b.other) c.other = keepIds(b.other, o?.other ?? [])
    return c
  })
}
