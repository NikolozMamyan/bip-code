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
