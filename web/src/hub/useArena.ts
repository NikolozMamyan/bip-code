import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Board, Creation, Duel, DuelSummary, Friends } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { goTo } from './useScreen'

export type Mission = { level: string } | { puzzle: string }

export const duelLink = (code: string) => `${window.location.origin}/#duel/${code}`
export const puzzleLink = (code: string) => `${window.location.origin}/#puzzle/${code}`

export function useDuel(code: string) {
  const { user } = useAuth()
  const { locale } = useTrans()
  return useQuery({ queryKey: ['duel', code, user?.id, locale], queryFn: () => api<Duel>(`/duels/${encodeURIComponent(code)}`), enabled: !!code })
}

export function useDuels() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['duels', user?.id], queryFn: () => api<{ duels: DuelSummary[] }>('/duels') })
}

/** Crée un duel sur une ou plusieurs missions déjà réussies, puis l'ouvre. */
export function useCreateDuel() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (missions: Mission[]) => api<Duel>('/duels', { method: 'POST', body: { missions } }),
    onSuccess: (d) => {
      client.invalidateQueries({ queryKey: ['duels'] })
      goTo('duel', d.code)
    },
  })
}

export function useFriends() {
  const { user } = useAuth()
  const client = useQueryClient()
  const key = ['friends', user?.id]
  const list = useQuery({ queryKey: key, queryFn: () => api<Friends>('/friends') })
  const change = useMutation({
    mutationFn: (v: { add: string } | { accept: number } | { remove: number }) =>
      'add' in v ? api('/friends', { method: 'POST', body: { code: v.add } })
        : 'accept' in v ? api(`/friends/${v.accept}/accept`, { method: 'POST' })
          : api(`/friends/${v.remove}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['friends'] })
      client.invalidateQueries({ queryKey: ['board'] })
    },
  })
  return { list, change }
}

export function useBoard(board: string, friends: boolean) {
  const { user } = useAuth()
  return useQuery({ queryKey: ['board', board, friends, user?.id], queryFn: () => api<Board>(`/rankings/${board}?friends=${friends ? 1 : 0}`) })
}

export function useCreations(which: 'mine' | 'library') {
  const { user } = useAuth()
  return useQuery({ queryKey: ['creations', which, user?.id], queryFn: () => api<{ creations: Creation[] }>(which === 'mine' ? '/creations' : '/creations/library').then((r) => r.creations) })
}
