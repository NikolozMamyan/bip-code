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
import { Empty, Tabs } from './ui'
import { useTab } from './useTab'

/** Défi du jour : trois paliers, le même pour tous, avec classement du jour et archives. */
export function DailyScreen() {
  const { t, locale } = useTrans()
  const { data, isError, error, refetch } = useDaily()
  const [ranked, setRanked] = useState<string | null>(null)
  const [tab, setTab] = useTab<'today' | 'rank' | 'past'>('daily', 'today')
  const date = (day: string, long = false) => new Date(`${day}T12:00:00`).toLocaleDateString(locale, long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' })
  const shown = ranked ?? data?.challenges.find((c) => c.done)?.code ?? data?.challenges[0].code

  return (
    <div className="hub daily">
      <HubTop title={t('daily.title')} info={t(tab === 'rank' ? 'daily.rankingRule' : tab === 'past' ? 'daily.archiveHint' : 'daily.info')} />
      <div className="hub-scroll">
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'today', icon: 'daily', label: t('daily.today') }, { id: 'rank', icon: 'trophy', label: t('daily.rank') }, { id: 'past', icon: 'history', label: t('daily.archive') }]} />
        {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => refetch()}>{t('common.retry')}</button></p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data && (
          <>
            {tab === 'today' && (
              <>
                <p className="ui-date">{date(data.day, true)}</p>
                <div className="ui-rows">{data.challenges.map((c) => <Challenge key={c.code} c={c} />)}</div>
              </>
            )}
            {tab === 'rank' && (
              <>
                <div className="adm-chips ui-center">
                  {data.challenges.map((c) => (
                    <button key={c.code} className={`tap adm-chip${shown === c.code ? ' on' : ''}`} aria-pressed={shown === c.code} onClick={() => setRanked(c.code)}>{t(`daily.tiers.${c.tier}`)}</button>
                  ))}
                </div>
                {shown && <Ranking code={shown} />}
              </>
            )}
            {tab === 'past' && <Archive date={date} />}
          </>
        )}
      </div>
    </div>
  )
}

function Challenge({ c }: { c: DailyChallenge }) {
  const { t } = useTrans()
  return (
    <button className="tap ui-row" style={{ '--c': c.color } as CSSProperties} onClick={() => goTo('puzzle', c.code)}>
      <Tier tier={c.tier} />
      <span className="ui-row-text"><b>{c.name}</b><small>{t(`daily.tiers.${c.tier}`)}</small></span>
      {c.done ? <span className="ui-stars" role="img" aria-label={`${c.done.stars}/3`}><Stars count={c.done.stars} size={18} /></span> : <span className="v2-reward">+{c.reward} XP</span>}
    </button>
  )
}

const TIERS = ['beginner', 'intermediate', 'advanced']

/** Difficulté en une, deux ou trois barres. */
function Tier({ tier }: { tier: string }) {
  return <span className="ui-ico tier" aria-hidden="true">{TIERS.map((k, i) => <i key={k} className={i <= TIERS.indexOf(tier) ? 'on' : ''} />)}</span>
}

function Ranking({ code }: { code: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const { data, isError } = useQuery({ queryKey: ['ranking', code, user?.id], queryFn: () => api<PuzzleRanking>(`/puzzles/${code}/ranking`) })
  if (isError) return <p>{t('common.genericError')}</p>
  if (!data) return <span className="loader" role="img" aria-label={t('common.loading')} />
  if (!data.entries.length) return <Empty icon="trophy" text={t('daily.rankingEmpty')} />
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
  if (!data) return <span className="loader" role="img" aria-label={t('common.loading')} />
  if (!data.challenges.length) return <Empty icon="history" text={t('daily.archiveEmpty')} />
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
