import { useQueries, useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Level, Leaderboard, Profile } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { TRACKS } from '../game/tracks'
import { useTrans } from '../i18n/useTrans'

export function useProfile() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['profile', user?.id], queryFn: () => api<Profile>('/me/profile') })
}

export function useLeaderboard() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['leaderboard', user?.id], queryFn: () => api<Leaderboard>('/community/leaderboard'), staleTime: 30_000 })
}

const combineNames = (results: { data?: { levels: Level[] } }[]) => {
  const names: Record<string, string> = {}
  results.forEach((r) => r.data?.levels.forEach((l) => { names[l.slug] = l.content.name }))
  return names
}

/** Noms des niveaux par slug (mêmes requêtes que le jeu : déjà en cache la plupart du temps). */
export function useLevelNames() {
  const { locale } = useTrans()
  return useQueries({
    queries: TRACKS.map((t) => ({
      queryKey: ['levels', t, locale],
      queryFn: () => api<{ levels: Level[] }>(`/levels?track=${t}`),
      staleTime: Infinity,
    })),
    combine: combineNames,
  })
}
