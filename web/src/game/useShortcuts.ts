import { useEffect, useRef } from 'react'
import type { Tutorial } from './useTutorial'

/**
 * Raccourcis clavier (ordinateur) : Ctrl+Entrée lance, Ctrl+Z / Ctrl+Y annule et rétablit,
 * N avance d'un pas, R remet à zéro, F masque les panneaux. Les touches seules sont ignorées pendant une saisie.
 */
export function useShortcuts(g: Tutorial, toggleFocus: () => void) {
  const ref = useRef({ g, toggleFocus })
  useEffect(() => { ref.current = { g, toggleFocus } })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { g, toggleFocus } = ref.current
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
      const key = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (key === 'enter') g.start()
        else if (typing) return
        else if (key === 'z') (e.shiftKey ? g.redo : g.undo)()
        else if (key === 'y') g.redo()
        else return
        return e.preventDefault()
      }
      if (typing || e.altKey) return
      if (key === 'n') g.step()
      else if (key === 'r') g.reset()
      else if (key === 'f') toggleFocus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
