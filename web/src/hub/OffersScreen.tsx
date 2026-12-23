import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { api } from '../api/client'
import type { Offer, Offers } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import type { AuthMode } from '../components/AuthDialog'
import { LegalLinks } from '../components/LegalLinks'
import { logEvent } from '../events'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { ShipFigure } from './ShipFigure'
import { Icon } from './ui'
import { goTo } from './useScreen'

/**
 * Offres : un bouton ouvre la page de carte de Stripe, l'enfant donne l'écran à un adulte. Stripe revient sur #offers/cs_… ;
 * le droit est alors vérifié par le serveur. Ventes fermées : on peut seulement dire que l'offre Fondateur intéresse.
 */
export function OffersScreen({ session, onAuth }: { session: string; onAuth: (m: AuthMode) => void }) {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const key = ['offers', user?.id, locale]
  const { data, isError, error } = useQuery({ queryKey: key, queryFn: () => api<Offers>('/offers') })
  const interest = useMutation({
    mutationFn: (yes: boolean) => api('/offers/founder/interest', { method: yes ? 'PUT' : 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['offers'] }),
  })
  const leave = useMutation({
    mutationFn: (path: string) => api<{ url: string }>(`/offers/${path}`, { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
  })
  const { mutate: confirm, ...back } = useMutation({
    mutationFn: (id: string) => api<Offers>('/offers/confirm', { method: 'POST', body: { session: id } }),
    onSuccess: (d) => {
      client.setQueryData(key, d)
      for (const k of ['ship', 'profile', 'family']) client.invalidateQueries({ queryKey: [k] })
    },
  })
  useEffect(() => logEvent('premium_interest_viewed', { mode: 'hub' }), [])
  useEffect(() => { if (session) confirm(session) }, [session, confirm])

  const price = (cents: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100)
  const by = (id: string) => data?.offers.find((o) => o.id === id)
  const [year, month, founder] = [by('family_yearly'), by('family_monthly'), by('founder')]
  const sub = data?.subscription
  /** abonné, ou enfant d'un parent abonné */
  const hasFamily = !!data?.plans.includes('family')
  const end = sub?.endsAt && new Date(sub.endsAt).toLocaleDateString(locale, { dateStyle: 'long' })

  const list = (o: Offer) => (
    <>
      <ul className="offer-list">{o.items.map((i) => <li key={i}><Icon name="check" size={18} />{i}</li>)}</ul>
      {o.soon.length > 0 && (
        <>
          <b className="offer-soon">{t('offers.soon')}</b>
          <ul className="offer-list soon">{o.soon.map((i) => <li key={i}><Icon name="spark" size={18} />{i}</li>)}</ul>
        </>
      )}
    </>
  )
  const pay = (o: Offer, label: string, look = 'btn-primary') => (
    <button className={`hov ${look}`} disabled={leave.isPending || leave.isSuccess} onClick={() => leave.mutate(`${o.id}/checkout`)}>{t(`offers.${label}`, { price: price(o.price) })}</button>
  )

  return (
    <div className="hub offers">
      <HubTop title={t('offers.title')} />
      <div className="hub-scroll">
        {data?.onSale && data.test && <p className="offer-test" role="note">{t('offers.test')}</p>}
        {session && session !== 'portal' && (
          <section className="v2-panel offer-back" role="status">
            {back.isError ? <><h2>{t('offers.backError')}</h2><p>{back.error.message}</p><button className="hov btn-sec" onClick={() => confirm(session)}>{t('common.retry')}</button></>
              : back.isSuccess && back.data.plans.length > 1 ? (
                <>
                  <h2>{t('offers.backDone')}</h2>
                  <p>{t('offers.backText')}{user?.guest && ` ${t('offers.keep')}`}</p>
                  <div className="v2-row">
                    {user?.guest && <button className="hov btn-primary" onClick={() => onAuth('register')}>{t('offers.needAccount')}</button>}
                    {back.data.plans.includes('family') && <button className="hov btn-sec" onClick={() => goTo('parents')}>{t('parents.title')}</button>}
                    {back.data.plans.includes('founder') && <button className="hov btn-sec" onClick={() => goTo('ship')}>{t('offers.seeShip')}</button>}
                  </div>
                </>
              ) : <p>{t(back.isSuccess ? 'offers.backPending' : 'offers.backWait')}</p>}
          </section>
        )}
        <p className="certs-intro">{t(data && !data.onSale ? 'offers.introClosed' : 'offers.intro')}</p>
        {isError && <p className="form-error">{error.message}</p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data && year && month && founder && (
          <div className="offer-grid">
            <section className="v2-panel offer main">
              <div className="offer-head"><span className="offer-art"><BipAvatar avatar="king" size={52} /><BipAvatar avatar="cat" size={44} /><BipAvatar avatar="astro" size={44} /></span><h2>{year.name}</h2></div>
              {list(year)}
              {sub ? (
                <>
                  <p className="offer-mine"><Icon name="check" size={18} />{t(sub.cancelled ? 'offers.until' : 'offers.renews', { date: end || '' })}</p>
                  <button className="hov btn-sec" disabled={leave.isPending || leave.isSuccess} onClick={() => leave.mutate('portal')}>{t('offers.manage')}</button>
                </>
              ) : hasFamily ? <p className="offer-mine"><Icon name="check" size={18} />{t('offers.active')}</p>
                : data.onSale ? <>{pay(year, 'payYear')}{pay(month, 'payMonth', 'btn-sec')}<small>{t('offers.renewNote')}</small></>
                  : <p>{t('offers.notYet')}</p>}
            </section>

            <section className="v2-panel offer founder">
              <div className="offer-head"><span className="offer-art ship"><ShipFigure skin="founder" trail="flame" avatar="lime" fixed={['reactor']} /></span><h2>{founder.name}</h2></div>
              {list(founder)}
              {data.plans.includes('founder') ? <p className="offer-mine"><Icon name="check" size={18} />{t('offers.founderDone')}</p>
                : data.onSale ? pay(founder, 'payOnce') : <p>{t('offers.notYet')}</p>}
              {!data.onSale && !user?.guest && <button className="hov btn-sec" disabled={interest.isPending} aria-pressed={data.interested} onClick={() => interest.mutate(!data.interested)}>{t(data.interested ? 'offers.notInterested' : 'offers.interested')}</button>}
              {interest.isError && <p className="form-error" role="alert">{interest.error.message}</p>}
              {!data.onSale && data.interested && <p role="status">{t('offers.thanks')}</p>}
            </section>
          </div>
        )}
        {leave.isError && <p className="form-error" role="alert">{leave.error.message}</p>}
        {data?.onSale && <p className="offer-foot">{t('offers.secure')} {t('offers.terms')}</p>}
        {data && <p className="offer-foot">{t('offers.allFree')}</p>}
        {!!data?.founders.length && (
          <section className="v2-panel offer-wall">
            <h2>{t('offers.wall')}</h2>
            <ul>{data.founders.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </section>
        )}
        <LegalLinks />
      </div>
    </div>
  )
}
