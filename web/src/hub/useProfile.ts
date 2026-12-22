import { queryOptions, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '../api/client'
import type { Alert, DailyChallenge, Leaderboard, PlayerCard, Profile, Progression, Review } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useAdventure } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'

export function useProfile() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['profile', user?.id], queryFn: () => api<Profile>('/me/profile') })
}

export function useLeaderboard() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['leaderboard', user?.id], queryFn: () => api<Leaderboard>('/community/leaderboard'), staleTime: 30_000 })
}

/** XP, régularité et expédition de la semaine. */
export function useProgression() {
  const { user } = useAuth()
  const { locale } = useTrans()
  return useQuery({ queryKey: ['progression', user?.id, locale], queryFn: () => api<Progression>('/me/progression') })
}

export const reviewQuery = (userId?: string) => queryOptions({ queryKey: ['review', userId], queryFn: () => api<Review>('/me/review'), staleTime: 60_000 })
// Le défi change à minuit : on relit au retour sur l'écran
export const dailyQuery = (userId: string | undefined, locale: string) => queryOptions({
  queryKey: ['daily', userId, locale],
  queryFn: () => api<{ day: string; endsAt: string; challenges: DailyChallenge[] }>('/daily'),
  staleTime: 60_000,
})

/** Missions à revoir aujourd'hui. */
export function useReview(enabled = true) {
  const { user } = useAuth()
  return useQuery({ ...reviewQuery(user?.id), enabled })
}

export function useDaily(enabled = true) {
  const { user } = useAuth()
  const { locale } = useTrans()
  return useQuery({ ...dailyQuery(user?.id, locale), enabled })
}

/** Noms des niveaux par slug (mêmes requêtes que le jeu : déjà en cache la plupart du temps). */
export function useLevelNames() {
  const { allLevels } = useAdventure()
  return useMemo(() => {
    const names: Record<string, string> = {}
    Object.values(allLevels).forEach((levels) => levels?.forEach((l) => { names[l.slug] = l.content.name }))
    return names
  }, [allLevels])
}

/** Fiche publique d'un joueur, chargée à l'ouverture. */
export function usePlayer(id: number | null) {
  return useQuery({ queryKey: ['player', id], queryFn: () => api<PlayerCard>(`/community/players/${id}`), enabled: id !== null, staleTime: 30_000 })
}

/** Alertes de l'accueil (aide, défis sans réponse). */
export function useAlerts(enabled: boolean) {
  const { user } = useAuth()
  return useQuery({ queryKey: ['alerts', user?.id], queryFn: () => api<{ alerts: Alert[] }>('/me/alerts'), enabled, staleTime: 30_000, select: (d) => d.alerts })
}
