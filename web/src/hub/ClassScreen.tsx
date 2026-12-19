import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { ClassOverview, ClassReport } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useAdventure } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { downloadCsv } from './download'
import { HubTop } from './HubTop'
import { useLevelNames } from './useProfile'
import { goTo } from './useScreen'
import { Empty } from './ui'

/** Classes : l'élève voit ses missions, l'enseignant·e crée ses classes et suit leur avancement (#class/CODE). */
export function ClassScreen({ code }: { code: string }) {
  return code ? <Report code={code} /> : <Overview />
}

function Overview() {
  const { t } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const names = useLevelNames()
  const key = ['classes', user?.id]
  const { data, isError, error } = useQuery({ queryKey: key, queryFn: () => api<ClassOverview>('/classes') })
  const [join, setJoin] = useState({ code: '', alias: '' })
  const [name, setName] = useState('')
  const change = useMutation({
    mutationFn: (v: { code: string; alias?: string }) => api<ClassOverview>(`/classes/${encodeURIComponent(v.code.trim())}/join`, v.alias === undefined ? { method: 'DELETE' } : { method: 'POST', body: { alias: v.alias } }),
    onSuccess: (d) => {
      client.setQueryData(key, d)
      setJoin({ code: '', alias: '' })
    },
  })
  const create = useMutation({
    mutationFn: (school: number) => api<ClassReport>('/classes', { method: 'POST', body: { school, name } }),
    onSuccess: (c) => {
      client.invalidateQueries({ queryKey: ['classes'] })
      goTo('class', c.code)
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    change.mutate(join)
  }
  return (
    <div className="hub classes">
      <HubTop title={t('class.title')} info={t('class.joinHint')} />
      <div className="hub-scroll">
        {isError && <p className="form-error">{error.message}</p>}
        {data?.schools.map((s) => (
          <section key={s.id} className="v2-panel">
            <h2>{s.name}</h2>
            <p>{t('class.seats', { used: s.used, seats: s.seats })}{!s.open && ` · ${t('class.ended')}`}</p>
            {data.teaching.length > 0 && (
              <ul className="v2-list">
                {data.teaching.filter((c) => c.school === s.name).map((c) => <li key={c.code}><button className="tap" onClick={() => goTo('class', c.code)}><b>{c.name}</b><span>{t('class.students', { count: c.students })}</span></button></li>)}
              </ul>
            )}
            {s.open && (
              <div className="v2-row">
                <input className="v2-input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('class.name')} aria-label={t('class.name')} />
                <button className="hov btn-sec" disabled={name.trim().length < 2 || create.isPending} onClick={() => create.mutate(s.id)}>{t('class.create')}</button>
              </div>
            )}
            {create.isError && <p className="form-error" role="alert">{create.error.message}</p>}
          </section>
        ))}
        {data?.learning.map((c) => (
          <section key={c.code} className="v2-panel">
            <h2>{c.name}</h2>
            <p>{t('class.youAre', { alias: c.alias })}</p>
            {c.assignments.length === 0 ? <p>{t('class.noAssignment')}</p> : (
              <ul className="class-tasks">{c.assignments.map((a) => <li key={a.level}><b>{names[a.level] ?? a.level}</b> <span>{a.stars === null ? t('class.todo') : '★'.repeat(a.stars) + '☆'.repeat(3 - a.stars)}</span></li>)}</ul>
            )}
            <div className="v2-row">
              <button className="hov btn-primary" onClick={() => goTo('play')}>{t('arena.play')}</button>
              <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate({ code: c.code })}>{t('class.leave')}</button>
            </div>
          </section>
        ))}
        {!isError && <form className="v2-panel" onSubmit={submit}>
          <h2>{t('class.join')}</h2>
          <label className="v2-field">{t('class.code')}<input className="v2-input mono" value={join.code} required maxLength={8} onChange={(e) => setJoin({ ...join, code: e.target.value.toUpperCase() })} autoComplete="off" /></label>
          <label className="v2-field">{t('class.alias')}<input className="v2-input" value={join.alias} required minLength={2} maxLength={30} onChange={(e) => setJoin({ ...join, alias: e.target.value })} autoComplete="off" /></label>
          <button className="hov btn-primary" disabled={change.isPending}>{t('class.joinButton')}</button>
          {change.isError && <p className="form-error" role="alert">{change.error.message}</p>}
        </form>}
      </div>
    </div>
  )
}

function Report({ code }: { code: string }) {
  const { t, locale } = useTrans()
  const client = useQueryClient()
  const names = useLevelNames()
  const { allLevels } = useAdventure()
  const key = ['class', code]
  const { data, isError, error } = useQuery({ queryKey: key, queryFn: () => api<ClassReport>(`/classes/${encodeURIComponent(code)}`) })
  const save = useMutation({
    mutationFn: (v: { assignments: string[] } | { remove: number } | { colleague: string }) =>
      'colleague' in v ? api<ClassReport>(`/classes/${code}/teachers`, { method: 'POST', body: { code: v.colleague } }) : 'remove' in v ? api<ClassReport>(`/classes/${code}/students/${v.remove}`, { method: 'DELETE' }) : api<ClassReport>(`/classes/${code}`, { method: 'PATCH', body: v }),
    onSuccess: (d, v) => {
      client.setQueryData(key, d)
      if ('colleague' in v) setColleague('')
    },
  })
  const unshare = useMutation({
    mutationFn: (who: ClassReport['colleagues'][number]) => api(`/classes/${code}/teachers/${who.id}`, { method: 'DELETE' }),
    onSuccess: (_, who) => {
      client.invalidateQueries({ queryKey: ['classes'] })
      if (who.me) goTo('class', '', true)
      else client.invalidateQueries({ queryKey: key })
    },
  })
  const [colleague, setColleague] = useState('')
  /** Les mêmes colonnes qu'à l'écran : surnoms de classe, jamais le compte des élèves. */
  const download = (d: ClassReport) => downloadCsv(`classe-${d.code}`, [
    [t('class.alias'), t('class.missions'), t('class.starsCol'), t('class.lastDay'), ...d.assignments.map((s) => names[s] ?? s)],
    ...d.students.map((s) => [s.alias, s.levels, s.stars, s.lastDay, ...s.assigned]),
  ])
  const [leaving, setLeaving] = useState<number | null>(null)
  const [today] = useState(() => new Date())
  const slugs = Object.values(allLevels).flatMap((l) => l?.map((x) => x.slug) ?? [])
  return (
    <div className="hub classes">
      <HubTop title={data?.name ?? t('class.title')} info={t('class.assignedHint')} />
      <div className="hub-scroll">
        {isError && <p className="form-error">{error.message}</p>}
        {data && (
          <>
            <p className="print-only">{data.school} · {today.toLocaleDateString(locale, { dateStyle: 'long' })}</p>
            <section className="v2-panel no-print">
              <p>{data.school}{!data.open && ` · ${t('class.ended')}`}</p>
              <p>{t('class.giveCode')} <b className="arena-code">{data.code}</b></p>
            </section>
            <details className="ui-fold">
              <summary><b>{t('class.team')}</b><i className="mode-dot">{data.colleagues.length + 1}</i></summary>
              <ul className="class-tasks">
                <li>{data.teacher}</li>
                {data.colleagues.map((c) => <li key={c.id}>{c.name} {(data.mine || c.me) && <button className="link-btn" disabled={unshare.isPending} onClick={() => unshare.mutate(c)}>{t(c.me ? 'class.leaveTeam' : 'class.remove')}</button>}</li>)}
              </ul>
              {data.mine && data.open && (
                <form className="v2-row" onSubmit={(e) => { e.preventDefault(); save.mutate({ colleague }) }}>
                  <input className="v2-input mono" value={colleague} required maxLength={6} onChange={(e) => setColleague(e.target.value.toUpperCase())} placeholder={t('class.colleagueCode')} aria-label={t('class.colleagueCode')} autoComplete="off" />
                  <button className="hov btn-sec" disabled={save.isPending}>{t('class.addColleague')}</button>
                  <small>{t('class.teamHint')}</small>
                </form>
              )}
              {unshare.isError && <p className="form-error" role="alert">{unshare.error.message}</p>}
            </details>
            <details className="ui-fold" open={!data.assignments.length}>
              <summary><b>{t('class.assigned')}</b><i className="mode-dot">{data.assignments.length}</i></summary>
              <div className="adm-chips">
                {slugs.map((s) => {
                  const on = data.assignments.includes(s)
                  return <button key={s} className={`tap adm-chip${on ? ' on' : ''}`} aria-pressed={on} disabled={!data.open || save.isPending} onClick={() => save.mutate({ assignments: on ? data.assignments.filter((x) => x !== s) : [...data.assignments, s] })}>{names[s] ?? s}</button>
                })}
              </div>
            </details>
            <section className="v2-panel">
              <h2>{t('class.students', { count: data.students.length })} {data.students.length > 0 && <button className="link-btn" onClick={() => download(data)}>{t('class.export')}</button>} {data.students.length > 0 && <button className="link-btn" onClick={() => window.print()}>{t('cert.print')}</button>}</h2>
              {data.students.length === 0 ? <Empty icon="friends" text={t('class.empty')} /> : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead><tr><th>{t('class.alias')}</th><th>{t('class.missions')}</th><th>★</th><th>{t('class.lastDay')}</th>{data.assignments.map((s) => <th key={s}>{names[s] ?? s}</th>)}<th className="no-print"><span className="sr-only">{t('class.remove')}</span></th></tr></thead>
                    <tbody>
                      {data.students.map((s) => (
                        <tr key={s.id}>
                          <td>{s.alias}</td><td>{s.levels}</td><td>{s.stars}</td><td>{s.lastDay ? new Date(`${s.lastDay}T12:00:00`).toLocaleDateString(locale) : '–'}</td>
                          {s.assigned.map((n, i) => <td key={data.assignments[i]}>{n === null ? '–' : `${n} ★`}</td>)}
                          <td className="no-print">{leaving === s.id
                            ? <button className="link-btn" disabled={save.isPending} onClick={() => save.mutate({ remove: s.id })}>{t('class.removeSure')}</button>
                            : <button className="link-btn" onClick={() => setLeaving(s.id)}>{t('class.remove')}</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            {save.isError && <p className="form-error" role="alert">{save.error.message}</p>}
            <button className="link-btn" onClick={() => goTo('class')}>{t('class.all')}</button>
          </>
        )}
      </div>
    </div>
  )
}
