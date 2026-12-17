import { useEffect, useState } from 'react'

/** Place le clavier au début de l'écran : le titre marqué `data-start`. */
export const focusStart = () => document.querySelector<HTMLElement>('[data-start]')?.focus({ preventScroll: true })

/** Rend le clavier à l'élément d'avant, seulement s'il n'est plus nulle part ; sinon au début de l'écran. */
export function focusBack(to: Element | null) {
  const lost = () => !document.activeElement || document.activeElement === document.body
  if (!lost()) return
  if (to instanceof HTMLElement && to.isConnected) to.focus()
  if (lost()) focusStart()
}

/** Quand ce composant disparaît, le clavier retourne là où il était. */
export function useReturnFocus() {
  const [before] = useState(() => document.activeElement)
  useEffect(() => () => focusBack(before), [before])
}
