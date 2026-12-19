import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { InfiniteOverview, Puzzle, SurvivalState } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { goTo } from './useScreen'

const puzzleKey = (code: string, locale: string, userId?: string) => ['puzzle', code, locale, userId]

export function usePuzzle(code: string) {
  const { locale } = useTrans()
  const { user } = useAuth()
  return useQuery({
    queryKey: puzzleKey(code, locale, user?.id),
    queryFn: () => api<{ puzzle: Puzzle }>(`/puzzles/${encodeURIComponent(code)}`).then((r) => r.puzzle),
    staleTime: Infinity,
  })
}

export function useInfinite() {
  const { locale } = useTrans()
  const { user } = useAuth()
  return useQuery({ queryKey: ['infinite', user?.id, locale], queryFn: () => api<InfiniteOverview>('/infinite') })
}

export interface NewPuzzle {
  mode: string
  family?: string | null
  difficulty?: number
}

/** Fabrique une mission (ou avance dans la série Survie), puis l'ouvre. `from` : écran où revenir (révision). */
export function useOpenPuzzle(replace = false, from = '') {
  const { locale } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const open = (puzzle: Puzzle) => {
    client.setQueryData(puzzleKey(puzzle.slug, locale, user?.id), puzzle)
    client.invalidateQueries({ queryKey: ['infinite'] })
    goTo('puzzle', puzzle.slug + (from && `/${from}`), replace)
  }
  return useMutation({
    mutationFn: async (v: NewPuzzle | 'survival' | 'survival-next') => {
      if (typeof v === 'string') return (await api<SurvivalState>(`/infinite/survival${v === 'survival' ? '' : '/next'}`, { method: 'POST' })).puzzle
      return (await api<{ puzzle: Puzzle }>('/infinite/puzzles', { method: 'POST', body: v })).puzzle
    },
    onSuccess: (puzzle) => { if (puzzle) open(puzzle) },
  })
}

/* ---------- Vies de la série Survie (gardées sur l'appareil) ---------- */

const HEARTS = 'bipcode.survival.hearts'
export const MAX_HEARTS = 3
export const readHearts = () => {
  const n = Number(localStorage.getItem(HEARTS) ?? MAX_HEARTS)
  return n >= 0 && n <= MAX_HEARTS ? n : MAX_HEARTS
}
export const writeHearts = (n: number) => localStorage.setItem(HEARTS, String(n))
