import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { AdminNews as News, NewsPost } from '../api/types'
import { useTrans } from '../i18n/useTrans'

const LANGS = ['fr', 'en'] as const
const FIELDS = [['title', 70], ['button', 30], ['body', 800]] as const
type Draft = Pick<NewsPost, 'texts' | 'hero' | 'screen'> & { id: number }
const blank = (): Draft => ({ id: 0, hero: 'news', screen: 'home', texts: { fr: { title: '', body: '', button: '' }, en: { title: '', body: '', button: '' } } })

/** E-mails : écrire un « Quoi de neuf », le voir, se l'envoyer, puis l'envoyer aux joueurs ; et ce qui est parti sur 30 jours. */
export function AdminNews() {
  const { t, locale } = useTrans()
  const client = useQueryClient()
  const { data, isError, refetch } = useQuery({ queryKey: ['admin-news'], queryFn: () => api<News>('/admin/news') })
  const [d, setD] = useState(blank)
  const [view, setView] = useState<{ id: number; lang: 'fr' | 'en' } | null>(null)
  const [confirm, setConfirm] = useState(0)
  const preview = useQuery({ queryKey: ['admin-news-preview', view], enabled: !!view, queryFn: () => api<{ html: string }>(`/admin/news/${view?.id}/preview?lang=${view?.lang}`) })
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['admin-news'] })
    client.invalidateQueries({ queryKey: ['admin-news-preview'] })
    client.invalidateQueries({ queryKey: ['admin-flags'] })
  }
  const save = useMutation({
    mutationFn: ({ id, ...body }: Draft) => api<{ id: number }>(`/admin/news${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body }),
    onSuccess: ({ id }) => {
      refresh()
      setD(blank())
      setView({ id, lang: 'fr' })
    },
  })
  const act = useMutation({
    mutationFn: (v: { id: number; action: 'publish' | 'stop' | 'delete' }) => (v.action === 'delete' ? api<News>(`/admin/news/${v.id}`, { method: 'DELETE' }) : api<News>(`/admin/news/${v.id}/${v.action}`, { method: 'POST' })),
    onSuccess: (_, v) => {
      setConfirm(0)
      if (v.action === 'delete') {
        setView(null)
        if (d.id === v.id) setD(blank())
      }
      refresh()
    },
  })
  const test = useMutation({ mutationFn: (id: number) => api<{ sent: boolean }>(`/admin/news/${id}/test`, { method: 'POST' }) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate(d)
  }

  if (isError) return <div className="screen-center"><button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button></div>
  if (!data) return <div className="screen-center"><span className="loader" role="img" aria-label={t('common.loading')} /></div>

  const error = save.error ?? act.error ?? test.error
  const busy = act.isPending || test.isPending
  return (
    <>
      <section className="adm-card">
        <h2>{t(d.id ? 'mailAdmin.edit' : 'mailAdmin.write')}</h2>
        <p className="adm-hint">{t('mailAdmin.hint', { count: data.audience })}</p>
        <form className="adm-form" onSubmit={submit}>
          {LANGS.map((l) => FIELDS.map(([k, max]) => (
            <label key={l + k} className={`v2-field${k === 'body' ? ' adm-wide' : ''}`}>{t(`mailAdmin.${k}`)} ({l.toUpperCase()})
              {k === 'body'
                ? <textarea className="v2-input" rows={4} required maxLength={max} value={d.texts[l][k]} onChange={(x) => setD({ ...d, texts: { ...d.texts, [l]: { ...d.texts[l], [k]: x.target.value } } })} />
                : <input className="v2-input" required maxLength={max} value={d.texts[l][k]} onChange={(x) => setD({ ...d, texts: { ...d.texts, [l]: { ...d.texts[l], [k]: x.target.value } } })} />}
            </label>
          )))}
          <label className="v2-field">{t('mailAdmin.hero')}
            <select className="v2-input" value={d.hero} onChange={(x) => setD({ ...d, hero: x.target.value })}>{data.heroes.map((h) => <option key={h} value={h}>{t(`mailAdmin.heroes.${h}`)}</option>)}</select>
          </label>
          <label className="v2-field">{t('mailAdmin.screen')}
            <select className="v2-input" value={d.screen} onChange={(x) => setD({ ...d, screen: x.target.value })}>{data.screens.map((s) => <option key={s} value={s}>{t(`mailAdmin.screens.${s}`)}</option>)}</select>
          </label>
          <button className="hov btn-sec" disabled={save.isPending}>{t('mailAdmin.save')}</button>
          {!!d.id && <button type="button" className="link-btn" onClick={() => setD(blank())}>{t('common.cancel')}</button>}
        </form>
        {error && <p className="form-error" role="alert">{error.message}</p>}
      </section>

      {data.posts.length > 0 && (
        <section className="adm-card">
          <h2>{t('mailAdmin.list')}</h2>
          {data.posts.map((p) => (
            <div key={p.id} className="v2-row adm-news">
              <b>{p.texts[locale === 'fr' ? 'fr' : 'en'].title}</b>
              <span className={`adm-status ${p.status === 'sending' ? 's-registered' : 's-player'}`}>{t(`mailAdmin.status.${p.status}`)}</span>
              {p.status !== 'draft' && <span>{t('mailAdmin.sent', { count: p.sent })}</span>}
              <button className="link-btn" onClick={() => setView({ id: p.id, lang: 'fr' })}>{t('mailAdmin.preview')}</button>
              <button className="link-btn" disabled={busy} onClick={() => test.mutate(p.id)}>{t(test.data && test.variables === p.id ? (test.data.sent ? 'mailAdmin.tested' : 'mailAdmin.testFailed') : 'mailAdmin.test')}</button>
              {p.status === 'draft' && (
                <>
                  <button className="link-btn" onClick={() => setD({ id: p.id, texts: p.texts, hero: p.hero, screen: p.screen })}>{t('admin.event.edit')}</button>
                  <button className="link-btn" disabled={busy} onClick={() => act.mutate({ id: p.id, action: 'delete' })}>{t('admin.event.remove')}</button>
                  {confirm === p.id
                    ? <button className="hov btn-primary small" disabled={busy} onClick={() => act.mutate({ id: p.id, action: 'publish' })}>{t('mailAdmin.confirm', { count: data.audience })}</button>
                    : <button className="hov btn-sec small" onClick={() => setConfirm(p.id)}>{t('mailAdmin.publish')}</button>}
                </>
              )}
              {p.status === 'sending' && <button className="link-btn" disabled={busy} onClick={() => act.mutate({ id: p.id, action: 'stop' })}>{t('mailAdmin.stop')}</button>}
            </div>
          ))}
          {view && (
            <div className="adm-news-view">
              <div className="adm-chips">{LANGS.map((l) => <button key={l} className={`tap adm-chip${view.lang === l ? ' on' : ''}`} aria-pressed={view.lang === l} onClick={() => setView({ ...view, lang: l })}>{l.toUpperCase()}</button>)}</div>
              {preview.data ? <iframe title={t('mailAdmin.preview')} sandbox="" srcDoc={preview.data.html} /> : <span className="loader" role="img" aria-label={t('common.loading')} />}
            </div>
          )}
        </section>
      )}

      <section className="adm-card">
        <h2>{t('mailAdmin.last30')}</h2>
        {Object.keys(data.kinds).length === 0 ? <p className="adm-empty">{t('admin.empty')}</p> : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <tbody>{Object.entries(data.kinds).map(([k, n]) => <tr key={k}><td>{t(`mailAdmin.kinds.${k}`)}</td><td>{n}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
