import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { Crystal } from './Crystal'
import { ShipFigure } from './ShipFigure'
import { goTo } from './useScreen'
import type { MyShip } from './useShip'
import { priceOf, useGoal } from './useShop'
import { rememberTab } from './useTab'

/** Accueil : les cristaux du joueur et l'objet qu'il vise ; ouvre la boutique. */
export function CrystalGoal({ ship }: { ship: MyShip }) {
  const { t } = useTrans()
  const { goal } = useGoal(ship.query.data)
  const balance = ship.query.data?.crystals ?? 0
  const price = goal ? priceOf(goal) : 0
  const left = price - balance
  return (
    <button className={`tap home-goal${goal && left <= 0 ? ' ready' : ''}`} onClick={() => { play('tap'); rememberTab('ship', 'shop'); goTo('ship') }}>
      <span className="home-goal-n"><Crystal size={20} /><b>{balance}</b></span>
      <span className="home-goal-text">
        <b>{goal ? goal.name : t('shop.title')}</b>
        {goal && <span className="home-goal-bar"><i style={{ width: `${Math.min(100, (balance / price) * 100)}%` }} /></span>}
        <small>{!goal ? t('shop.allOwned') : left > 0 ? t('shop.left', { count: left }) : t('shop.ready')}</small>
      </span>
      {goal && <span className="home-goal-art"><ShipFigure skin={goal.slot === 'skin' ? goal.id : ship.skin} trail={goal.slot === 'trail' ? goal.id : ship.trail} avatar={null} fixed={['reactor']} /></span>}
    </button>
  )
}
