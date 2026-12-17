import { useEffect, useRef, type HTMLAttributes, type KeyboardEvent } from 'react'
import { useReturnFocus } from './focus'

const FOCUSABLE = 'button:not(:disabled):not([tabindex="-1"]), a[href], input:not(:disabled), textarea, summary'

/** Fenêtre au-dessus du jeu : le clavier y entre, n'en sort pas avec Tab, et revient à sa place à la fermeture. */
export function Modal({ children, ...props }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null)
  useReturnFocus()
  useEffect(() => {
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true })
  }, [])
  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.getClientRects().length)
    const at = document.activeElement
    const leaving = !all.length || at === (e.shiftKey ? all[0] : all.at(-1)) || (e.shiftKey && at === e.currentTarget)
    if (!leaving) return
    e.preventDefault()
    all.at(e.shiftKey ? -1 : 0)?.focus()
  }
  return <div ref={ref} role="dialog" aria-modal="true" tabIndex={-1} onKeyDown={trap} {...props}>{children}</div>
}
