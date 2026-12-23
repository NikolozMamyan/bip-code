import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Alert, Versus } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { focusBack } from '../components/focus'
import { play } from '../game/sfx'
import { toPython } from '../game/python'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { useAlerts } from './useProfile'
import { goTo } from './useScreen'
import { Icon } from './ui'

type DuelAlert = Extract<Alert, { code: string }>

/** Duels retirés de l'accueil avec ✕, sur cet appareil : ils restent dans l'Arène. */
const key = (id: string) => `bipcode.duelsHidden.${id}`
const readHidden = (id: string): string[] => { try { return JSON.parse(localStorage.getItem(key(id)) ?? '[]') } catch { return [] } }

/** Alertes de l'accueil : on m'a demandé de l'aide, j'ai reçu une astuce, un défi de duel attend. */
export function HomeAlerts({ enabled }: { enabled: boolean }) {
  const { t } = useTrans()
  const client = useQueryClient()
  const { user } = useAuth()
  const { data } = useAlerts(enabled)
  const [hidden, setHidden] = useState(() => (user ? readHidden(user.id) : []))
  const act = useMutation({
    mutationFn: async (a: { seen: number; friend?: number; refuse?: boolean } | { join: string }) => {
      if ('join' in a) return api<Versus>(`/versus/${encodeURIComponent(a.join)}/join`, { method: 'POST' }).then((v) => goTo('versus', v.code))
      if (a.friend) await (a.refuse ? api(`/friends/${a.friend}`, { method: 'DELETE' }) : api(`/friends/${a.friend}/accept`, { method: 'POST' }))
      await api(`/me/alerts/help/${a.seen}`, { method: 'POST' })
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: ['alerts'] })
      client.invalidateQueries({ queryKey: ['friends'] })
    },
  })
  const alerts = data?.filter((a) => !('code' in a && hidden.includes(a.code))) ?? []
  if (!alerts.length) return null

  const hide = (duels: DuelAlert[]) => {
    play('tap')
    // Les duels finis ou acceptés sortent de la liste gardée
    const next = [...hidden.filter((c) => data?.some((a) => 'code' in a && a.code === c)), ...duels.map((d) => d.code)]
    setHidden(next)
    try { if (user) localStorage.setItem(key(user.id), JSON.stringify(next)) } catch { /* navigation privée : jusqu'à la prochaine visite */ }
    // Le bouton touché disparaît : le clavier repart du haut de l'écran
    setTimeout(() => focusBack(null))
  }
  const closeBtn = (duels: DuelAlert[]) => (
    <button className="tap home-alert-x" onClick={() => hide(duels)} aria-label={t('alerts.hide')} title={t('alerts.hide')}><Icon name="close" size={16} /></button>
  )
  // Mes défis sans réponse tiennent sur une ligne, quel que soit leur nombre
  const late = alerts.filter((a): a is DuelAlert => a.kind === 'duelPostponed')

  const line = (a: Alert) => {
    const name = a.from?.displayName ?? '?'
    switch (a.kind) {
      case 'helpAsked': return t('alerts.helpAsked', { name, title: a.title })
      case 'helpGiven': return t('alerts.helpGiven', { name, title: a.title, code: toPython([a.block])[0]?.text ?? '' })
      case 'duelPostponed': return late.length > 1 ? t('alerts.duelsPostponed', { n: late.length }) : t('alerts.duelPostponed', { name })
      case 'duelWaiting': return t('alerts.duelWaiting', { name })
    }
  }
  return (
    <section className="home-alerts" aria-label={t('alerts.title')}>
      {alerts.map((a) => a.kind === 'duelPostponed' ? a === late[0] && (
        <article key="late" className="home-alert slim k-duelPostponed pop">
          <button className="tap home-alert-go" onClick={() => (late.length > 1 ? goTo('arena') : goTo('versus', a.code))}>
            {a.from && <BipAvatar avatar={a.from.avatar} size={32} />}
            <span>{line(a)}</span>
          </button>
          {closeBtn(late)}
        </article>
      ) : a.kind === 'duelWaiting' ? (
        <article key={a.code} className="home-alert slim k-duelWaiting pop">
          {a.from && <BipAvatar avatar={a.from.avatar} size={32} />}
          <p>{line(a)}</p>
          <button className="hov tap cm-btn cm-duel" disabled={act.isPending} onClick={() => act.mutate({ join: a.code })}><Icon name="arena" size={16} />{t('alerts.here')}</button>
          {closeBtn([a])}
        </article>
      ) : (
        <article key={`${a.kind}${a.id}`} className={`home-alert k-${a.kind} pop`}>
          {a.from && <BipAvatar avatar={a.from.avatar} size={40} />}
          <p>{line(a)}</p>
          <div className="home-alert-acts">
            {a.kind === 'helpAsked' && (a.friendId
              ? <>
                  <button className="hov tap cm-btn cm-ok" disabled={act.isPending} onClick={() => act.mutate({ seen: a.id, friend: a.friendId! })}><Icon name="friends" size={16} />{t('alerts.befriend')}</button>
                  <button className="hov tap cm-btn" disabled={act.isPending} onClick={() => act.mutate({ seen: a.id, friend: a.friendId!, refuse: true })}>{t('alerts.noThanks')}</button>
                </>
              : <button className="hov tap cm-btn" disabled={act.isPending} onClick={() => act.mutate({ seen: a.id })}>{t('alerts.ok')}</button>)}
            {a.kind === 'helpGiven' && (
              <>
                <button className="hov tap cm-btn cm-ok" disabled={act.isPending} onClick={() => { act.mutate({ seen: a.id }); goTo('play') }}><Icon name="play" size={16} />{t('alerts.tryIt')}</button>
                <button className="hov tap cm-btn" disabled={act.isPending} onClick={() => act.mutate({ seen: a.id })} aria-label={t('common.close')}><Icon name="close" size={16} /></button>
              </>
            )}
          </div>
        </article>
      ))}
      {act.isError && <p className="form-error" role="alert">{act.error.message}</p>}
    </section>
  )
}
