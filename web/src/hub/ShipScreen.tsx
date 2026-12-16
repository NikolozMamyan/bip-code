import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../api/client'
import type { Ship, ShipItem } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { useProfile } from './useProfile'

/** Vaisseau de Bip : quatre emplacements à décorer avec ce qu'on gagne en jouant, et la salle des trophées. */
export function ShipScreen() {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const key = ['ship', user?.id, locale]
  const ship = useQuery({ queryKey: key, queryFn: () => api<Ship>('/ship') })
  const { data: profile } = useProfile()
  const [slot, setSlot] = useState('floor')
  const arrange = useMutation({
    mutationFn: (layout: Record<string, string>) => api<Ship>('/ship', { method: 'PUT', body: { layout } }),
    onSuccess: (d) => client.setQueryData(key, d),
  })
  // Pendant l'enregistrement, on montre déjà le choix
  const layout = (arrange.isPending ? arrange.variables : ship.data?.layout) ?? {}
  const trophies = profile?.badges.filter((b) => b.earned) ?? []
  const item = (id: string | undefined) => ship.data?.items.find((i) => i.id === id)

  function choose(i: ShipItem) {
    if (!i.unlocked) return play('locked')
    play('select')
    const { [i.slot]: current, ...rest } = layout
    arrange.mutate(current === i.id ? rest : { ...rest, [i.slot]: i.id })
  }
  const how = (i: ShipItem) => (i.unlock?.badge ? t('ship.byBadge', { name: t(`badges.${i.unlock.badge}.name`) }) : t('ship.byLevel', { n: i.unlock?.level ?? 1 }))

  return (
    <div className="hub ship">
      <HubTop title={t('ship.title')} />
      <div className="hub-scroll">
        {ship.isError && <p className="form-error">{ship.error.message} <button className="link-btn" onClick={() => ship.refetch()}>{t('common.retry')}</button></p>}
        {ship.data && (
          <>
            <div className="ship-room">
              {ship.data.slots.map((s) => (
                <button key={s} className={`ship-slot s-${s}${slot === s ? ' on' : ''}${layout[s] ? ' full' : ''}`} aria-pressed={slot === s} onClick={() => setSlot(s)} aria-label={`${t(`ship.slots.${s}`)} : ${item(layout[s])?.name ?? t('ship.nothing')}`}>
                  <span aria-hidden="true">{item(layout[s])?.icon ?? '+'}</span>
                </button>
              ))}
              <BipAvatar avatar={user?.avatar ?? 'lime'} size={92} className="ship-bip" />
            </div>
            <section className="v2-panel">
              <h2>{t(`ship.slots.${slot}`)}</h2>
              <div className="ship-items">
                {ship.data.items.filter((i) => i.slot === slot).map((i) => (
                  <button key={i.id} className={`tap ship-item${layout[i.slot] === i.id ? ' on' : ''}${i.unlocked ? '' : ' locked'}`} aria-pressed={layout[i.slot] === i.id} aria-disabled={!i.unlocked} disabled={arrange.isPending} onClick={() => choose(i)}>
                    <span aria-hidden="true">{i.icon}</span><b>{i.name}</b>{!i.unlocked && <small>{how(i)}</small>}
                  </button>
                ))}
              </div>
              {arrange.isError && <p className="form-error" role="alert">{arrange.error.message}</p>}
            </section>
          </>
        )}
        <section className="v2-panel">
          <h2>{t('ship.trophies')}</h2>
          {profile && trophies.length === 0 && <p>{t('ship.noTrophy')}</p>}
          <ul className="ship-trophies">
            {trophies.map((b) => <li key={b.id}><BadgeMedal id={b.id} earned size={52} /><span>{t(`badges.${b.id}.name`)}</span></li>)}
          </ul>
        </section>
      </div>
    </div>
  )
}
