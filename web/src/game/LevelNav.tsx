import type { Level } from '../api/types'
import { LockIcon, Stars } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'

interface Props {
  levels: Level[]
  current: number
  stars: Record<string, number>
  isOpen: (index: number) => boolean
  onSelect: (index: number) => void
}

/** Barre des niveaux (ordinateur). Au-delà de 5 niveaux, version compacte : numéro + étoiles. */
export function LevelNav({ levels, current, stars, isOpen, onSelect }: Props) {
  const { t } = useTrans()
  const compact = levels.length > 5
  return (
    <nav className={`levels${compact ? ' compact' : ''}`} aria-label={t('game.levelsNav')}>
      {levels.map((l, i) => {
        const s = stars[l.slug] ?? 0
        const on = i === current
        const unlocked = isOpen(i)
        const numBg = on ? '#B6F36B' : s ? '#5B50C9' : '#221E52'
        return (
          <span key={l.slug} style={{ display: 'contents' }}>
            {i > 0 && <span className="lvl-line" aria-hidden="true" style={{ background: stars[levels[i - 1].slug] ? '#B6F36B' : '#2C2866' }} />}
            <button
              className={`hov lvl-btn${on ? ' on' : ''}`}
              onClick={() => onSelect(i)}
              disabled={!unlocked}
              aria-current={on ? 'step' : undefined}
              aria-label={compact ? t('mobile.levelAria', { num: Number(l.content.num), concept: l.content.name, count: s }) : undefined}
              title={unlocked ? (compact ? l.content.name : undefined) : t('game.lockedLevel')}
            >
              <span className="lvl-num" style={{ background: numBg, color: on ? '#14240A' : '#F3F1FF' }}>
                {unlocked ? (compact ? Number(l.content.num) : l.content.num) : <LockIcon />}
              </span>
              <span className="lvl-info">
                {!compact && <span className="lvl-concept">{l.content.concept}</span>}
                <span className="lvl-stars"><Stars count={s} /></span>
              </span>
            </button>
          </span>
        )
      })}
    </nav>
  )
}
