import type { CSSProperties, ReactNode } from 'react'
import type { WorldInfo } from '../api/types'
import { LockIcon, Star } from '../components/Icons'
import { WorldArt } from '../components/WorldArt'

interface Props {
  world: WorldInfo
  open: boolean
  /** étoiles gagnées et possibles */
  got: number
  max: number
  titleId: string
  children?: ReactNode
}

/** En-tête d'un monde : son paysage, son nom, ses étoiles. Boutons éventuels en haut à droite. */
export function WorldHero({ world: w, open, got, max, titleId, children }: Props) {
  return (
    <div className={`world-hero${open ? '' : ' locked'}`} style={{ '--c': w.color } as CSSProperties}>
      <i className="co-stars near" aria-hidden="true" />
      <span className="wh-art"><WorldArt id={w.id} live={open} /></span>
      <div className="wh-text">
        <h2 id={titleId}>{w.name}</h2>
        <p>{!open && <LockIcon size={15} color="#E6E2FF" />} {open ? w.tag : w.locked}</p>
        <span className="wh-stars"><Star on size={18} />{got}/{max}<i><u style={{ width: `${(got / Math.max(1, max)) * 100}%` }} /></i></span>
      </div>
      {children && <div className="wh-tools">{children}</div>}
    </div>
  )
}
