import { useAuth } from '../auth/AuthContext'
import { ShipFigure } from './ShipFigure'
import { useShip } from './useShip'

/** Fin d'un monde : le vaisseau revient avec sa pièce toute neuve. */
export function RepairedShip({ part }: { part: string }) {
  const { user } = useAuth()
  const ship = useShip()
  if (!ship.on) return null
  return <span className="win-ship"><ShipFigure skin={ship.skin} trail={ship.trail} avatar={user?.avatar} mood="happy" fixed={[...ship.fixed, part]} hot={part} live /></span>
}
