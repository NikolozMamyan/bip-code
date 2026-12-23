import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Family, FamilyChild } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import type { AuthMode } from '../components/AuthDialog'
import { Star } from '../components/Icons'
import { useConfig } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { Icon } from './ui'
import { useLevelNames } from './useProfile'
import { goTo } from './useScreen'

/** Espace parents : où en est chaque enfant. L'enfant entre lui-même le code de son parent et voit qui le suit. */
export function ParentsScreen({ onAuth }: { onAuth: (m: AuthMode) => void }) {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const features = useConfig().data?.features
  const key = ['family', user?.id, locale]
  const { data, isError, error } = useQuery({ queryKey: key, queryFn: () => api<Family>('/family') })
  const [join, setJoin] = useState({ code: '', alias: '' })
  const [leaving, setLeaving] = useState<number | null>(null)
  const change = useMutation({
    mutationFn: (v: { path: string; method: 'POST' | 'DELETE'; body?: object }) => api<Family>(`/family/${v.path}`, { method: v.method, body: v.body }),
    onSuccess: (d, v) => {
      client.setQueryData(key, d)
      setLeaving(null)
      if (v.path === 'join') setJoin({ code: '', alias: '' })
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    change.mutate({ path: 'join', method: 'POST', body: join })
  }
  const linked = data?.children.filter((c) => c.id).length ?? 0
  const offers = !!(features?.payments || features?.founder_interest)
  const remove = (id: number, label: string) => (leaving === id
    ? <span className="v2-row">{t('parents.sure')}<button className="link-btn" disabled={change.isPending} onClick={() => change.mutate({ path: `members/${id}`, method: 'DELETE' })}>{t('parents.yes')}</button><button className="link-btn" onClick={() => setLeaving(null)}>{t('parents.no')}</button></span>
    : <button className="link-btn" onClick={() => setLeaving(id)}>{label}</button>)

  return (
    <div className="hub parents">
      <HubTop title={t('parents.title')} info={t('parents.info')} />
      <div className="hub-scroll">
        {isError && <p className="form-error">{error.message}</p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data && user?.guest && (
          <section className="v2-panel">
            <h2>{t('parents.guestTitle')}</h2>
            <p>{t('parents.guestText')}</p>
            <button className="hov btn-primary" onClick={() => onAuth('register')}>{t('offers.needAccount')}</button>
          </section>
        )}
        {data?.children.map((c) => <Child key={c.id} child={c}>{c.id > 0 && remove(c.id, t('parents.remove'))}</Child>)}
        {data && !data.detailed && data.children.length > 0 && offers && (
          <section className="v2-panel parent-more">
            <h2>{t('parents.moreTitle')}</h2>
            <p>{t('parents.moreText', { n: data.maxFamily })}</p>
            <button className="hov btn-sec" onClick={() => goTo('offers')}>{t('parents.moreButton')}</button>
          </section>
        )}
        {data && !user?.guest && (
          <section className="v2-panel">
            <h2>{t('parents.add')}</h2>
            {linked >= data.max ? <p>{t('parents.full', { count: data.max })}</p> : data.code ? (
              <>
                <p>{t('parents.how')}</p>
                <p className="parent-code">{data.code}</p>
                <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate({ path: 'code', method: 'POST' })}>{t('parents.newCode')}</button>
              </>
            ) : (
              <>
                <p>{t('parents.addText')}</p>
                <button className="hov btn-primary" disabled={change.isPending} onClick={() => change.mutate({ path: 'code', method: 'POST' })}>{t('parents.getCode')}</button>
              </>
            )}
          </section>
        )}
        {data && (
          <details className="ui-fold" open={!!user?.guest || data.followedBy.length > 0}>
            <summary><b>{t('parents.childTitle')}</b></summary>
            {data.followedBy.map((f) => <p key={f.id} className="parent-by">{t('parents.followedBy', { name: f.name, alias: f.alias })} {remove(f.id, t('parents.leave'))}</p>)}
            <form className="parent-join" onSubmit={submit}>
              <p>{t('parents.joinText')}</p>
              <label className="v2-field">{t('parents.code')}<input className="v2-input mono" value={join.code} required maxLength={8} onChange={(e) => setJoin({ ...join, code: e.target.value.toUpperCase() })} autoComplete="off" /></label>
              <label className="v2-field">{t('parents.alias')}<input className="v2-input" value={join.alias} required minLength={2} maxLength={30} onChange={(e) => setJoin({ ...join, alias: e.target.value })} autoComplete="off" /></label>
              <button className="hov btn-primary" disabled={change.isPending}>{t('parents.join')}</button>
            </form>
          </details>
        )}
        {change.isError && <p className="form-error" role="alert">{change.error.message}</p>}
      </div>
    </div>
  )
}

function Child({ child: c, children }: { child: FamilyChild; children?: ReactNode }) {
  const { t, locale } = useTrans()
  const names = useLevelNames()
  const day = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale, o)
  const d = c.detail
  const played = d?.days.filter((x) => x.played).length ?? 0
  return (
    <section className="v2-panel parent-child">
      <div className="parent-head">
        <BipAvatar avatar={c.avatar} size={56} />
        <div>
          <h2>{c.name}</h2>
          <p>{c.lastDay ? t('parents.lastDay', { date: day(c.lastDay, { weekday: 'long', day: 'numeric', month: 'long' }) }) : t('parents.never')}</p>
        </div>
      </div>
      <ul className="parent-stats">
        <li><b>{c.missions}/{c.missionsTotal}</b>{t('parents.missions')}</li>
        <li><b><Star on size={16} />{c.stars}</b>{t('parents.stars')}</li>
        <li><b>{c.level}</b>{t('parents.level')}</li>
      </ul>
      {d && (
        <>
          <div className="parent-block">
            <h3>{t('parents.week')}</h3>
            <ol className="parent-week">
              {d.days.map((x) => <li key={x.day} className={x.played ? 'on' : ''}><span aria-hidden="true">{day(x.day, { weekday: 'narrow' })}</span><span className="sr-only">{day(x.day, { weekday: 'long' })} : {t(x.played ? 'parents.played' : 'parents.rest')}</span></li>)}
            </ol>
            <p>{t('parents.weekDays', { count: played })} · {t('parents.weekMissions', { count: d.newMissions })}</p>
          </div>
          {d.lastMission && <p className="parent-tip"><Icon name="friends" size={20} />{t('parents.tip', { name: names[d.lastMission] ?? '…' })}</p>}
          {d.worlds.length > 0 && (
            <div className="parent-block">
              <h3>{t('parents.worlds')}</h3>
              {d.worlds.map((w) => <div key={w.id} className="parent-world" style={{ '--c': w.color } as CSSProperties}><span>{w.name}</span><i><em style={{ width: `${(w.done / w.total) * 100}%` }} /></i><b>{w.done}/{w.total}</b></div>)}
            </div>
          )}
          <div className="parent-block">
            <h3>{t('parents.skills', { n: d.skills.length, total: d.skillsTotal })}</h3>
            {d.skills.length ? <ul className="parent-skills">{d.skills.map((s) => <li key={s}><BadgeMedal id={s} earned size={34} />{t(`badges.${s}.name`)}</li>)}</ul> : <p>{t('parents.noSkill')}</p>}
          </div>
          {d.review.length > 0 && (
            <div className="parent-block">
              <h3>{t('parents.review')}</h3>
              <ul className="parent-review">
                {d.review.map((r) => {
                  const stuck = r.reasons.find((x) => x.id === 'prepare')?.for
                  return <li key={r.level}><b>{names[r.level] ?? '…'}</b> {stuck ? t('parents.stuck', { name: names[stuck] ?? '…' }) : r.skill && t(`badges.${r.skill}.name`)}</li>
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {children}
    </section>
  )
}
