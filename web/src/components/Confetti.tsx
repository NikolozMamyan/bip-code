import type { CSSProperties } from 'react'

const COLORS = ['#B6F36B', '#FFD25E', '#5FD3FF', '#FF7E67', '#B9A6FF', '#FFFFFF']

/** Pluie de confettis (une fois) : duel gagné, achat réussi. */
export function Confetti() {
  return (
    <div className="vs-confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, q) => (
        <span key={q} className={q % 3 === 0 ? 'round' : ''} style={{ left: `${(q * 37 + 11) % 100}%`, background: COLORS[q % COLORS.length], animationDelay: `${((q * 7) % 14) / 10}s`, animationDuration: `${2.2 + ((q * 13) % 10) / 10}s`, '--dx': `${((q * 29) % 120) - 60}px` } as CSSProperties} />
      ))}
    </div>
  )
}
