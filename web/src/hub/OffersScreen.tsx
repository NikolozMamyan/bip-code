import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { api } from '../api/client'
import type { Offers } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { logEvent } from '../events'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'

/** Offres prévues. Rien n'est en vente : on le dit clairement, et on peut seulement signaler son intérêt. */
export function OffersScreen() {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const { data, isError, error } = useQuery({ queryKey: ['offers', user?.id, locale], queryFn: () => api<Offers>('/offers') })
  const interest = useMutation({
    mutationFn: (yes: boolean) => api('/offers/founder/interest', { method: yes ? 'PUT' : 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['offers'] }),
  })
  useEffect(() => logEvent('premium_interest_viewed', { mode: 'hub' }), [])
  const price = (cents: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100)
  return (
    <div className="hub offers">
      <HubTop title={t('offers.title')} />
      <div className="hub-scroll">
        <p className="certs-intro">{t('offers.intro')}</p>
        {isError && <p className="form-error">{error.message}</p>}
        {data?.offers.map((o) => (
          <section key={o.id} className="v2-panel">
            <h2>{o.name}</h2>
            <p><b>{o.price ? price(o.price) : t('offers.free')}</b>{o.period && ` ${t(`offers.period.${o.period}`)}`} · {t(o.price ? 'offers.notYet' : 'offers.current')}</p>
            <ul className="offers-list">{o.items.map((i) => <li key={i}>{i}</li>)}</ul>
            {o.id === 'founder' && (user?.guest
              ? <p>{t('offers.needAccount')}</p>
              : <button className="hov btn-sec" disabled={interest.isPending} aria-pressed={data.interested} onClick={() => interest.mutate(!data.interested)}>{t(data.interested ? 'offers.notInterested' : 'offers.interested')}</button>)}
          </section>
        ))}
        {interest.isError && <p className="form-error" role="alert">{interest.error.message}</p>}
        {data?.interested && <p role="status">{t('offers.thanks')}</p>}
      </div>
    </div>
  )
}
