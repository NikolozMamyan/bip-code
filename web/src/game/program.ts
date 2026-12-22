import { msg, type Msg } from '../i18n/i18n'
import type { Block, BlockKind, Branch, CondKey, Program, Target } from './types'

/** Conditions qui comparent x à un nombre écrit dans le bloc (n). */
export const WITH_NUMBER: (CondKey | undefined)[] = ['gtN', 'ltN', 'eqN']
const COMPARE: CondKey[] = ['gtN', 'ltN', 'eqN', 'gtR', 'ltR']
/** Conditions possibles d'un « tant que » dans une mission : les comparaisons s'ajoutent à « non arrivé ». */
export const loopConds = (conds: CondKey[]): CondKey[] => ['notArr', ...conds.filter((c) => COMPARE.includes(c))]

/** Change la condition d'un bloc ; seule une comparaison avec un nombre garde ce nombre. */
export function setCond(b: Block, c: CondKey) {
  b.c = c
  if (WITH_NUMBER.includes(c)) b.n ??= 1
  else delete b.n
}

/** Opérations immuables sur l'arbre du programme. */

const BRANCHES: Branch[] = ['body', 'then', 'other']

export function findNode(list: Program, id: string): Block | null {
  for (const b of list) {
    if (b.id === id) return b
    for (const br of BRANCHES) {
      const child = b[br]
      if (child) {
        const r = findNode(child, id)
        if (r) return r
      }
    }
  }
  return null
}

/** Copie profonde puis modification : le programme d'origine n'est jamais muté. */
export function edit(prog: Program, fn: (draft: Program) => void): Program {
  const draft = structuredClone(prog)
  fn(draft)
  return draft
}

export function removeNode(list: Program, id: string): boolean {
  const i = list.findIndex((b) => b.id === id)
  if (i >= 0) {
    list.splice(i, 1)
    return true
  }
  return list.some((b) => BRANCHES.some((br) => b[br] && removeNode(b[br], id)))
}

/** Où déposer un bloc glissé : juste avant un autre bloc, ou à la fin d'une branche (comme les emplacements « + »). */
export type DropDest = { before: string } | { target: Target }

/** Liste qui contient le bloc `id`, et sa position. */
function parentOf(list: Program, id: string): { list: Program; i: number } | null {
  const i = list.findIndex((b) => b.id === id)
  if (i >= 0) return { list, i }
  for (const b of list) {
    for (const br of BRANCHES) {
      const child = b[br]
      const r = child && parentOf(child, id)
      if (r) return r
    }
  }
  return null
}

/** Déplace un bloc (avec tout ce qu'il contient). Refusé si on le dépose dans lui-même. */
export function moveNode(draft: Program, id: string, dest: DropDest): boolean {
  const node = findNode(draft, id)
  if (!node) return false
  // Le bloc lui-même ou l'un de ses enfants : on ne peut pas ranger une boucle dans elle-même
  const own = (x: string) => !!findNode([node], x)
  if ('before' in dest ? own(dest.before) : dest.target && own(dest.target.id)) return false
  removeNode(draft, id)
  if ('before' in dest) {
    const p = parentOf(draft, dest.before)
    if (!p) return false
    p.list.splice(p.i, 0, node)
  } else {
    listFor(draft, dest.target).push(node)
  }
  return true
}

/**
 * Déplacement au clavier : l'endroit juste avant (-1) ou juste après (1) ce bloc, dans l'ordre de lecture.
 * On entre dans les boucles et les « si », puis on en ressort, sans jamais sauter d'emplacement.
 */
export function stepDest(prog: Program, id: string, way: -1 | 1): DropDest | null {
  const dests: DropDest[] = []
  let here = 0
  const walk = (list: Program, target: Target) => {
    for (const b of list) {
      // L'emplacement qui suit le bloc est celui où il se trouve déjà
      if (b.id === id) {
        here = dests.length
        continue
      }
      dests.push({ before: b.id })
      for (const br of BRANCHES) {
        const child = b[br]
        if (child) walk(child, { id: b.id, br })
      }
    }
    dests.push({ target })
  }
  walk(prog, null)
  return dests[here + way] ?? null
}

/** Branche qui contient directement ce bloc (null : il est au premier niveau). */
function containerOf(prog: Program, id: string): Target {
  for (const b of prog) {
    for (const br of BRANCHES) {
      const child = b[br]
      if (!child) continue
      if (child.some((c) => c.id === id)) return { id: b.id, br }
      const r = containerOf(child, id)
      if (r) return r
    }
  }
  return null
}

/** « , dans « répéter 4 fois » » ; rien au premier niveau. */
export function placeText(prog: Program, target: Target): Msg {
  const node = target && findNode(prog, target.id)
  if (!node) return msg('literal', { text: '' })
  const suffix = target.br === 'then' ? msg('program.targetThen') : target.br === 'other' ? msg('program.targetElse') : ''
  return msg('program.placeIn', { code: blockText(node), suffix })
}

