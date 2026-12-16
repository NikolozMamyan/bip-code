import { useState } from 'react'
import type { WorldInfo } from '../api/types'

const KEY = 'bipcode.seenStories'

function readSeen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

/** L'histoire d'un monde s'ouvre une fois par appareil. @param fresh première mission du monde, pas encore réussie */
export function useWorldStory(world: WorldInfo | undefined, fresh: boolean) {
  const [seen, setSeen] = useState(readSeen)
  const story = fresh && world?.story?.length && !seen.includes(world.id) ? world : null
  const close = () => {
    if (!story) return
    const next = [...seen, story.id]
    setSeen(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // stockage indisponible : l'histoire reviendra, sans gravité
    }
  }
  return { story, close }
}
