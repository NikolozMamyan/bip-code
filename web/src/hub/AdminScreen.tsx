import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api/client'
import type { AdminStats, FunnelCounts, VisitorStatus } from '../api/types'
import { useTrans } from '../i18n/useTrans'
import { AdminAlerts } from './AdminAlerts'
import { AdminGame } from './AdminGame'
import { AdminMissions } from './AdminMissions'
import { AdminNews } from './AdminNews'
import { HubTop } from './HubTop'
import { Tabs } from './ui'
import { useTab } from './useTab'

const PERIODS = [7, 30, 90, 0]
const SHARE = ['tiktok', 'instagram', 'facebook', 'youtube', 'x', 'linkedin']
const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)} %` : '–')

/** Audience (admins) : visiteurs par source et ce qu'ils deviennent — prospect → joueur → inscrit. */
export function AdminScreen() {
  const { t, locale } = useTrans()
  const [tab, setTab] = useTab<'audience' | 'game' | 'missions' | 'mails'>('admin', 'audience')
  const [days, setDays] = useState(30)
  const [filter, setFilter] = useState<VisitorStatus | 'all' | 'excluded'>('all')
  const [copied, setCopied] = useState('')
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ['admin-stats', days],
    queryFn: () => api<AdminStats>(`/admin/stats?days=${days}`),
    refetchInterval: tab === 'audience' && 60_000,
  })
  const queryClient = useQueryClient()
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: ['admin-stats'] })
  const mark = useMutation({ mutationFn: (v: { id: number; mark: 'me' | 'hidden' | null }) => api(`/admin/visits/${v.id}`, { method: 'PATCH', body: { mark: v.mark } }), onSuccess })
  const sweep = useMutation({ mutationFn: () => api('/admin/visits/bots', { method: 'POST' }), onSuccess })
  const busy = mark.isPending || sweep.isPending

  const when = (d: string) => new Date(d).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const copy = (source: string) => {
    const link = `${window.location.origin}/?utm_source=${source}`
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(source)
      setTimeout(() => setCopied(''), 1500)
    }).catch(() => {})
  }
  const steps = (c: FunnelCounts) => [
    { key: 'visitors', n: c.visitors, of: 0 },
    { key: 'players', n: c.players, of: c.visitors },
    { key: 'played', n: c.played, of: c.visitors },
    { key: 'registered', n: c.registered, of: c.visitors },
  ]
  const max = Math.max(1, ...(data?.daily.map((d) => d.visitors) ?? []))
  const visitors = data?.visitors.filter((v) => {
    const excluded = v.state === 'bot' || v.state === 'hidden'
    return filter === 'excluded' ? excluded : !excluded && (filter === 'all' || v.status === filter)
  }) ?? []

  return (
    <div className="hub admin">
      <HubTop title={t('admin.title')}>
        <button className="tap hub-refresh" onClick={() => refetch()} aria-label={t('hub.refresh')} disabled={isFetching}>
          <svg className={isFetching ? 'spin' : ''} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
        </button>
      </HubTop>
      <div className="hub-scroll">
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'audience', icon: 'chart', label: t('admin.tabAudience') }, { id: 'game', icon: 'flag', label: t('admin.tabGame') }, { id: 'missions', icon: 'maps', label: t('admin.tabMissions') }, { id: 'mails', icon: 'mail', label: t('mailAdmin.tab') }]} />
        {tab !== 'mails' && (
          <div className="adm-chips" role="group" aria-label={t('admin.period')}>
            {PERIODS.map((d) => (
              <button key={d} className={`tap adm-chip${d === days ? ' on' : ''}`} onClick={() => setDays(d)}>
                {d ? t('admin.days', { n: d }) : t('admin.allTime')}
              </button>
            ))}
          </div>
        )}

        {isError && <div className="screen-center"><button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button></div>}
        {!data && !isError && <div className="screen-center"><span className="loader" role="img" aria-label={t('common.loading')} /></div>}

        {tab === 'game' && <AdminGame days={days} />}
        {tab === 'missions' && <AdminMissions days={days} />}
        {tab === 'mails' && <><AdminAlerts /><AdminNews /></>}
        {tab === 'audience' && data && (
          <>
            <div className="adm-funnel">
              {steps(data.totals).map((s) => (
                <div key={s.key} className={`adm-step adm-${s.key}`}>
                  <b>{s.n}</b>
                  <span>{t(`admin.step.${s.key}`)}</span>
                  {s.of > 0 && <em>{pct(s.n, s.of)}</em>}
                </div>
              ))}
            </div>

            <section className="adm-card">
              <h2>{t('admin.daily')}</h2>
              {data.daily.length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
                <div className="adm-chart">
                  {data.daily.map((d) => (
                    <div key={d.day} className="adm-day" title={`${d.day} · ${d.visitors} / ${d.players} / ${d.registered}`}>
                      <div className="adm-bar" style={{ height: `${(d.visitors / max) * 100}%` }}>
                        <i className="adm-bar-players" style={{ height: `${d.visitors ? (d.players / d.visitors) * 100 : 0}%` }} />
                        <i className="adm-bar-registered" style={{ height: `${d.visitors ? (d.registered / d.visitors) * 100 : 0}%` }} />
                      </div>
                      <span>{d.day.slice(8, 10)}/{d.day.slice(5, 7)}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="adm-legend"><i className="l-v" />{t('admin.step.visitors')} <i className="l-p" />{t('admin.step.players')} <i className="l-r" />{t('admin.step.registered')}</p>
            </section>

            <section className="adm-card">
              <h2>{t('admin.sources')}</h2>
              {data.sources.length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr><th>{t('admin.col.source')}</th><th>{t('admin.step.visitors')}</th><th>{t('admin.step.players')}</th><th>{t('admin.step.played')}</th><th>{t('admin.step.registered')}</th></tr>
                    </thead>
                    <tbody>
                      {data.sources.map((s) => (
                        <tr key={s.source}>
                          <td><span className="adm-src">{s.source}</span></td>
                          <td>{s.visitors}</td>
                          <td>{s.players} <small>{pct(s.players, s.visitors)}</small></td>
                          <td>{s.played} <small>{pct(s.played, s.visitors)}</small></td>
                          <td>{s.registered} <small>{pct(s.registered, s.visitors)}</small></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="adm-card">
              <h2>{t('admin.links')}</h2>
              <p className="adm-hint">{t('admin.linksHint')}</p>
              <div className="adm-links">
                {SHARE.map((s) => (
                  <button key={s} className="tap adm-link" onClick={() => copy(s)}>
                    <code>?utm_source={s}</code>
                    <span>{copied === s ? t('admin.copied') : t('admin.copy')}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="adm-card">
              <h2>{t('admin.visitors')} <span className="adm-online">{t('admin.onlineCount', { n: data.online })}</span></h2>
              <div className="adm-chips">
                {(['all', 'prospect', 'player', 'registered', 'excluded'] as const).map((f) => (
                  <button key={f} className={`tap adm-chip${f === filter ? ' on' : ''}`} onClick={() => setFilter(f)}>{t(`admin.filter.${f}`)}</button>
                ))}
              </div>
              {filter === 'excluded' && (
                <>
                  <p className="adm-hint">{t('admin.excludedHint')}</p>
                  {data.oldBots > 0 && <div><button className="tap adm-chip" disabled={busy} onClick={() => sweep.mutate()}>{t('admin.sweep', { n: data.oldBots })}</button></div>}
                </>
              )}
              {(mark.isError || sweep.isError) && <p className="adm-hint" role="alert">{t('admin.markError')}</p>}
              {visitors.length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr><th>{t('admin.col.lastSeen')}</th><th>{t('admin.col.arrived')}</th><th>{t('admin.col.source')}</th><th>{t('admin.col.status')}</th><th>{t('admin.col.player')}</th><th>{t('admin.col.levels')}</th><th>{t('admin.col.visits')}</th><th>{t('admin.col.actions')}</th></tr>
                    </thead>
                    <tbody>
                      {visitors.map((v) => (
                        <tr key={v.id} className={v.state ? 'adm-off' : undefined}>
                          <td>{v.online ? <span className="adm-online">{t('admin.online')}</span> : when(v.lastSeenAt)}</td>
                          <td>{when(v.firstSeenAt)}</td>
                          <td>
                            <span className="adm-src">{v.source}</span>
                            {(v.campaign || (v.referrer && v.referrer !== v.source)) && <small className="adm-sub">{v.campaign ?? v.referrer}</small>}
                          </td>
                          <td><span className={`adm-status s-${v.status}`}>{t(`admin.status.${v.status}`)}</span>{v.state && <> <span className={`adm-status s-${v.state}`}>{t(`admin.state.${v.state}`)}</span></>}</td>
                          <td>{v.displayName ?? '–'} <small>{t(`admin.device.${v.device}`)}</small></td>
                          <td>{v.displayName ? <>{v.levels} <small>★ {v.stars}</small></> : '–'}</td>
                          <td>{v.sessions}</td>
                          <td className="adm-actions">
                            {v.state === 'bot' || v.state === 'hidden'
                              ? <button className="tap adm-chip" disabled={busy} onClick={() => mark.mutate({ id: v.id, mark: null })}>{t('admin.restore')}</button>
                              : (
                                <>
                                  {!v.admin && <button className={`tap adm-chip${v.state === 'me' ? ' on' : ''}`} aria-pressed={v.state === 'me'} disabled={busy} onClick={() => mark.mutate({ id: v.id, mark: v.state === 'me' ? null : 'me' })}>{t('admin.itsMe')}</button>}
                                  <button className="tap adm-chip" aria-label={t('admin.remove')} title={t('admin.remove')} disabled={busy} onClick={() => mark.mutate({ id: v.id, mark: 'hidden' })}>✕</button>
                                </>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
