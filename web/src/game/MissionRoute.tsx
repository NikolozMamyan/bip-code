import type { CSSProperties } from 'react'
import type { Level } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { LockIcon, Stars } from '../components/Icons'
import { BipAvatar } from '../hub/BipAvatar'
import { useMedia } from '../hub/useMedia'
import { useTrans } from '../i18n/useTrans'

interface Props {
  levels: Level[]
  stars: Record<string, number>
  isOpen: (i: number) => boolean
  /** mission en cours (aucune : -1) */
  current: number
  onPick: (i: number) => void
}

/** Hauteur d'une rangée et léger relief de la route (px). */
const ROW = 184
const WAVE = [0, 12, 3, 14, 6]

/** Les missions d'un monde, posées sur la route de Bip : dans le jeu (« Missions ») et sur la carte de la galaxie. */
export function MissionRoute({ levels, stars, isOpen, current, onPick }: Props) {
  const { t } = useTrans()
  const { user } = useAuth()
  const cols = useMedia('(max-width: 560px)') ? 3 : 5
  // Bip se tient au-dessus de la mission en cours : il lui faut de la place sur la première rangée
  const top = current >= 0 && current < cols ? 70 : 38
  // La route fait des allers-retours : une rangée vers la droite, la suivante vers la gauche
  const at = (i: number) => {
    const row = Math.floor(i / cols)
    const col = row % 2 ? cols - 1 - (i % cols) : i % cols
    return { row, x: ((col + 0.5) / cols) * 100, y: row * ROW + top + WAVE[i % WAVE.length] }
  }
  const height = Math.ceil(levels.length / cols) * ROW + top - 50
  return (
    <div className="route" style={{ height }}>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
        {levels.slice(1).map((l, k) => {
          const a = at(k)
          const b = at(k + 1)
          const out = a.x + (a.x > 50 ? 1 : -1) * (54 / cols)
          const d = a.row === b.row
            ? `M${a.x} ${a.y} C${(a.x + b.x) / 2} ${a.y} ${(a.x + b.x) / 2} ${b.y} ${b.x} ${b.y}`
            : `M${a.x} ${a.y} C${out} ${a.y} ${out} ${b.y} ${b.x} ${b.y}`
          return <path key={l.slug} className={isOpen(k + 1) ? 'on' : ''} d={d} />
        })}
      </svg>
      <ol>
        {levels.map((l, i) => {
          const ok = isOpen(i)
          const s = stars[l.slug] ?? 0
          const { x, y } = at(i)
          return (
            <li key={l.slug} style={{ left: `${x}%`, top: y - 30, width: `${100 / cols}%`, '--c': l.content.color, '--i': i } as CSSProperties}>
              <button
                className={`tap route-node${i === current ? ' on' : ''}${s ? ' done' : ''}`}
                disabled={!ok}
                onClick={() => onPick(i)}
                aria-current={i === current ? 'step' : undefined}
              >
                {i === current && <BipAvatar avatar={user?.avatar ?? 'lime'} size={42} className="route-bip" />}
                <span className="route-dot">{ok ? Number(l.content.num) : <LockIcon size={20} color="#8F87CC" />}</span>
                {ok && <span className="route-stars"><Stars count={s} size={16} /></span>}
                <b className={ok ? '' : 'sr-only'}>{ok ? l.content.name : t('picker.locked')}</b>
                <small>{l.content.concept}</small>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
