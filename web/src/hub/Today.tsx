import { useState, type ReactNode } from 'react'
import { useTrans } from '../i18n/useTrans'
import type { Progression } from '../api/types'
import { useDaily } from './useProfile'
import { goTo, type Screen } from './useScreen'

const MODES: { id: Screen; flag: string; icon: ReactNode }[] = [
  { id: 'daily', flag: 'daily', icon: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17M9 15l2.2 2.2L15.5 13" /></> },
  { id: 'infinite', flag: 'infinite', icon: <path d="M12 12c-2-2.7-3.6-4-5.6-4a4 4 0 0 0 0 8c2 0 3.6-1.3 5.6-4s3.6-4 5.6-4a4 4 0 0 1 0 8c-2 0-3.6-1.3-5.6-4z" /> },
  { id: 'arena', flag: 'arena', icon: <path d="M4 4l11.5 11.5M20 4L8.5 15.5M13 18l5-5M11 18l-5-5M17 17l3 3M7 17l-3 3" /> },
  { id: 'creator', flag: 'creator', icon: <path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5" /> },
  { id: 'lab', flag: 'lab', icon: <path d="M9 3h6M10 3v6l-5 8.5A2.3 2.3 0 0 0 7 21h10a2.3 2.3 0 0 0 2-3.5L14 9V3M7.5 15h9" /> },
  { id: 'ship', flag: 'home', icon: <><path d="M12 2.5c3.5 2.5 5 6 5 9.5l-1.5 5h-7L7 12c0-3.5 1.5-7 5-9.5z" /><circle cx="12" cy="10" r="1.8" /><path d="M7 12.5L4 16v3l4-2M17 12.5l3 3.5v3l-4-2M12 19.5V22" /></> },
]

/** Les modes de jeu : une icône et un mot chacun. La pastille compte les défis du jour restants. */
export function HomeModes({ features }: { features: Record<string, boolean> | undefined }) {
  const { t } = useTrans()
  const { data } = useDaily()
  const left = data?.challenges.filter((c) => !c.done).length ?? 0
  return (
    <nav className="mode-grid" aria-label={t('hub.modes')}>
      {MODES.filter((m) => features?.[m.flag]).map((m) => (
        <button key={m.id} className={`tap mode m-${m.id}`} title={m.id === 'daily' ? undefined : t(`${m.id}.homeText`)} onClick={() => goTo(m.id)}>
          <span className="mode-ico">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{m.icon}</svg>
            {m.id === 'daily' && left > 0 && <i className="mode-dot" role="img" aria-label={t('daily.left', { count: left })}>{left}</i>}
          </span>
          <b>{t(`${m.id}.short`)}</b>
        </button>
      ))}
    </nav>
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
