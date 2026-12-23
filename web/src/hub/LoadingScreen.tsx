import { useEffect, useState, type CSSProperties } from 'react'
import { useAuth } from '../auth/AuthContext'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from './avatars'
import { BipAvatar } from './BipAvatar'
import { ShipFigure } from './ShipFigure'
import { useShip } from './useShip'

const DURATION = 3200
const TIPS = 10
const STEPS = 4

/** Écran d'attente avant le jeu : Bip, une barre de chargement et une astuce ou un fait sur la programmation. */
export function LoadingScreen({ onDone }: { onDone: () => void }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const [tip] = useState(() => Math.floor(Math.random() * TIPS))
  const [stepIdx, setStepIdx] = useState(0)
  const [ready, setReady] = useState(false)
  const avatar = user?.avatar ?? 'lime'
  const ship = useShip()
  // Décidé à l'arrivée : l'image ne change pas en cours de route
  const [flying] = useState(ship.on)

  useEffect(() => {
    const ids = Array.from({ length: STEPS - 1 }, (_, i) => setTimeout(() => setStepIdx(i + 1), ((i + 1) * DURATION) / STEPS))
    const done = setTimeout(() => {
      setReady(true)
      play('run')
    }, DURATION)
    return () => {
      ids.forEach(clearTimeout)
      clearTimeout(done)
    }
  }, [])
  // Au clavier aussi, on peut passer ; la touche ne doit pas atteindre le jeu caché derrière
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!['Enter', ' ', 'Escape'].includes(e.key)) return
      e.preventDefault()
      e.stopPropagation()
      setReady(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  useEffect(() => {
    if (!ready) return
    const id = setTimeout(onDone, 450)
    return () => clearTimeout(id)
  }, [ready, onDone])

  return (
    <div className={`loading-screen${flying ? ' fly' : ''}${ready ? ' out' : ''}`} style={{ '--av': avatarColor(avatar), '--dur': `${DURATION}ms` } as CSSProperties} onClick={() => setReady(true)} role="status">
      <div className="ls-stars" aria-hidden="true" />
      <div className="ls-warp" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--a': `${i * 20}deg`, '--i': i, animationDelay: `${(i % 6) * 0.18}s` } as CSSProperties} />)}
      </div>
      {flying
        ? <div className="ls-ship"><ShipFigure skin={ship.skin} trail={ship.trail} avatar={avatar} fixed={ship.fixed} live /></div>
        : (
          <div className="ls-bip">
            <span className="ls-orbit" aria-hidden="true"><i /><i /><i /></span>
            <BipAvatar avatar={avatar} size={110} className="home-bip" />
          </div>
        )}
      <div className="ls-tip pop">
        <span className="ls-tip-kicker">{t(tip % 2 ? 'loading.didYouKnow' : 'loading.tipTitle')}</span>
        <p>{t(`loading.tips.${tip}`)}</p>
      </div>
      <div className="ls-progress">
        <div className="ls-bar"><i /></div>
        <span className="ls-step" key={stepIdx}>{t(`loading.steps.${stepIdx}`)}</span>
      </div>
      <span className="ls-skip">{t('loading.skip')}</span>
    </div>
  )
}
