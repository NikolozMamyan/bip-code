import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { AdminContest, Board, CollectionSummary, Contest, Creation, Duel, DuelSummary, Friends } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { goTo } from './useScreen'

export type Mission = { level: string } | { puzzle: string }

export const duelLink = (code: string) => `${window.location.origin}/#duel/${code}`
export const collectionLink = (code: string) => `${window.location.origin}/#collection/${code}`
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

/** Mes créations. */
export function useCreations() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['creations', 'mine', user?.id], queryFn: () => api<{ creations: Creation[] }>('/creations').then((r) => r.creations) })
}

/** Bibliothèque, page par page. Une création publiée entre deux pages décale la liste : on enlève les doublons. */
export function useLibrary() {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: ['creations', 'library', user?.id],
    queryFn: ({ pageParam }) => api<{ creations: Creation[]; more: boolean }>(`/creations/library?page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.more ? pages.length + 1 : undefined),
    select: (d) => [...new Map(d.pages.flatMap((p) => p.creations).map((c) => [c.code, c])).values()],
  })
}

export function useCollections() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['collections', user?.id], queryFn: () => api<{ collections: CollectionSummary[] }>('/collections').then((r) => r.collections) })
}

export function useContests() {
  const { user } = useAuth()
  const { locale } = useTrans()
  return useQuery({ queryKey: ['contests', user?.id, locale], queryFn: () => api<{ contests: Contest[] }>('/contests').then((r) => r.contests) })
}

export const useAdminContests = () => useQuery({ queryKey: ['admin-contests'], queryFn: () => api<{ contests: AdminContest[] }>('/admin/contests').then((r) => r.contests) })
