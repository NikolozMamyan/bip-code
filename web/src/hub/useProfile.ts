import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '../api/client'
import type { DailyChallenge, Leaderboard, Profile, Progression, Review } from '../api/types'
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

/** Missions à revoir aujourd'hui. */
export function useReview(enabled = true) {
  const { user } = useAuth()
  return useQuery({ queryKey: ['review', user?.id], queryFn: () => api<Review>('/me/review'), enabled, staleTime: 60_000 })
}

export function useDaily(enabled = true) {
  const { user } = useAuth()
  const { locale } = useTrans()
  return useQuery({
    queryKey: ['daily', user?.id, locale],
    queryFn: () => api<{ day: string; endsAt: string; challenges: DailyChallenge[] }>('/daily'),
    enabled,
    // Le défi change à minuit : on relit au retour sur l'écran
    staleTime: 60_000,
  })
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
