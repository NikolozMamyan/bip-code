import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api/client'
import type { Ship, ShipItem } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'

const GOAL_KEY = 'bipcode.goal'

export const priceOf = (i: ShipItem) => i.unlock?.crystals ?? 0
/** Objets de la boutique, du moins cher au plus cher. */
export const shopItems = (ship: Ship | undefined) => (ship?.items ?? []).filter((i) => priceOf(i)).sort((a, b) => priceOf(a) - priceOf(b))

/** L'objet visé : celui que le joueur a choisi sur cet appareil, sinon le moins cher qu'il n'a pas. */
export function useGoal(ship: Ship | undefined) {
  const [id, setId] = useState(() => {
    try { return localStorage.getItem(GOAL_KEY) } catch { return null }
  })
  const left = shopItems(ship).filter((i) => !i.unlocked)
  return {
    goal: left.find((i) => i.id === id) ?? left[0],
    pin: (next: string) => {
      setId(next)
      try { localStorage.setItem(GOAL_KEY, next) } catch { /* stockage indisponible : objectif gardé le temps de la visite */ }
    },
  }
}

/** Achète un objet en cristaux ; le serveur vérifie le solde. */
export function useBuy() {
  const { user } = useAuth()
  const { locale } = useTrans()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (item: string) => api<Ship>('/ship/purchases', { method: 'POST', body: { item } }),
    onSuccess: (d) => client.setQueryData(['ship', user?.id, locale], d),
  })
}
