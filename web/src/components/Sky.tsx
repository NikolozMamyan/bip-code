import { useEffect, useRef, type CSSProperties } from 'react'

const GLINTS = [[8, 22], [23, 64], [38, 12], [61, 30], [74, 70], [88, 16], [94, 48]]

/**
 * Ciel animé commun au menu : nébuleuses, étoiles sur deux profondeurs, étoile filante.
 * Il reste en place d'un écran à l'autre et prend la teinte de chacun ; à la souris, les étoiles suivent un peu le regard.
 * @param horizon le bord d'une planète, en bas (accueil)
 */
export function Sky({ tint = '#8B7CF6', horizon = false }: { tint?: string; horizon?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        ref.current?.style.setProperty('--mx', String(0.5 - e.clientX / window.innerWidth))
        ref.current?.style.setProperty('--my', String(0.5 - e.clientY / window.innerHeight))
      })
    }
    window.addEventListener('pointermove', onMove)
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div ref={ref} className={`cosmos${horizon ? ' horizon' : ''}`} style={{ '--tint': tint } as CSSProperties} aria-hidden="true">
      <i className="co-neb" />
      <i className="co-neb two" />
      <i className="co-stars far" />
      <i className="co-stars near" />
      {GLINTS.map(([x, y], i) => <i key={x} className="co-glint" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -0.9}s` }} />)}
      <i className="co-shoot" />
      <i className="co-ground" />
    </div>
  )
}
