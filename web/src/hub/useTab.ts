import { useState } from 'react'
import { play } from '../game/sfx'

/** Dernier onglet ouvert de chaque écran, gardé le temps de la visite : on le retrouve en revenant d'une mission. */
const last = new Map<string, string>()

export const rememberTab = (screen: string, id: string) => { last.set(screen, id) }

export function useTab<T extends string>(screen: string, first: T): [T, (id: T) => void] {
  const [tab, setTab] = useState<T>((last.get(screen) as T | undefined) ?? first)
  return [tab, (id) => {
    play('tap')
    last.set(screen, id)
    setTab(id)
  }]
}
