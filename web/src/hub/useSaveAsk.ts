import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'

export interface Ask { ask: { missions: number; stars: number } | null }

/** Message demandé par l'admin à un invité. Relu à l'accueil et après chaque victoire : jamais en boucle. */
export function useSaveAsk() {
  const { user } = useAuth()
  const client = useQueryClient()
  const key = ['save-ask', user?.id]
  const { data } = useQuery({ queryKey: key, queryFn: () => api<Ask>('/me/save-ask'), enabled: !!user?.guest })
  const { mutate: close } = useMutation({
    mutationFn: () => api<Ask>('/me/save-ask', { method: 'DELETE' }),
    onMutate: () => client.setQueryData<Ask>(key, { ask: null }),
  })
  return { ask: user?.guest ? data?.ask ?? null : null, close }
}
