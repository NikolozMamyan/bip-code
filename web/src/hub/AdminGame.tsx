import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { AdminFlags, AdminInsights, Creation } from '../api/types'
import { AdminEvents, AdminSchools } from './AdminExtras'
import { AdminContests } from './Contests'
import { downloadCsv } from './download'
import { useLevelNames } from './useProfile'
import { useTrans } from '../i18n/useTrans'

const DAYS = [1, 3, 7, 14, 30]

const SOURCE_STEPS = ['players', 'won', 'tutorial', 'registered', 'daily', 'world1', 'adventure'] as const

/** Retour des joueurs, missions, modes et interrupteurs. */
export function AdminGame({ days }: { days: number }) {
  const { t, locale } = useTrans()
  const names = useLevelNames()
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: ['admin-insights', days], queryFn: () => api<AdminInsights>(`/admin/insights?days=${days}`) })
  const flags = useQuery({ queryKey: ['admin-flags'], queryFn: () => api<AdminFlags>('/admin/flags') })
  const toggle = useMutation({
    mutationFn: (f: { name: string; enabled: boolean }) => api<AdminFlags>(`/admin/flags/${f.name}`, { method: 'PATCH', body: { enabled: f.enabled } }),
    onSuccess: (d) => {
      client.setQueryData(['admin-flags'], d)
      client.invalidateQueries({ queryKey: ['config'] })
    },
  })
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const describe = (a: AdminFlags['log'][number]) => {
    if (a.action === 'creation') return `${t('admin.creation')} ${a.target} → ${t(`creator.status.${a.detail}`)}`
    if (a.action === 'school' || a.action === 'teacher') return `${t(`admin.log.${a.action}`)} n° ${a.target}${a.detail ? ` · ${a.detail}` : ''}`
    if (a.action === 'contest') return `${t('admin.contest.title')} n° ${a.target} · ${a.detail === 'on' || a.detail === 'off' ? t(a.detail === 'on' ? 'admin.event.save' : 'admin.event.remove') : `${t('contest.winner')} ${a.detail}`}`
    if (a.action === 'guide') return `${t('admin.board.guide')} ${a.target} → ${t(a.detail === 'on' ? 'admin.board.guideOn' : 'admin.board.guideOff')}`
    const name = a.action === 'monthly_event' ? `${t('admin.event.title')} ${a.target}` : t(`admin.flag.${a.target}`)
    return `${name} → ${t(a.detail === 'on' ? 'admin.on' : 'admin.off')}`
  }
  const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)} %` : '')
  const rate = (c: { eligible: number; returned: number }) => (c.eligible ? `${Math.round((c.returned / c.eligible) * 100)} %` : null)

  return (
    <>
      {data && (
        <>
          <section className="adm-card">
            <h2>{t('admin.retention')} <button className="link-btn" onClick={() => downloadCsv('retention', [['semaine', 'arrivees', ...DAYS.flatMap((n) => [`j${n}_eligibles`, `j${n}_revenus`])], ...data.retention.map((c) => [c.week, c.size, ...DAYS.flatMap((n) => [c.days[n].eligible, c.days[n].returned])])])}>CSV</button></h2>
            <p className="adm-hint">{t('admin.retentionHint')}</p>
            {data.retention.length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
              <div className="adm-table-wrap" role="region" tabIndex={0} aria-label={t('admin.retention')}>
                <table className="adm-table">
                  <thead><tr><th>{t('admin.col.week')}</th><th>{t('admin.step.players')}</th>{DAYS.map((n) => <th key={n}>{t('admin.dayN', { n })}</th>)}</tr></thead>
                  <tbody>
                    {data.retention.map((c) => (
                      <tr key={c.week}>
                        <td>{day(c.week)}</td><td>{c.size}</td>
                        {DAYS.map((n) => {
                          const r = rate(c.days[n])
                          return <td key={n}>{r ? <>{r} <small>{c.days[n].returned}/{c.days[n].eligible}</small></> : <small>{t('admin.tooEarly')}</small>}</td>
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="adm-card">
            <h2>{t('admin.funnel')} <button className="link-btn" onClick={() => downloadCsv('sources', [['source', 'visiteurs', 'joueurs', 'une_reussite', 'tutoriel_fini', 'inscrits', 'defi_du_jour', 'premier_monde_fini', 'aventure_finie', 'arrives_depuis_7j', 'revenus_apres_7j'], ...data.sources.map((s) => [s.source, s.visitors, ...SOURCE_STEPS.map((k) => s[k]), s.eligible7, s.back7])])}>CSV</button></h2>
            <p className="adm-hint">{t('admin.funnelHint')}</p>
            {data.sources.length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
              <div className="adm-table-wrap" role="region" tabIndex={0} aria-label={t('admin.funnel')}>
                <table className="adm-table">
                  <thead><tr><th>{t('admin.col.source')}</th><th>{t('admin.step.visitors')}</th>{SOURCE_STEPS.map((k) => <th key={k}>{t(`admin.funnelStep.${k}`)}</th>)}<th>{t('admin.funnelStep.back7')}</th></tr></thead>
                  <tbody>
                    {data.sources.map((s) => (
                      <tr key={s.source}>
                        <td><span className="adm-src">{s.source}</span></td><td>{s.visitors}</td>
                        {SOURCE_STEPS.map((k) => <td key={k}>{s[k]} <small>{share(s[k], s.visitors)}</small></td>)}
                        <td>{s.eligible7 ? <>{s.back7} <small>{share(s.back7, s.eligible7)}</small></> : <small>{t('admin.tooEarly')}</small>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="adm-card">
            <h2>{t('admin.modes')} <button className="link-btn" onClick={() => downloadCsv('modes', [['mode', 'ont_ouvert', 'ont_reussi', 'reussites', 'reussi_plusieurs_jours', 'inscrits'], ...data.modes.map((m) => [m.mode, m.opened, m.players, m.wins, m.again, m.registered])])}>CSV</button></h2>
            <p className="adm-hint">{t('admin.modesHint')}</p>
            {data.modes.length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
              <div className="adm-table-wrap" role="region" tabIndex={0} aria-label={t('admin.modes')}>
                <table className="adm-table">
                  <thead><tr><th>{t('admin.col.mode')}</th><th>{t('admin.modeStep.opened')}</th><th>{t('admin.modeStep.players')}</th><th>{t('admin.modeStep.again')}</th><th>{t('admin.modeStep.registered')}</th><th>{t('admin.col.wins')}</th></tr></thead>
                  <tbody>{data.modes.map((m) => <tr key={m.mode}><td>{t(`xp.${m.mode}`)}</td><td>{m.opened || '–'}</td><td>{m.players} <small>{m.opened >= m.players && share(m.players, m.opened)}</small></td><td>{m.again} <small>{share(m.again, m.players)}</small></td><td>{m.registered} <small>{share(m.registered, m.players)}</small></td><td>{m.wins}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </section>

          <section className="adm-card">
            <h2>{t('admin.missions')} <button className="link-btn" onClick={() => downloadCsv('missions', [['mode', 'mission', 'ouvertures', 'reussites', 'echecs', 'indices', 'abandons'], ...data.missions.map((m) => [m.mode, m.ref, m.started, m.completed, m.fails, m.hints, m.abandoned])])}>CSV</button></h2>
            <p className="adm-hint">{data.trackedSince ? t('admin.trackedSince', { date: day(data.trackedSince) }) : t('admin.notTracked')}</p>
            {data.missions.length > 0 && (
              <div className="adm-table-wrap" role="region" tabIndex={0} aria-label={t('admin.missions')}>
                <table className="adm-table">
                  <thead><tr><th>{t('admin.col.mission')}</th><th>{t('admin.col.started')}</th><th>{t('admin.col.completed')}</th><th>{t('admin.col.fails')}</th><th>{t('admin.col.hints')}</th><th>{t('admin.col.abandoned')}</th></tr></thead>
                  <tbody>
                    {data.missions.map((m) => (
                      <tr key={`${m.mode}${m.ref}`}><td>{names[m.ref] ?? `${t(`xp.${m.mode}`)} ${m.ref}`}</td><td>{m.started}</td><td>{m.completed}</td><td>{m.fails}</td><td>{m.hints}</td><td>{m.abandoned}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.failures.length > 0 && <p className="adm-hint">{t('admin.failures')} : {data.failures.map((f) => `${f.reason} (${f.total})`).join(', ')}</p>}
          </section>
        </>
      )}

      <Moderation />
      <AdminContests />
      <AdminEvents />
      <AdminSchools />
      {data && <section className="adm-card"><h2>{t('admin.flag.founder_interest')}</h2><p>{t('admin.founderCount', { count: data.founderInterest })}</p></section>}

      {flags.data && (
        <section className="adm-card">
          <h2>{t('admin.flags')}</h2>
          <p className="adm-hint">{t('admin.flagsHint')}</p>
          <div className="adm-chips">
            {flags.data.flags.filter((f) => f.ready).map((f) => (
              <button key={f.name} role="switch" aria-checked={f.enabled} className={`tap adm-chip${f.enabled ? ' on' : ''}`} disabled={toggle.isPending} onClick={() => toggle.mutate({ name: f.name, enabled: !f.enabled })}>
                {t(`admin.flag.${f.name}`)} · {t(f.enabled ? 'admin.on' : 'admin.off')}
              </button>
            ))}
          </div>
          {toggle.isError && <p className="form-error">{toggle.error.message}</p>}
          {flags.data.log.length > 0 && (
            <ul className="v2-list adm-log">
              {flags.data.log.map((a, i) => <li key={i}>{new Date(a.at).toLocaleString(locale)} · {a.admin ?? '–'} · {describe(a)}</li>)}
            </ul>
          )}
        </section>
      )}
    </>
  )
}

/** Créations proposées à la bibliothèque ou signalées : rien n'est public sans passer par ici. */
function Moderation() {
  const { t } = useTrans()
  const client = useQueryClient()
  const queue = useQuery({ queryKey: ['admin-creations'], queryFn: () => api<{ creations: Creation[] }>('/admin/creations') })
  const decide = useMutation({
    mutationFn: (v: { code: string; status: string }) => api<{ creations: Creation[] }>(`/admin/creations/${v.code}`, { method: 'PATCH', body: { status: v.status } }),
    onSuccess: (d) => {
      client.setQueryData(['admin-creations'], d)
      client.invalidateQueries({ queryKey: ['admin-flags'] })
      client.invalidateQueries({ queryKey: ['creations'] })
    },
  })
  if (!queue.data) return null
  return (
    <section className="adm-card">
      <h2>{t('admin.moderation')}</h2>
      {queue.data.creations.length === 0 && <p className="adm-empty">{t('admin.moderationEmpty')}</p>}
      {queue.data.creations.map((c) => (
        <div key={c.code} className="creation">
          <div><b>{c.name}</b><span>{c.author ?? '–'} · {t(`creator.status.${c.status}`)}{c.reports > 0 && ` · ${t('admin.reports', { count: c.reports })}`}</span></div>
          <div className="v2-row">
            <a className="link-btn" href={`#puzzle/${c.code}`}>{t('arena.play')}</a>
            {(['public', 'private', 'hidden'] as const).map((s) => <button key={s} className="tap adm-chip" disabled={decide.isPending} onClick={() => decide.mutate({ code: c.code, status: s })}>{t(`admin.decide.${s}`)}</button>)}
          </div>
        </div>
      ))}
      {decide.isError && <p className="form-error">{decide.error.message}</p>}
    </section>
  )
}
