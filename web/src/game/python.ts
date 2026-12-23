import type { Block, CondKey, Program } from './types'

/**
 * Le programme en vrai Python (fonctions en anglais, comme dans tous les vrais langages) :
 * première marche entre les blocs et l'écriture de code.
 */
export interface PyLine { text: string; id: string | null; depth: number }

export const COND: Record<CondKey, string> = {
  sigG: 'signal == "green"',
  sigR: 'signal == "red"',
  trapA: 'ahead() == "trap"',
  clearA: 'ahead() == "empty"',
  notArr: 'not arrived()',
  wallA: 'ahead() == "wall"',
  laserA: 'beam_ahead()',
  droneA: 'drone_in_sight()',
  cometA: 'comet_coming()',
  fitX: 'fits_door(x)',
  gtN: 'x > 3',
  ltN: 'x < 3',
  eqN: 'x == 3',
  gtR: 'x > result',
  ltR: 'x < result',
}
const SIGN: Partial<Record<CondKey, string>> = { gtN: '>', ltN: '<', eqN: '==' }
const condition = (b: Block, or: CondKey) => {
  const sign = b.c && SIGN[b.c]
  return sign ? `x ${sign} ${b.n ?? 0}` : COND[b.c ?? or]
}

function line(b: Block): string {
  switch (b.k) {
    case 'move': return `forward(${b.n ?? 1})`
    case 'left': return 'turn_left()'
    case 'right': return 'turn_right()'
    case 'jump': return 'jump()'
    case 'open': return 'open_door(code)'
    case 'setvar': return `code = ${b.v ?? 0}`
    case 'read': return 'code = read_terminal()'
    case 'activate': return 'activate()'
    case 'wait': return `wait(${b.n ?? 1})`
    case 'zap': return 'zap()'
    case 'shield': return 'shield()'
    case 'func': return 'def helper():'
    case 'call': return 'helper()'
    case 'nova': return 'nova.activate()'
    case 'zoe': return 'zoe.activate()'
    case 'funcx': return 'def helper(x):'
    case 'callx': return `helper(${b.n ?? 1})`
    case 'ret': return 'return x'
    case 'getr': return 'result = helper(x)'
    case 'list': return `numbers = [${(b.l ?? []).join(', ')}]`
    case 'readlist': return 'numbers = read_list()'
    case 'append': return `numbers.append(${b.n ?? 1})`
    case 'reverse': return 'numbers.reverse()'
    case 'item': return `x = numbers[${b.v ?? 0}]`
    case 'movex': return 'forward(x)'
    case 'openx': return 'open_door(x)'
    case 'foreach': return 'for x in numbers:'
    case 'repeat': return `for i in range(${b.n ?? 1}):`
    case 'loopwhile': return `while ${condition(b, 'notArr')}:`
    case 'cond': return `if ${condition(b, 'sigG')}:`
    case 'scan': return 'x = distance()'
    case 'calc': return `x = x ${b.op ?? '+'} ${b.n ?? 1}`
    case 'setr': return `result = ${b.v ?? 0}`
    case 'addr': return 'result = result + x'
    case 'inc': return 'result = result + 1'
    case 'keep': return 'result = x'
    case 'mover': return 'forward(result)'
  }
}

export function toPython(prog: Program): PyLine[] {
  const out: PyLine[] = []
  const walk = (list: Program, depth: number) => {
    for (const b of list) {
      out.push({ text: line(b), id: b.id, depth })
      const body = (l: Program | undefined) => {
        if (l?.length) walk(l, depth + 1)
        else out.push({ text: 'pass', id: null, depth: depth + 1 })
      }
      if (b.k === 'repeat' || b.k === 'loopwhile' || b.k === 'func' || b.k === 'funcx' || b.k === 'foreach') body(b.body)
      if (b.k === 'cond') {
        body(b.then)
        out.push({ text: 'else:', id: null, depth })
        body(b.other)
      }
    }
  }
  walk(prog, 0)
  return out
}

/** Le programme en un seul texte. */
export const textOf = (prog: Program) => toPython(prog).map((l) => '    '.repeat(l.depth) + l.text).join('\n')

/** Coloration simple : mots-clés, fonctions, nombres, textes. */
export function tokens(text: string): { t: string; c: string }[] {
  const re = /("[^"]*")|(\b\d+\b)|\b(def|for|in|range|if|else|while|not|pass|return)\b|([a-z_]+)(?=\()|([^"\d]+?(?=\b(?:def|for|in|range|if|else|while|not|pass|return)\b|"|\b\d|[a-z_]+\()|[^"\d]+$)/g
  const out: { t: string; c: string }[] = []
  // Rien ne doit se perdre (guillemet pas encore fermé…) : l'éditeur superpose ce texte à la zone de saisie
  let at = 0
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ t: text.slice(at, m.index), c: '' })
    at = m.index + m[0].length
    const c = m[1] ? 'py-str' : m[2] ? 'py-num' : m[3] ? 'py-kw' : m[4] ? 'py-fn' : ''
    out.push({ t: m[0], c })
  }
  if (at < text.length) out.push({ t: text.slice(at), c: '' })
  return out
}
