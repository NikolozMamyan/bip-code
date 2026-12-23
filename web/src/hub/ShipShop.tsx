import type { ShipItem } from '../api/types'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { Crystal } from './Crystal'
import { ShipFigure } from './ShipFigure'
import { Icon } from './ui'
import type { MyShip } from './useShip'
import { priceOf, shopItems, useBuy, useGoal } from './useShop'

const MONTH = new Date().getMonth()

/** Boutique de l'atelier : on essaie d'abord, on paie ensuite, en cristaux gagnés en jouant. Jamais d'argent ici. */
export function ShipShop({ ship, trying, avatar, onTry, onBought }: { ship: MyShip; trying: ShipItem | null; avatar?: string; onTry: (i: ShipItem) => void; onBought: (i: ShipItem) => void }) {
  const { t } = useTrans()
  const buy = useBuy()
  const { goal, pin } = useGoal(ship.query.data)
  const balance = ship.query.data?.crystals ?? 0
  const items = shopItems(ship.query.data)
  // À la une : un skin par mois, les autres restent en vente
  const skins = items.filter((i) => i.slot === 'skin')
  const star = skins[MONTH % Math.max(1, skins.length)]
  const list = [...items].sort((a, b) => Number(b === star) - Number(a === star))

  function act(i: ShipItem) {
    if (trying?.id !== i.id) return onTry(i)
    if (balance >= priceOf(i)) buy.mutate(i.id, { onSuccess: () => { play('win'); onBought(i) } })
    else { play('select'); pin(i.id) }
  }

  return (
    <>
      <section className="shop-wallet">
        <Crystal size={34} />
        <p><b>{t('shop.balance', { count: balance })}</b><small>{t('shop.earn')}</small></p>
      </section>
      {buy.isError && <p className="form-error" role="alert">{buy.error.message}</p>}
      <div className="dock-items shop-items">
        {list.map((i) => {
          const price = priceOf(i)
          const on = trying?.id === i.id
          const missing = price - balance
          return (
            <div key={i.id} className={`dock-item shop-item k-${i.slot}${on ? ' trying' : ''}${i === star ? ' star' : ''}`}>
              {i === star && <span className="shop-star"><Icon name="spark" size={13} />{t('shop.month')}</span>}
              <button className="tap shop-try" aria-pressed={on} aria-label={`${t('shop.try')} : ${i.name}`} onClick={() => onTry(i)}>
                <span className="dock-item-art"><ShipFigure skin={i.slot === 'skin' ? i.id : ship.skin} trail={i.slot === 'trail' ? i.id : ship.trail} avatar={i.slot === 'trail' ? null : avatar} fixed={['reactor']} /></span>
                <b>{i.name}</b>
              </button>
              {i.unlocked
                ? <small className="ok"><Icon name="check" size={14} />{t(ship[i.slot] === i.id ? 'ship.worn' : 'shop.owned')}</small>
                : (
                  <button className={`tap shop-buy${on && missing <= 0 ? ' ready' : ''}`} disabled={buy.isPending} onClick={() => act(i)}>
                    {on && missing <= 0 && t('shop.buy')}
                    {on && missing > 0 && (goal?.id === i.id ? t('shop.goal') : t('shop.setGoal'))}
                    <span className="shop-price"><Crystal size={15} />{on && missing > 0 ? t('shop.missing', { n: missing }) : price}</span>
                  </button>
                )}
            </div>
          )
        })}
      </div>
    </>
  )
}
