import { useEffect, useRef, useState } from 'react'
import { play } from '../game/sfx'
import { BipAvatar } from './BipAvatar'

/** Petits gestes que Bip fait de lui-même, à des moments imprévisibles (pas de boucle régulière). */
const ACTIONS = ['blink', 'blink', 'look', 'tilt', 'hop', 'ping'] as const
type Action = (typeof ACTIONS)[number] | 'tap'
const DURATION: Record<Action, number> = { blink: 400, look: 1600, tilt: 1300, hop: 800, ping: 900, tap: 900 }

/** Bip au menu : posé sur son socle, il suit le doigt/la souris des yeux et vit sa vie de robot. */
export function HomeBip({ avatar }: { avatar: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [eyes, setEyes] = useState({ dx: 0, dy: 0 })
  const [action, setAction] = useState<Action | null>(null)
  const [nonce, setNonce] = useState(0)

  // Les yeux suivent le pointeur
  useEffect(() => {
    let raf = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = ref.current?.getBoundingClientRect()
        if (!r) return
        const x = (e.clientX - (r.left + r.width / 2)) / 120
        const y = (e.clientY - (r.top + r.height * 0.4)) / 160
        setEyes({ dx: Math.max(-2.5, Math.min(2.5, x)), dy: Math.max(-1.5, Math.min(1.5, y)) })
      })
    }
    window.addEventListener('pointermove', onMove)
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  // Un geste toutes les 2 à 6 s, choisi au hasard
  useEffect(() => {
    if (action) {
      const id = setTimeout(() => setAction(null), DURATION[action])
      return () => clearTimeout(id)
    }
    const id = setTimeout(() => {
      if (!document.hidden) setAction(ACTIONS[Math.floor(Math.random() * ACTIONS.length)])
    }, 2000 + Math.random() * 4000)
    return () => clearTimeout(id)
  }, [action, nonce])

  const poke = () => {
    ;[3, 8, 5].forEach((n, i) => setTimeout(() => play('blip', n), 120 + i * 70))
    setAction('tap')
    setNonce((n) => n + 1)
  }

  return (
    <button ref={ref} type="button" className={`home-bip-btn${action ? ` act-${action}` : ''}`} onClick={poke} tabIndex={-1} aria-hidden="true" key={nonce}>
      <BipAvatar avatar={avatar} size={150} className="home-bip" dx={eyes.dx} dy={eyes.dy} />
    </button>
  )
}
