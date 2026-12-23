import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Offer, Offers } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import type { AuthMode } from '../components/AuthDialog'
import { Confetti } from '../components/Confetti'
import { LegalLinks } from '../components/LegalLinks'
import { logEvent } from '../events'
import { play } from '../game/sfx'
import { useConfig } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { ShipFigure } from './ShipFigure'
import { Icon, type IconName } from './ui'
import { goTo } from './useScreen'

/** Une icône par avantage, dans l'ordre de offers.json */
const PERKS: Record<string, IconName[]> = { family: ['blocks', 'spark', 'chart', 'friends'], founder: ['ship', 'medal'] }

/**
 * Offres, comme une boutique de jeu : une formule, un bouton, la page de paiement de Stripe. Stripe revient sur #offers/cs_… ;
 * le droit est alors vérifié par le serveur. Ventes fermées : on peut seulement dire que l'offre Fondateur intéresse.
 */
export function OffersScreen({ session, onAuth }: { session: string; onAuth: (m: AuthMode) => void }) {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const features = useConfig().data?.features
  const [plan, setPlan] = useState('family_yearly')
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
      if (session !== 'portal' && d.plans.length > 1) play('win')
      for (const k of ['ship', 'profile', 'family', 'courses']) client.invalidateQueries({ queryKey: [k] })
    },
  })
  useEffect(() => logEvent('premium_interest_viewed', { mode: 'hub' }), [])
  useEffect(() => { if (session) confirm(session) }, [session, confirm])
  // « Précédent » depuis Stripe : le navigateur rend la page telle quelle, boutons encore bloqués
  const { reset } = leave
  useEffect(() => {
    const shown = (e: PageTransitionEvent) => { if (e.persisted) reset() }
    window.addEventListener('pageshow', shown)
    return () => window.removeEventListener('pageshow', shown)
  }, [reset])

  const price = (cents: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100)
  const by = (id: string) => data?.offers.find((o) => o.id === id)
  const [year, month, founder] = [by('family_yearly'), by('family_monthly'), by('founder')]
  const sub = data?.subscription
  /** abonné, ou enfant d'un parent abonné */
  const hasFamily = !!data?.plans.includes('family')
  const end = sub?.endsAt && new Date(sub.endsAt).toLocaleDateString(locale, { dateStyle: 'long' })
  const busy = leave.isPending || leave.isSuccess
  const bought = back.isSuccess && back.data.plans.length > 1

  /** « Vrai Python : 8 missions » : le nom en gras, le détail dessous */
  const perks = (o: Offer) => (
    <ul className="store-perks">
      {o.items.map((item, i) => {
        const [name, ...rest] = item.split(/\s*:\s/)
        return <li key={item}><i><Icon name={PERKS[o.plan]?.[i] ?? 'check'} size={20} /></i><span><b>{name}</b>{rest.length > 0 && <small>{rest.join(' : ')}</small>}</span></li>
      })}
      {o.soon.map((item) => <li key={item} className="soon"><i><Icon name="history" size={20} /></i><span><b>{item}</b><small>{t('offers.soon')}</small></span></li>)}
    </ul>
  )
  /** L'erreur s'affiche sous le bouton touché, pas en haut d'une page qui défile */
  const failed = (path: string) => leave.isError && leave.variables === path && <p className="form-error" role="alert">{leave.error.message}</p>
  const buy = (o: Offer, label: string) => (
    <>
      <button className="tap store-buy" disabled={busy} aria-busy={busy && leave.variables === `${o.id}/checkout`} onClick={() => { play('tap'); leave.mutate(`${o.id}/checkout`) }}>
        {busy && leave.variables === `${o.id}/checkout` ? <><span className="store-spin" aria-hidden="true" />{t('offers.opening')}</> : t(`offers.${label}`, { price: price(o.price) })}
      </button>
      {failed(`${o.id}/checkout`)}
    </>
  )
  const formula = (o: Offer, name: string, per: string, note?: string, tag?: string) => (
    <label className="tap store-plan">
      <input type="radio" name="plan" value={o.id} checked={plan === o.id} onChange={() => { play('select'); setPlan(o.id) }} />
      {tag && <em>{tag}</em>}
      <span>{t(`offers.${name}`)}</span>
      <b>{price(o.price)}</b>
      <small>{t(`offers.${per}`)}</small>
      {note && <small>{note}</small>}
    </label>
  )

  return (
    <div className="hub offers">
      <HubTop title={t('offers.title')} />
      <div className="hub-scroll">
        {data?.onSale && data.test && <p className="offer-test" role="note">{t('offers.test')}</p>}
        {session && session !== 'portal' && (
          <section className={`v2-panel offer-back${bought ? ' done' : ''}`} role="status">
            {back.isError ? <><h2>{t('offers.backError')}</h2><p>{back.error.message}</p><button className="hov btn-sec" onClick={() => confirm(session)}>{t('common.retry')}</button></>
              : bought ? (
                <>
                  <Confetti />
                  <BipAvatar avatar={user?.avatar ?? 'lime'} size={96} mood="happy" />
                  <h2>{t('offers.backDone')}</h2>
                  <p>{t('offers.backText')}{user?.guest && ` ${t('offers.keep')}`}</p>
                  {user?.guest && <button className="tap store-buy" onClick={() => onAuth('register')}>{t('offers.needAccount')}</button>}
                  <div className="v2-row">
                    {hasFamily && features?.courses && <button className={user?.guest ? 'hov btn-sec' : 'tap store-buy'} onClick={() => goTo('course')}>{t('offers.playNow')}</button>}
                    {hasFamily && features?.parents && <button className="hov btn-sec" onClick={() => goTo('parents')}>{t('parents.add')}</button>}
                    {back.data.plans.includes('founder') && <button className="hov btn-sec" onClick={() => goTo('ship')}>{t('offers.seeShip')}</button>}
                  </div>
                </>
              ) : <p>{t(back.isSuccess ? 'offers.backPending' : 'offers.backWait')}</p>}
          </section>
        )}
        {data && !data.onSale && <p className="certs-intro">{t('offers.introClosed')}</p>}
        {isError && <p className="form-error">{error.message}</p>}
        {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {data && year && month && founder && (
          <>
            <section className="v2-panel offer main">
              <div className="store-scene" aria-hidden="true">
                <i /><i /><i />
                <code><u>for</u> i <u>in</u> range(3):<br />{'  '}<s>jump</s>()</code>
                <BipAvatar avatar="comet" size={104} mood="happy" />
              </div>
              <div className="store-title"><span>{year.name}</span><h2>{t('offers.headline')}</h2></div>
              {perks(year)}
              {sub ? (
                <>
                  <p className="offer-mine"><Icon name="check" size={18} />{t(sub.cancelled ? 'offers.until' : 'offers.renews', { date: end || '' })}</p>
                  <button className="hov btn-sec" disabled={busy} onClick={() => leave.mutate('portal')}>{t('offers.manage')}</button>
                  {failed('portal')}
                </>
              ) : hasFamily ? <p className="offer-mine"><Icon name="check" size={18} />{t('offers.active')}</p>
                : data.onSale ? (
                  <>
                    <fieldset className="store-plans" disabled={busy}>
                      <legend className="sr-only">{t('offers.choose')}</legend>
                      {formula(year, 'yearly', 'perYear', t('offers.equals', { price: price(year.price / 12) }), t('offers.save', { n: Math.floor((1 - year.price / (month.price * 12)) * 100) }))}
                      {formula(month, 'monthly', 'perMonth')}
                    </fieldset>
                    <div className="store-pay">
                      {plan === year.id ? buy(year, 'subscribeYear') : buy(month, 'subscribeMonth')}
                      <small>{t('offers.renewNote')}</small>
                    </div>
                  </>
                ) : <p>{t('offers.notYet')}</p>}
            </section>

            <section className="v2-panel offer founder">
              <span className="store-ship" aria-hidden="true"><ShipFigure skin="founder" trail="flame" avatar={user?.avatar ?? 'lime'} fixed={['reactor']} /></span>
              <div className="store-item">
                <h2>{founder.name}</h2>
                {perks(founder)}
                {data.plans.includes('founder') ? <p className="offer-mine"><Icon name="check" size={18} />{t('offers.founderDone')}</p>
                  : data.onSale ? <div className="store-pay">{buy(founder, 'buy')}<small>{t('offers.once')}</small></div> : <p>{t('offers.notYet')}</p>}
                {!data.onSale && !user?.guest && <button className="hov btn-sec" disabled={interest.isPending} aria-pressed={data.interested} onClick={() => interest.mutate(!data.interested)}>{t(data.interested ? 'offers.notInterested' : 'offers.interested')}</button>}
                {interest.isError && <p className="form-error" role="alert">{interest.error.message}</p>}
                {!data.onSale && data.interested && <p role="status">{t('offers.thanks')}</p>}
              </div>
            </section>
          </>
        )}
        {data?.onSale && <p className="offer-foot"><Icon name="lock" size={16} />{t('offers.secure')}</p>}
        {data?.onSale && <p className="offer-foot">{t('offers.terms')}</p>}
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
