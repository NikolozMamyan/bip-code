import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Ship, ShipSlot } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { trackDone } from '../game/tracks'
import { useAdventure, useConfig } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'

const shipQuery = (userId: string | undefined, locale: string) => queryOptions({ queryKey: ['ship', userId, locale], queryFn: () => api<Ship>('/ship') })

/** Le vaisseau du joueur : son apparence, et ses pièces réparées (une par monde terminé). */
export function useShip() {
  const { user } = useAuth()
  const { locale } = useTrans()
  const config = useConfig()
  const adv = useAdventure()
  const enabled = !!config.data?.features.home
  const q = useQuery({ ...shipQuery(user?.id, locale), enabled })
  const worlds = config.data?.worlds ?? []
  return {
    /** interrupteur allumé et vaisseau reçu */
    on: enabled && !!q.data && adv.loaded && !!adv.progress,
    pending: !config.data || (enabled && q.isPending),
    query: q,
    adv,
    worlds,
    skin: q.data?.layout.skin ?? 'scout',
    trail: q.data?.layout.trail ?? 'flame',
    fixed: worlds.filter((w) => trackDone(adv.allLevels[w.id], adv.stars)).map((w) => w.part as string),
  }
}
export type MyShip = ReturnType<typeof useShip>

/** Change le skin ou la traînée ; le choix se voit tout de suite, un refus du serveur l'annule. */
export function useDressShip() {
  const { user } = useAuth()
  const { locale } = useTrans()
  const client = useQueryClient()
  const { queryKey } = shipQuery(user?.id, locale)
  return useMutation({
    mutationFn: (layout: Partial<Record<ShipSlot, string>>) => api<Ship>('/ship', { method: 'PUT', body: { layout } }),
    onMutate: async (layout) => {
      await client.cancelQueries({ queryKey })
      const before = client.getQueryData(queryKey)
      if (before) client.setQueryData(queryKey, { ...before, layout: { ...before.layout, ...layout } })
      return before
    },
    onError: (_, __, before) => { if (before) client.setQueryData(queryKey, before) },
    onSuccess: (d) => client.setQueryData(queryKey, d),
  })
}
