import { useEffect, useState } from 'react'

/** Vrai `ms` millisecondes après que `on` devient vrai (immédiat si l'utilisateur réduit les animations). */
export function useDelayed(on: boolean, ms: number): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!on) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const id = setTimeout(() => setReady(true), reduce ? 0 : ms)
    return () => {
      clearTimeout(id)
      setReady(false)
    }
  }, [on, ms])
  return on && ready
}

/** La victoire se fête un court instant sur le plateau, puis la carte arrive : complète si l'enregistrement est déjà revenu, sinon avec sa place réservée. */
export function useWinShown(won: boolean, saved: boolean): boolean {
  const party = useDelayed(won, 600)
  const late = useDelayed(won, 900)
  return (party && saved) || late
}
