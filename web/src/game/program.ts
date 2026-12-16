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
  if (k === 'move' || k === 'wait' || k === 'append') b.n = 1
  if (k === 'list') b.l = [1, 1]
  if (k === 'item' || k === 'setr') b.v = 0
  if (k === 'calc') { b.op = '+'; b.n = 1 }
  if (k === 'repeat') { b.n = 4; b.body = [] }
  if (k === 'setvar') b.v = 0
  if (k === 'func' || k === 'foreach') b.body = []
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
    case 'append': return msg('code.append', { n: b.n ?? 1 })
    case 'item': return msg('code.item', { v: b.v ?? 0 })
    case 'setvar': return msg('code.setvar', { v: b.v ?? 0 })
    case 'repeat': return msg('code.repeat', { n: b.n ?? 1 })
    case 'cond': return msg('code.if', { cond: msg(`code.cond.${b.c}`, { n: b.n ?? 0 }) })
    case 'loopwhile': return msg('code.while', { cond: msg(`code.cond.${b.c}`, { n: b.n ?? 0 }) })
    case 'calc': return msg('code.calc', { op: b.op ?? '+', n: b.n ?? 1 })
    case 'setr': return msg('code.setr', { v: b.v ?? 0 })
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
