import type { CSSProperties } from 'react'
import type { Level } from '../api/types'
import { LockIcon, Stars } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'

interface Props {
  levels: Level[]
  stars: Record<string, number>
  isOpen: (i: number) => boolean
  /** mission en cours (aucune : -1) */
  current: number
  onPick: (i: number) => void
}

/** Les missions d'un monde, avec étoiles et verrous : dans le jeu (« Missions ») et sur la carte de la galaxie. */
export function MissionGrid({ levels, stars, isOpen, current, onPick }: Props) {
  const { t } = useTrans()
  return (
    <div className="pick-grid">
      {levels.map((l, i) => {
        const ok = isOpen(i)
        const s = stars[l.slug] ?? 0
        return (
          <button
            key={l.slug}
            className={`tap pick-lvl${i === current ? ' on' : ''}${s ? ' done' : ''}`}
            disabled={!ok}
            onClick={() => onPick(i)}
            aria-current={i === current ? 'step' : undefined}
            style={{ '--lvl-color': l.content.color } as CSSProperties}
          >
            <span className="pick-num">{ok ? Number(l.content.num) : <LockIcon size={16} />}</span>
            <span className="pick-name">{ok ? l.content.name : t('picker.locked')}</span>
            <span className="pick-concept">{l.content.concept}</span>
            <span className="pick-stars"><Stars count={s} size={13} /></span>
          </button>
        )
      })}
    </div>
  )
}
