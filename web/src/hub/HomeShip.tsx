import { useEffect, useState } from 'react'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { ShipFigure } from './ShipFigure'
import { Icon } from './ui'
import { goTo } from './useScreen'
import type { MyShip } from './useShip'

/** Durée du décollage avant d'ouvrir l'atelier (ms) ; mêmes temps que « hs-go » dans ship.css. */
const TAKE_OFF = 420

/** Le vaisseau qui flotte à côté de Bip, à l'accueil : au toucher, il décolle vers son atelier. */
export function HomeShip({ ship }: { ship: MyShip }) {
  const { t } = useTrans()
  const [leaving, setLeaving] = useState(false)
  const [n, total] = [ship.fixed.length, ship.worlds.length]
  useEffect(() => {
    if (!leaving) return
    const id = setTimeout(() => goTo('ship'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : TAKE_OFF)
    return () => clearTimeout(id)
  }, [leaving])

  return (
    <button className={`home-ship${leaving ? ' go' : ''}`} aria-label={t('ship.open', { n, total })} onClick={() => { play('whoosh'); setLeaving(true) }}>
      <span className="home-ship-fly"><ShipFigure skin={ship.skin} trail={ship.trail} avatar={null} fixed={ship.fixed} live /></span>
      <span className="home-ship-tag"><Icon name="ship" size={15} />{t('ship.short')} <b>{n}/{total}</b></span>
    </button>
  )
}
