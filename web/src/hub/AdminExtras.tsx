import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { AdminEvent, School } from '../api/types'
import { useTrans } from '../i18n/useTrans'

const LANGS = ['fr', 'en'] as const
const thisMonth = () => new Date().toISOString().slice(0, 7)
const blank = (): AdminEvent => ({ month: thisMonth(), goal: 10, reward: 200, texts: { fr: { name: '', story: '' }, en: { name: '', story: '' } } })

/** Événement du mois : un nom, une phrase, un nombre de missions et une récompense en XP. */
export function AdminEvents() {
  const { t } = useTrans()
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: ['admin-events'], queryFn: () => api<{ events: AdminEvent[] }>('/admin/events') })
  const [e, setE] = useState(blank)
  const save = useMutation({
    mutationFn: (v: { month: string; event?: AdminEvent }) => api<{ events: AdminEvent[] }>(`/admin/events/${v.month}`, v.event ? { method: 'PUT', body: { goal: v.event.goal, reward: v.event.reward, texts: v.event.texts } } : { method: 'DELETE' }),
    onSuccess: (d) => {
      client.setQueryData(['admin-events'], d)
      client.invalidateQueries({ queryKey: ['progression'] })
      client.invalidateQueries({ queryKey: ['admin-flags'] })
    },
  })
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    save.mutate({ month: e.month, event: e })
  }
  const number = (k: 'goal' | 'reward', max: number) => (
    <label className="v2-field">{t(`admin.event.${k}`)}<input className="v2-input" type="number" min={k === 'goal' ? 1 : 10} max={max} value={e[k]} onChange={(x) => setE({ ...e, [k]: Number(x.target.value) })} /></label>
  )
  return (
    <section className="adm-card">
      <h2>{t('admin.event.title')}</h2>
      {data?.events.map((x) => (
        <div key={x.month} className="v2-row">
          <b>{x.month}</b> {x.texts.fr.name} · {x.goal} · {x.reward} XP
          <button className="link-btn" onClick={() => setE(x)}>{t('admin.event.edit')}</button>
          <button className="link-btn" disabled={save.isPending} onClick={() => save.mutate({ month: x.month })}>{t('admin.event.remove')}</button>
        </div>
      ))}
      <form className="adm-form" onSubmit={submit}>
        <label className="v2-field">{t('admin.event.month')}<input className="v2-input mono" pattern="20\d\d-(0[1-9]|1[0-2])" required value={e.month} onChange={(x) => setE({ ...e, month: x.target.value })} /></label>
        {number('goal', 200)}
        {number('reward', 1000)}
        {LANGS.map((l) => (['name', 'story'] as const).map((k) => (
          <label key={l + k} className="v2-field">{t(`admin.event.${k}`)} ({l.toUpperCase()})
            <input className="v2-input" required maxLength={k === 'name' ? 60 : 200} value={e.texts[l][k]} onChange={(x) => setE({ ...e, texts: { ...e.texts, [l]: { ...e.texts[l], [k]: x.target.value } } })} />
          </label>
        )))}
        <button className="hov btn-sec" disabled={save.isPending}>{t('admin.event.save')}</button>
      </form>
      {save.isError && <p className="form-error" role="alert">{save.error.message}</p>}
    </section>
  )
}

/** Établissements : licence (places, date de fin) et enseignants, désignés par leur code ami. */
export function AdminSchools() {
  const { t } = useTrans()
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: ['admin-schools'], queryFn: () => api<{ schools: School[] }>('/admin/schools') })
  const [s, setS] = useState({ id: 0, name: '', seats: 30, endsAt: '' })
  const [teacher, setTeacher] = useState('')
  const save = useMutation({
    mutationFn: (v: { teacherOf: number } | { school: typeof s }) => ('teacherOf' in v
      ? api<{ schools: School[] }>(`/admin/schools/${v.teacherOf}/teachers`, { method: 'POST', body: { code: teacher } })
      : api<{ schools: School[] }>(`/admin/schools${v.school.id ? `/${v.school.id}` : ''}`, { method: v.school.id ? 'PUT' : 'POST', body: { name: v.school.name, seats: v.school.seats, endsAt: v.school.endsAt || null } })),
    onSuccess: (d) => {
      client.setQueryData(['admin-schools'], d)
      client.invalidateQueries({ queryKey: ['admin-flags'] })
      setTeacher('')
      setS({ id: 0, name: '', seats: 30, endsAt: '' })
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate({ school: s })
  }
  return (
    <section className="adm-card">
      <h2>{t('admin.school.title')}</h2>
      <p className="adm-hint">{t('admin.school.hint')}</p>
      {!!data?.schools.length && <input className="v2-input mono" value={teacher} maxLength={6} onChange={(e) => setTeacher(e.target.value.toUpperCase())} placeholder={t('admin.school.code')} aria-label={t('admin.school.code')} />}
      {data?.schools.map((x) => (
        <div key={x.id} className="v2-row">
          <b>{x.name}</b> {t('class.seats', { used: x.used, seats: x.seats })} · {x.endsAt ?? t('admin.school.noEnd')} · {t('admin.school.teachers', { count: x.teachers })}
          <button className="link-btn" onClick={() => setS({ id: x.id, name: x.name, seats: x.seats, endsAt: x.endsAt ?? '' })}>{t('admin.event.edit')}</button>
          <button className="link-btn" disabled={!teacher || save.isPending} onClick={() => save.mutate({ teacherOf: x.id })}>{t('admin.school.addTeacher')}</button>
        </div>
      ))}
      <form className="adm-form" onSubmit={submit}>
        <label className="v2-field">{t('admin.school.name')}<input className="v2-input" required minLength={2} maxLength={80} value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></label>
        <label className="v2-field">{t('admin.school.seats')}<input className="v2-input" type="number" min={1} max={5000} value={s.seats} onChange={(e) => setS({ ...s, seats: Number(e.target.value) })} /></label>
        <label className="v2-field">{t('admin.school.endsAt')}<input className="v2-input" type="date" value={s.endsAt} onChange={(e) => setS({ ...s, endsAt: e.target.value })} /></label>
        <button className="hov btn-sec" disabled={save.isPending}>{t(s.id ? 'admin.event.save' : 'admin.school.create')}</button>
      </form>
      {save.isError && <p className="form-error" role="alert">{save.error.message}</p>}
    </section>
  )
}