/** Un bloc lu à voix haute : son numéro de ligne, son code, et le bloc qui le contient. */
export function lineText(prog: Program, id: string): Msg {
  const b = findNode(prog, id)
  return msg('program.line', { n: lineMap(prog).get(id) ?? 0, code: b ? blockText(b) : '', place: placeText(prog, containerOf(prog, id)) })
}

/**
 * Ce qui a changé entre deux versions du programme, en une phrase.
 * @param focused bloc où se trouve le clavier : entre deux voisins échangés, c'est lui qui a bougé
 */
export function describeChange(prev: Program, next: Program, focused?: string): Msg | null {
  if (JSON.stringify(prev) === JSON.stringify(next)) return null
  const before = [...lineMap(prev).keys()]
  const after = [...lineMap(next).keys()]
  const added = after.filter((id) => !before.includes(id))
  const removed = before.filter((id) => !after.includes(id))
  if (!after.length) return msg('voice.cleared')
  if (added.length === 1 && !removed.length) return msg('voice.added', { line: lineText(next, added[0]) })
  if (removed.length && !added.length) {
    const top = findNode(prev, removed[0])!
    if (lineMap([top]).size === removed.length) return msg('voice.removed', { code: blockText(top) })
  }
  if (!added.length && !removed.length) {
    const text = (p: Program, id: string) => JSON.stringify(blockText(findNode(p, id)!))
    const changed = after.filter((id) => text(prev, id) !== text(next, id))
    if (changed.length === 1) return lineText(next, changed[0])
    const without = (p: Program, id: string) => JSON.stringify(edit(p, (d) => { removeNode(d, id) }))
    const moved = after.filter((id) => without(prev, id) === without(next, id))
    const id = focused && moved.includes(focused) ? focused : moved[0]
    if (id) return msg('voice.moved', { line: lineText(next, id) })
  }
  return msg('voice.changed', { count: after.length })
}

export function listFor(prog: Program, target: Target): Program {
  if (!target) return prog
  return findNode(prog, target.id)?.[target.br] ?? prog
}

/** Un programme venu du serveur peut ne pas avoir d'identifiants de blocs : on en ajoute. */
export function withIds(prog: Program): Program {
  return prog.map((b) => {
    const c: Block = { ...b, id: b.id ?? newId() }
    BRANCHES.forEach((br) => { if (c[br]) c[br] = withIds(c[br]) })
    return c
  })
}

let uid = 0
const newId = () => `b${++uid}_${Math.floor(Math.random() * 1e6)}`
export function newBlock(k: BlockKind, firstCond: CondKey | undefined): Block {
  const b: Block = { id: newId(), k }
  if (k === 'move' || k === 'wait' || k === 'append' || k === 'callx') b.n = 1
  if (k === 'list') b.l = [1, 1]
  if (k === 'item' || k === 'setr') b.v = 0
  if (k === 'calc') { b.op = '+'; b.n = 1 }
  if (k === 'repeat') { b.n = 4; b.body = [] }
  if (k === 'setvar') b.v = 0
  if (k === 'func' || k === 'funcx' || k === 'foreach') b.body = []
  if (k === 'cond') { setCond(b, firstCond ?? 'sigG'); b.then = []; b.other = [] }
  if (k === 'loopwhile') { b.c = 'notArr'; b.body = [] }
  return b
}

/** Texte d'un bloc dans le langage du jeu (traduit) : avancer(3), si signal == "vert"… */
export function blockText(b: Block): Msg {
  switch (b.k) {
    case 'move': return msg('code.move', { n: b.n ?? 1 })
    case 'wait': return msg('code.wait', { n: b.n ?? 1 })
    case 'list': return msg('code.list', { l: (b.l ?? []).join(', ') })
    case 'callx': return msg('code.callx', { n: b.n ?? 1 })
    case 'append': return msg('code.append', { n: b.n ?? 1 })
    case 'item': return msg('code.item', { v: b.v ?? 0 })
    case 'setvar': return msg('code.setvar', { v: b.v ?? 0 })
    case 'repeat': return msg('code.repeat', { n: b.n ?? 1 })
    case 'cond': return msg('code.if', { cond: msg(`code.cond.${b.c}`, { n: b.n ?? 0 }) })
    case 'loopwhile': return msg('code.while', { cond: msg(`code.cond.${b.c}`, { n: b.n ?? 0 }) })
    case 'calc': return msg('code.calc', { op: b.op ?? '+', n: b.n ?? 1 })
    case 'setr': return msg('code.setr', { v: b.v ?? 0 })
    case 'nova':
    case 'zoe': return msg(`code.${b.k}`)
    default: return msg(`code.${b.k}`)
  }
}

/** Numéro de ligne de chaque bloc, dans l'ordre de lecture. */
export function lineMap(prog: Program, map = new Map<string, number>()): Map<string, number> {
  for (const b of prog) {
    map.set(b.id, map.size + 1)
    lineMap(b.body ?? [], map)
    lineMap(b.then ?? [], map)
    lineMap(b.other ?? [], map)
  }
  return map
}
