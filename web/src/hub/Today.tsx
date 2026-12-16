import { useState } from 'react'
import { useTrans } from '../i18n/useTrans'
import type { Progression } from '../api/types'
import { useDaily, useReview } from './useProfile'
import { goTo, type Screen } from './useScreen'
import { play } from '../game/sfx'
import { Icon } from './ui'

const MODES = [['daily', 'daily'], ['infinite', 'infinite'], ['arena', 'arena'], ['creator', 'creator'], ['lab', 'lab'], ['ship', 'home'], ['review', 'review']] as const

/** Les modes de jeu : une icône et un mot chacun. La pastille compte ce qui attend : défis du jour, missions à revoir.
 * @param missing missions encore à réussir avant l'ouverture des modes ; au-dessus de 0, ils sont montrés sous cadenas */
export function HomeModes({ features, missing }: { features: Record<string, boolean> | undefined; missing: number }) {
  const { t } = useTrans()
  const locked = missing > 0
  const { data } = useDaily(!locked)
  const { data: review } = useReview(!locked && !!features?.review)
  const waiting: Record<string, number> = { daily: data?.challenges.filter((c) => !c.done).length ?? 0, review: review?.items.length ?? 0 }
  const open = (id: Screen) => (locked ? play('locked') : goTo(id))
  return (
    <>
    {locked && <p className="modes-locked" id="modes-locked"><Icon name="lock" size={18} />{t('hub.modesLocked', { count: missing })}</p>}
    <nav className={`mode-grid${locked ? ' locked' : ''}`} aria-label={t('hub.modes')} aria-describedby={locked ? 'modes-locked' : undefined}>
      <button className="tap mode m-map" title={t('map.homeText')} aria-disabled={locked} onClick={() => open('map')}>
        <span className="mode-ico"><Icon name="galaxy" size={30} /></span><b>{t('map.short')}</b>
      </button>
      {MODES.filter(([, flag]) => features?.[flag]).map(([id]) => (
        <button key={id} className={`tap mode m-${id}`} title={id === 'daily' ? undefined : t(`${id}.homeText`)} aria-disabled={locked} onClick={() => open(id)}>
          <span className="mode-ico">
            <Icon name={id === 'review' ? 'repeat' : id} size={30} />
            {!locked && waiting[id] > 0 && <i className="mode-dot" role="img" aria-label={t(`${id}.left`, { count: waiting[id] })}>{waiting[id]}</i>}
          </span>
          <b>{t(`${id}.short`)}</b>
        </button>
      ))}
    </nav>
    </>
  )
}

/** La semaine du joueur, repliée sur une ligne ; le détail s'ouvre au toucher : jours pratiqués (objectif 5 sur 7, deux jours de repos permis) et expédition en cours. */
export function WeekStrip({ p }: { p: Progression }) {
  const { t, locale } = useTrans()
  const [monday] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    return d
  })
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { iso, label: d.toLocaleDateString(locale, { weekday: 'narrow' }), name: d.toLocaleDateString(locale, { weekday: 'long' }) }
  })
  const e = p.expedition
  return (
    <details className="home-week">
      <summary aria-label={t('week.title')}>
        <span className="home-days">
          {days.map((d) => {
            const on = p.streak.days.includes(d.iso)
            return <i key={d.iso} className={on ? 'on' : ''} role="img" aria-label={`${d.name} : ${t(on ? 'week.played' : 'week.notPlayed')}`}>{d.label}</i>
          })}
        </span>
        {e && <span className="home-week-exp" role="img" aria-label={`${t('week.expedition')} : ${e.objectives.filter((o) => o.current >= o.target).length}/${e.objectives.length}`}>🧭 {e.objectives.filter((o) => o.current >= o.target).length}/{e.objectives.length}</span>}
        <svg className="home-week-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <span>{t('week.goal', { n: p.streak.week, goal: p.streak.goal, rest: p.streak.restLeft })}</span>
      {p.monthly && (
        <div className="home-exp">
          <strong>{t('week.monthly')} · {p.monthly.name}</strong>
          <span>{p.monthly.story}</span>
          <span className={p.monthly.completed ? 'ok' : ''}>
            {t('week.tags.any', { count: p.monthly.target })} <small>{p.monthly.current}/{p.monthly.target}</small>
            <i aria-hidden="true"><u style={{ width: `${(p.monthly.current / p.monthly.target) * 100}%` }} /></i>
          </span>
          <span className="v2-reward">{p.monthly.completed ? t('week.monthlyDone') : `+${p.monthly.reward} XP`}</span>
        </div>
      )}
      {e && (
        <div className="home-exp">
          <strong>{t('week.expedition')} · {e.name}</strong>
          {e.objectives.map((o) => (
            <span key={o.tag} className={o.current >= o.target ? 'ok' : ''}>
              {t(`week.tags.${o.tag}`, { count: o.target })} <small>{o.current}/{o.target}</small>
              <i aria-hidden="true"><u style={{ width: `${(o.current / o.target) * 100}%` }} /></i>
            </span>
          ))}
          <span className="v2-reward">{e.completed ? t('week.expeditionDone') : `+${e.reward} XP`}</span>
        </div>
      )}
    </details>
  )
}
