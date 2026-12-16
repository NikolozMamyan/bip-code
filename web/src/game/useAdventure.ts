import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '../api/client'
import type { GameConfig, Level, ProgressResponse } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import type { TrackId, TrackLevels } from './tracks'

const NO_TRACKS: TrackId[] = []

/** Modes ouverts et mondes de l'aventure. */
export function useConfig() {
  const { locale } = useTrans()
  return useQuery({
    queryKey: ['config', locale],
    queryFn: () => api<GameConfig>('/config'),
    staleTime: 5 * 60_000,
    placeholderData: (prev: GameConfig | undefined) => prev,
  })
}

/** Regroupe les niveaux de chaque parcours (fonction stable : résultat mémorisé par TanStack Query). */
function combineLevels(results: UseQueryResult<{ levels: Level[] }>[]) {
  const allLevels: TrackLevels = {}
  results.forEach((r) => { if (r.data?.levels.length) allLevels[r.data.levels[0].track] = r.data.levels })
  return {
    allLevels,
    loaded: results.length > 0 && results.every((r) => r.data),
    isError: results.some((r) => r.isError),
    refetch: () => results.forEach((r) => r.refetch()),
  }
}

/** Mondes, niveaux et progression du joueur : partagé par le jeu et les écrans du menu. */
export function useAdventure(enabled = true) {
  const { user } = useAuth()
  const { locale } = useTrans()
  const config = useConfig()
  const worlds = config.data?.worlds
  const tracks = useMemo(() => (enabled ? worlds?.map((w) => w.id) : undefined) ?? NO_TRACKS, [enabled, worlds])
  const levels = useQueries({
    queries: tracks.map((t) => ({
      queryKey: ['levels', t, locale],
      queryFn: () => api<{ levels: Level[] }>(`/levels?track=${t}`),
      staleTime: Infinity,
      placeholderData: (prev: { levels: Level[] } | undefined) => prev,
    })),
    combine: combineLevels,
  })
  const progress = useQuery({
    queryKey: ['progress', user?.id],
    queryFn: () => api<ProgressResponse>('/me/progress'),
    enabled,
  })
  const stars = useMemo(() => {
    const m: Record<string, number> = {}
    progress.data?.progress.forEach((p) => { m[p.level] = p.stars })
    return m
  }, [progress.data])
  return {
    config: config.data,
    tracks,
    allLevels: levels.allLevels,
    loaded: levels.loaded,
    progress: progress.data,
    stars,
    isError: config.isError || levels.isError || progress.isError,
    refetch: () => {
      if (config.isError) config.refetch()
      levels.refetch()
      progress.refetch()
    },
  }
}
