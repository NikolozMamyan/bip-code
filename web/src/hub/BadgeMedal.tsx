import type { CSSProperties } from 'react'
import { LockIcon } from '../components/Icons'
import { badgeLook } from './badges'

/** Médaille hexagonale d'un badge ; grisée avec un cadenas tant qu'il n'est pas obtenu. */
export function BadgeMedal({ id, earned, size = 64 }: { id: string; earned: boolean; size?: number }) {
  const { glyph, color } = badgeLook(id)
  return (
    <span className={`medal${earned ? ' on' : ''}`} style={{ '--c': color, '--s': `${size}px` } as CSSProperties} aria-hidden="true">
      <span className="medal-in">
        <span className="medal-glyph" style={{ fontSize: size * (glyph.length > 2 ? 0.24 : 0.36) }}>{glyph}</span>
      </span>
      {!earned && <span className="medal-lock"><LockIcon size={12} color="#C9C3FF" /></span>}
    </span>
  )
}
