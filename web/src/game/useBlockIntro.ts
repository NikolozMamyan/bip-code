import { useState } from 'react'
import type { LevelDefinition } from './types'

/** Ordre de présentation ; les conditions sont préfixées par « c: ». */
const ORDER = ['move', 'left', 'right', 'jump', 'setvar', 'open', 'read', 'repeat', 'cond', 'loopwhile', 'c:trapA', 'c:clearA', 'c:wallA', 'activate', 'wait', 'zap', 'func', 'call', 'c:laserA', 'c:droneA', 'shield', 'c:cometA', 'nova', 'zoe', 'list', 'foreach', 'funcx', 'movex', 'callx', 'readlist', 'item', 'append', 'reverse', 'openx', 'c:fitX', 'scan', 'calc', 'c:gtN', 'c:ltN', 'c:eqN', 'setr', 'addr', 'ret', 'getr', 'mover', 'inc', 'keep', 'c:gtR', 'c:ltR']
const KEY = 'bipcode.seenBlocks'

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** Ce que présente un niveau : ses blocs et ses conditions nouvelles (pas « signal », expliqué avec « si »). */
export function introItems(def: LevelDefinition | undefined): string[] {
  if (!def) return []
  const items = new Set<string>([...def.palette, ...def.conds.map((c) => `c:${c}`)])
  return ORDER.filter((id) => items.has(id))
}

/** Blocs jamais présentés sur cet appareil, et de quoi les marquer comme vus. */
export function useBlockIntro(def: LevelDefinition | undefined) {
  const [seen, setSeen] = useState(readSeen)
  const items = introItems(def)
  const unseen = items.filter((id) => !seen.has(id))
  const markSeen = () => {
    const next = new Set([...seen, ...items])
    setSeen(next)
    try {
      localStorage.setItem(KEY, JSON.stringify([...next]))
    } catch {
      // stockage indisponible : la présentation reviendra, sans gravité
    }
  }
  return { items, unseen, markSeen }
}
