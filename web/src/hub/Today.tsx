import { useState } from 'react'
import { useTrans } from '../i18n/useTrans'
import type { Progression } from '../api/types'
import { useDaily } from './useProfile'
import { goTo } from './useScreen'

/** Carte du défi du jour : les trois paliers et ce qui reste à faire. */
export function DailyCard() {
  const { t } = useTrans()
  const { data } = useDaily()
  if (!data) return null
  const left = data.challenges.filter((c) => !c.done)
  return (
    <button className="tap v2-card home-daily" onClick={() => goTo('daily')}>
      <em>{t('daily.title')}</em>
      <b>{left.length ? t('daily.left', { count: left.length }) : t('daily.allDone')}</b>
      <span className="home-tiers">
        {data.challenges.map((c) => <i key={c.code} className={c.done ? 'on' : ''}>{t(`daily.tiers.${c.tier}`)}</i>)}
      </span>
      {left.length > 0 && <span className="v2-reward">+{left.reduce((n, c) => n + (c.reward ?? 0), 0)} XP</span>}
    </button>
  )
}

/** La semaine du joueur : jours pratiqués (objectif 5 sur 7, deux jours de repos permis) et expédition en cours. */
export function WeekCard({ p }: { p: Progression }) {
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
    <section className="v2-card home-week">
      <em>{t('week.title')}</em>
      <b>{p.streak.current ? t('week.streak', { count: p.streak.current }) : t('week.start')}</b>
      <span className="home-days">
        {days.map((d) => {
          const on = p.streak.days.includes(d.iso)
          return <i key={d.iso} className={on ? 'on' : ''} role="img" aria-label={`${d.name} : ${t(on ? 'week.played' : 'week.notPlayed')}`}>{d.label}</i>
        })}
      </span>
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
    </section>
  )
}
