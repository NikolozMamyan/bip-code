import { useQuery } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { DailyChallenge, PuzzleRanking } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Stars } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { useDaily } from './useProfile'
import { goTo } from './useScreen'

/** Défi du jour : trois paliers, le même pour tous, avec classement du jour et archives. */
export function DailyScreen() {
  const { t, locale } = useTrans()
  const { data, isError, error, refetch } = useDaily()
  const [ranked, setRanked] = useState<string | null>(null)
  const [archive, setArchive] = useState(false)
  const date = (day: string, long = false) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' })
  const shown = ranked ?? data?.challenges.find((c) => c.done)?.code ?? data?.challenges[0].code

  return (
    <div className="hub daily">
      <HubTop title={t('daily.title')} />
      <div className="hub-scroll">
        {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => refetch()}>{t('common.retry')}</button></p>}
        {!data && !isError && <span className="loader" aria-label={t('common.loading')} />}
        {data && (
          <>
            <p className="certs-intro">{date(data.day, true)} · {t('daily.intro')}</p>
            <div className="v2-grid">
              {data.challenges.map((c) => <Challenge key={c.code} c={c} />)}
            </div>
            <section className="v2-panel">
              <h2>{t('daily.ranking')}</h2>
              <div className="adm-chips">
                {data.challenges.map((c) => (
                  <button key={c.code} className={`tap adm-chip${shown === c.code ? ' on' : ''}`} aria-pressed={shown === c.code} onClick={() => setRanked(c.code)}>{t(`daily.tiers.${c.tier}`)}</button>
                ))}
              </div>
              <p>{t('daily.rankingRule')}</p>
              {shown && <Ranking code={shown} />}
            </section>
            <section className="v2-panel">
              <h2>{t('daily.archive')}</h2>
              <p>{t('daily.archiveHint')}</p>
              {archive ? <Archive date={date} /> : <button className="hov btn-sec" onClick={() => setArchive(true)}>{t('daily.archiveOpen')}</button>}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

function Challenge({ c }: { c: DailyChallenge }) {
  const { t } = useTrans()
  return (
    <button className="tap v2-card" style={{ '--c': c.color } as CSSProperties} onClick={() => goTo('puzzle', c.code)}>
      <em>{t(`daily.tiers.${c.tier}`)}</em>
      <b>{c.name}</b>
      <span>{c.concept}</span>
      {c.done ? <span className="v2-done"><Stars count={c.done.stars} size={15} /> {t('overlay.blocks', { count: c.done.blocks })}</span> : <span className="v2-reward">+{c.reward} XP</span>}
      {!!c.players && <small>{t('daily.players', { count: c.players })}</small>}
    </button>
  )
}

function Ranking({ code }: { code: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const { data, isError } = useQuery({ queryKey: ['ranking', code, user?.id], queryFn: () => api<PuzzleRanking>(`/puzzles/${code}/ranking`) })
  if (isError) return <p>{t('common.genericError')}</p>
  if (!data) return <span className="loader" aria-label={t('common.loading')} />
  if (!data.entries.length) return <p>{t('daily.rankingEmpty')}</p>
  const outside = data.me && !data.entries.some((e) => e.me)
  return (
    <ol className="lb">
      {data.entries.map((e, i) => (
        <li key={i} className={`lb-row${e.me ? ' me' : ''}`}>
          <span className="lb-rank">{e.rank}</span>
          <span className="lb-av"><BipAvatar avatar={e.avatar} size={32} /></span>
          <span className="lb-who"><b>{e.me ? t('hub.you', { name: e.displayName }) : e.displayName}</b><span>{t('daily.actions', { count: e.cost })}</span></span>
          <span className="lb-stars">{t('overlay.blocks', { count: e.blocks })}</span>
        </li>
      ))}
      {outside && <li className="lb-me"><span className="lb-rank">{data.me!.rank}</span><span className="lb-who"><b>{t('hub.yourRank')}</b></span><span className="lb-stars">{t('overlay.blocks', { count: data.me!.blocks })}</span></li>}
    </ol>
  )
}

function Archive({ date }: { date: (day: string) => string }) {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const { data } = useQuery({ queryKey: ['daily', 'archive', user?.id, locale], queryFn: () => api<{ challenges: DailyChallenge[] }>('/daily/archive') })
  if (!data) return <span className="loader" aria-label={t('common.loading')} />
  if (!data.challenges.length) return <p>{t('daily.archiveEmpty')}</p>
  return (
    <ul className="v2-list">
      {data.challenges.map((c) => (
        <li key={c.code}>
          <button className="tap" onClick={() => goTo('puzzle', c.code)}>
            <span>{date(c.day)}</span><b>{c.name}</b><span>{t(`daily.tiers.${c.tier}`)}</span>
            {c.done ? <Stars count={c.done.stars} size={13} /> : <span className="v2-reward">{t('daily.toPlay')}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}
