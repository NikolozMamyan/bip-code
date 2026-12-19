import type { Level } from '../api/types'

/** Identifiant d'un monde. La liste et l'ordre viennent de l'API (/config). */
export type TrackId = string
export type TrackLevels = Partial<Record<TrackId, Level[]>>

/** Tous les niveaux du parcours ont au moins une étoile. */
export function trackDone(levels: Level[] | undefined, stars: Record<string, number>): boolean {
  // Progression linéaire : le dernier niveau réussi suffit (un niveau ajouté plus tard ne rebloque personne)
  return !!levels?.length && !!stars[levels[levels.length - 1].slug]
}

/** Le parcours est-il ouvert ? (son premier niveau exige peut-être un autre parcours terminé) */
export function trackOpen(all: TrackLevels, stars: Record<string, number>, track: TrackId): boolean {
  const required = all[track]?.[0]?.definition.requires
  return !required || !all[required] || trackDone(all[required], stars)
}

export function levelOpen(all: TrackLevels, stars: Record<string, number>, track: TrackId, i: number): boolean {
  const levels = all[track] ?? []
  if (i === 0) return trackOpen(all, stars, track)
  return !!levels[i - 1] && levels.slice(i - 1).some((l) => stars[l.slug])
}

/** Où reprendre : premier niveau non réussi du premier parcours ouvert et pas fini. `done` : tout est réussi. */
export function resumePoint(tracks: TrackId[], all: TrackLevels, stars: Record<string, number>): { track: TrackId; index: number; done: boolean } {
  const open = tracks.filter((t) => trackOpen(all, stars, t))
  const track = open.find((t) => !trackDone(all[t], stars)) ?? open[open.length - 1] ?? 'tutorial'
  const index = (all[track] ?? []).findIndex((l) => !stars[l.slug])
  return { track, index: Math.max(0, index), done: index === -1 }
}

/** Trouvailles débloquées dans un monde : une à chaque tiers des missions réussies, la dernière à la fin. */
export const findsOpen = (done: number, total: number): number => (total ? Math.floor((done * 3) / total) : 0)
