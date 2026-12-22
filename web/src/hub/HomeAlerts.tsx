import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Alert, Versus } from '../api/types'
import { toPython } from '../game/python'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { useCreateVersus } from './useArena'
import { useAlerts } from './useProfile'
import { goTo } from './useScreen'
import { Icon } from './ui'

/** Alertes de l'accueil : on m'a demandé de l'aide, j'ai reçu une astuce, un défi de duel attend. */
export function HomeAlerts({ enabled }: { enabled: boolean }) {
  const { t } = useTrans()
  const client = useQueryClient()
  const { data: alerts } = useAlerts(enabled)
  const bot = useCreateVersus()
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
  if (!alerts?.length) return null

  const line = (a: Alert) => {
    const name = a.from?.displayName ?? '?'
    switch (a.kind) {
      case 'helpAsked': return t('alerts.helpAsked', { name, title: a.title })
      case 'helpGiven': return t('alerts.helpGiven', { name, title: a.title, code: toPython([a.block])[0]?.text ?? '' })
      case 'duelPostponed': return t('alerts.duelPostponed', { name })
      case 'duelWaiting': return t('alerts.duelWaiting', { name })
    }
  }
  return (
    <section className="home-alerts" aria-label={t('alerts.title')}>
      {alerts.map((a) => (
        <article key={'id' in a ? `${a.kind}${a.id}` : `${a.kind}${a.code}`} className={`home-alert k-${a.kind} pop`}>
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
            {a.kind === 'duelWaiting' && <button className="hov tap cm-btn cm-duel" disabled={act.isPending} onClick={() => act.mutate({ join: a.code })}><Icon name="arena" size={16} />{t('alerts.here')}</button>}
            {a.kind === 'duelPostponed' && (
              <>
                <button className="hov tap cm-btn" onClick={() => goTo('versus', a.code)}>{t('alerts.see')}</button>
                <button className="hov tap cm-btn cm-ok" disabled={bot.isPending} onClick={() => bot.mutate({ bot: true })}>🤖 {t('versus.botShort')}</button>
              </>
            )}
          </div>
        </article>
      ))}
      {(bot.isError || act.isError) && <p className="form-error" role="alert">{(bot.error ?? act.error)?.message}</p>}
    </section>
  )
}
