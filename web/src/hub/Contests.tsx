import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { AdminContest, Contest } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { useAdminContests, useContests, useCreations } from './useArena'
import { goTo } from './useScreen'
import { Icon } from './ui'

const NEEDS = ['crystal', 'trap', 'door'] as const
const LANGS = ['fr', 'en'] as const

/** Concours de création : on participe avec une de ses missions, un adulte choisit le gagnant. */
export function Contests() {
  const { data } = useContests()
  return <>{data?.map((c) => <ContestCard key={c.id} c={c} />)}</>
}

function useDay() {
  const { locale } = useTrans()
  return (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' })
}

function ContestCard({ c }: { c: Contest }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const { locale } = useTrans()
  const day = useDay()
  const client = useQueryClient()
  const creations = useCreations().data?.filter((m) => m.status !== 'hidden') ?? []
  const [pick, setPick] = useState('')
  const enter = useMutation({
    mutationFn: (puzzle: string | null) => api<{ contests: Contest[] }>(`/contests/${c.id}/entry`, puzzle ? { method: 'PUT', body: { puzzle } } : { method: 'DELETE' }),
    onSuccess: (d) => {
      client.setQueryData(['contests', user?.id, locale], d.contests)
      client.invalidateQueries({ queryKey: ['creations'] })
      setPick('')
    },
  })
  return (
    <section className="v2-panel contest">
      <h2><Icon name="trophy" size={20} /> {c.name}</h2>
      <p>{c.story}</p>
      <p>
        {t(c.state === 'open' ? 'contest.until' : 'contest.over', { date: day(c.endsOn) })} · <span className="v2-reward">+{c.reward} XP</span>
        {c.needs.length > 0 && <><br />{t('contest.needs')} {c.needs.map((n) => t(`creator.tool.${n}`)).join(', ')}</>}
      </p>
      {c.mine && <p>{t('contest.mine', { name: c.mine.name })} ({t(`creator.status.${c.mine.status}`)}){c.state === 'open' && <> <button className="link-btn" disabled={enter.isPending} onClick={() => enter.mutate(null)}>{t('contest.leave')}</button></>}</p>}
      {c.state === 'open' && (user?.guest ? <p>{t('contest.guest')}</p> : creations.length === 0 ? <p>{t('contest.createFirst')}</p> : (
        <div className="v2-row">
          <select className="v2-input" value={pick} aria-label={t('contest.choose')} onChange={(e) => setPick(e.target.value)}>
            <option value="">{t('contest.choose')}</option>
            {creations.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
          </select>
          <button className="hov btn-primary" disabled={!pick || enter.isPending} onClick={() => enter.mutate(pick)}>{t(c.mine ? 'contest.change' : 'contest.enter')}</button>
          <small>{t('contest.checked')}</small>
        </div>
      ))}
      {enter.isError && <p className="form-error" role="alert">{enter.error.message}</p>}
      {c.entries.length > 0 && (
        <ul className="v2-list">
          {c.entries.map((e) => (
            <li key={e.code}><button className="tap" onClick={() => goTo('puzzle', e.code)}><Icon name={e.code === c.winner ? 'trophy' : 'play'} size={18} /><b>{e.name}</b><span>{e.code === c.winner && `${t('contest.winner')} · `}{e.author}</span></button></li>
          ))}
        </ul>
      )}
    </section>
  )
}

const today = (plus = 0) => new Date(Date.now() + plus * 86_400_000).toISOString().slice(0, 10)
const blank = () => ({ id: 0, texts: { fr: { name: '', story: '' }, en: { name: '', story: '' } }, needs: [] as string[], startsOn: today(), endsOn: today(14), reward: 300 })

/** Admin : préparer un concours, puis choisir le gagnant parmi les missions validées. */
export function AdminContests() {
  const { t } = useTrans()
  const client = useQueryClient()
  const day = useDay()
  const { data } = useAdminContests()
  const [e, setE] = useState(blank)
  const [winner, setWinner] = useState('')
  const send = useMutation({
    mutationFn: (v: { path: string; method: 'POST' | 'PUT' | 'DELETE'; body?: unknown }) => api<{ contests: AdminContest[] }>(`/admin/contests${v.path}`, { method: v.method, body: v.body }),
    onSuccess: (d) => {
      client.setQueryData(['admin-contests'], d.contests)
      client.invalidateQueries({ queryKey: ['contests'] })
      client.invalidateQueries({ queryKey: ['admin-flags'] })
      setE(blank())
      setWinner('')
    },
  })
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    const { id, ...body } = e
    send.mutate({ path: id ? `/${id}` : '', method: id ? 'PUT' : 'POST', body })
  }
  return (
    <section className="adm-card" data-contest>
      <h2>{t('admin.contest.title')}</h2>
      <p className="adm-hint">{t('admin.contest.hint')}</p>
      {data?.map((c) => (
        <div key={c.id} className="creation">
          <div><b>{c.texts.fr.name}</b><span>{day(c.startsOn)} → {day(c.endsOn)} · {t(`admin.contest.${c.state}`)} · {t('admin.contest.entries', { count: c.entries.length })}</span></div>
          <div className="v2-row">
            {c.entries.map((x) => {
              const won = c.winner === x.code
              const open = c.state === 'closed' && !c.winner && x.status === 'public'
              return <span key={x.code} className="v2-row"><a className="link-btn" href={`#puzzle/${x.code}`}>{won && '★ '}{x.name} ({x.author}, {t(`creator.status.${x.status}`)})</a>{open && <button className="tap adm-chip" disabled={send.isPending} onClick={() => (winner === x.code ? send.mutate({ path: `/${c.id}/winner`, method: 'PUT', body: { puzzle: x.code } }) : setWinner(x.code))}>{t(winner === x.code ? 'admin.contest.sure' : 'admin.contest.choose')}</button>}</span>
            })}
            {!c.winner && <button className="link-btn" onClick={() => setE({ id: c.id, texts: c.texts, needs: c.needs, startsOn: c.startsOn, endsOn: c.endsOn, reward: c.reward })}>{t('admin.event.edit')}</button>}
            {c.entries.length === 0 && <button className="link-btn" disabled={send.isPending} onClick={() => send.mutate({ path: `/${c.id}`, method: 'DELETE' })}>{t('admin.event.remove')}</button>}
          </div>
        </div>
      ))}
      <form className="adm-form" onSubmit={submit}>
        {(['startsOn', 'endsOn'] as const).map((k) => <label key={k} className="v2-field">{t(`admin.contest.${k}`)}<input className="v2-input" type="date" required value={e[k]} min={k === 'endsOn' ? e.startsOn : undefined} onChange={(x) => setE({ ...e, [k]: x.target.value })} /></label>)}
        <label className="v2-field">{t('admin.event.reward')}<input className="v2-input" type="number" min={10} max={1000} value={e.reward} onChange={(x) => setE({ ...e, reward: Number(x.target.value) })} /></label>
        {LANGS.map((l) => (['name', 'story'] as const).map((k) => (
          <label key={l + k} className="v2-field">{t(`admin.event.${k}`)} ({l.toUpperCase()})
            <input className="v2-input" required maxLength={k === 'name' ? 60 : 200} value={e.texts[l][k]} onChange={(x) => setE({ ...e, texts: { ...e.texts, [l]: { ...e.texts[l], [k]: x.target.value } } })} />
          </label>
        )))}
        <div className="adm-chips" role="group" aria-label={t('contest.needs')}>
          {NEEDS.map((n) => {
            const on = e.needs.includes(n)
            return <button key={n} type="button" className={`tap adm-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => setE({ ...e, needs: on ? e.needs.filter((x) => x !== n) : [...e.needs, n] })}>{t(`creator.tool.${n}`)}</button>
          })}
        </div>
        <button className="hov btn-sec" disabled={send.isPending}>{t(e.id ? 'admin.event.save' : 'admin.school.create')}</button>
      </form>
      {send.isError && <p className="form-error" role="alert">{send.error.message}</p>}
    </section>
  )
}
