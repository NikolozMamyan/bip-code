import type { Level } from '../api/types'

/** Parcours du jeu, dans l'ordre. Le premier niveau d'un parcours peut exiger d'avoir fini le précédent (definition.requires). */
export const TRACKS = ['tutorial', 'world1', 'world2'] as const
export type TrackId = (typeof TRACKS)[number]

export const isTrack = (v: unknown): v is TrackId => TRACKS.includes(v as TrackId)

/** Tous les niveaux du parcours ont au moins une étoile. */
export function trackDone(levels: Level[] | undefined, stars: Record<string, number>): boolean {
  return !!levels?.length && levels.every((l) => stars[l.slug])
}

/** Le parcours est-il ouvert ? (son premier niveau exige peut-être un autre parcours terminé) */
export function trackOpen(all: Partial<Record<TrackId, Level[]>>, stars: Record<string, number>, track: TrackId): boolean {
  const required = all[track]?.[0]?.definition.requires
  return !isTrack(required) || trackDone(all[required], stars)
}

export function levelOpen(all: Partial<Record<TrackId, Level[]>>, stars: Record<string, number>, track: TrackId, i: number): boolean {
  const levels = all[track] ?? []
  if (i === 0) return trackOpen(all, stars, track)
  return !!levels[i - 1] && !!stars[levels[i - 1].slug]
}
