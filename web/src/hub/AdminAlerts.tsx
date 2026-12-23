import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { PlayerAlertSettings } from '../api/types'
import { useTrans } from '../i18n/useTrans'

const KEY = ['admin-player-alerts']

/** Alertes joueurs : l'adresse à prévenir quand quelqu'un s'inscrit ou joue sans compte. */
export function AdminAlerts() {
  const { data } = useQuery({ queryKey: KEY, queryFn: () => api<PlayerAlertSettings>('/admin/player-alerts') })
  return data ? <Form saved={data} /> : null
}

function Form({ saved }: { saved: PlayerAlertSettings }) {
  const { t } = useTrans()
  const client = useQueryClient()
  const [d, setD] = useState(saved)
  const save = useMutation({
    mutationFn: () => api<PlayerAlertSettings>('/admin/player-alerts', { method: 'PUT', body: { email: d.email, onRegister: d.onRegister, onPlay: d.onPlay } }),
    onSuccess: (r) => {
      client.setQueryData(KEY, r)
      client.invalidateQueries({ queryKey: ['admin-flags'] })
      setD(r)
    },
  })
  const test = useMutation({ mutationFn: () => api<{ sent: boolean }>('/admin/player-alerts/test', { method: 'POST' }) })
  const changed = d.email !== saved.email || d.onRegister !== saved.onRegister || d.onPlay !== saved.onPlay
  const edit = (v: Partial<PlayerAlertSettings>) => { save.reset(); test.reset(); setD({ ...d, ...v }) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  const error = save.error ?? test.error
  return (
    <section className="adm-card">
      <h2>{t('playerAlerts.title')}</h2>
      <p className="adm-hint">{t('playerAlerts.hint', { max: saved.max })}</p>
      <form className="adm-form adm-alerts" onSubmit={submit}>
        <label className="v2-field adm-wide">{t('playerAlerts.email')}<input className="v2-input" type="email" maxLength={180} value={d.email} placeholder="nom@exemple.fr" onChange={(e) => edit({ email: e.target.value })} /></label>
        {(['onRegister', 'onPlay'] as const).map((k) => (
          <label key={k} className="adm-check"><input type="checkbox" checked={d[k]} disabled={!d.email} onChange={(e) => edit({ [k]: e.target.checked })} /><span><b>{t(`playerAlerts.${k}`)}</b><small>{t(`playerAlerts.${k}Hint`)}</small></span></label>
        ))}
        <div className="v2-row adm-wide">
          <button className="hov btn-primary" disabled={!changed || save.isPending}>{t(save.isSuccess && !changed ? 'playerAlerts.saved' : 'playerAlerts.save')}</button>
          {!!saved.email && !changed && <button type="button" className="hov btn-sec" disabled={test.isPending} onClick={() => test.mutate()}>{t(test.data ? (test.data.sent ? 'playerAlerts.tested' : 'playerAlerts.testFailed') : 'playerAlerts.test')}</button>}
        </div>
      </form>
      {error && <p className="form-error" role="alert">{error.message}</p>}
    </section>
  )
}
