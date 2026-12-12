import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTrans } from '../i18n/useTrans'
import { nodes } from './engine'
import type { Tutorial } from './useTutorial'

/**
 * Main qui montre le geste à faire dans les tout premiers niveaux (comme les premiers puzzles de code.org
 * ou de Swift Playgrounds) : une seule action à la fois, sur l'élément réel de l'interface.
 */
interface Step { sel: string; text: string; ok?: boolean }

const DRAG_SEEN = 'bipcode.guide.drag'

function useGuideStep(g: Tutorial, dragSeen: boolean): Step | null {
  const { t } = useTrans()
  if (g.stars[g.slug] || g.busy || g.run.outcome) return null
  if (g.slug === 'tuto-pas') {
    const move = nodes(g.prog).find((b) => b.k === 'move')
    if (!move) return { sel: '[data-block="move"]', text: t('guide.addMove') }
    if ((move.n ?? 1) < 4 && !g.run.frames) return { sel: '.prog .stepper-btn:last-child', text: t('guide.plus', { n: 4 }) }
    return { sel: '[data-guide="run"]', text: t('guide.run') }
  }
  if (g.slug === 'tuto-virage' && g.count >= 2 && !dragSeen && !g.run.frames) {
    return { sel: '.prog .row-block:last-of-type .blk-handle', text: t('guide.drag'), ok: true }
  }
  return null
}

export function GuideHand({ g }: { g: Tutorial }) {
  const { t } = useTrans()
  const [dismissed, setDismissed] = useState(false)
  // Un vrai glisser-déposer (useTutorial) compte aussi comme « vu »
  const step = useGuideStep(g, dismissed || localStorage.getItem(DRAG_SEEN) === '1')
  const [rect, setRect] = useState<DOMRect | null>(null)

  // Suit l'élément visé (défilement, clavier mobile, animations) ; caché derrière une fenêtre ou un chargement
  useEffect(() => {
    if (!step) return
    const find = () => {
      const blocked = document.querySelector('[aria-modal="true"], .loading-screen')
      const el = blocked ? null : document.querySelector<HTMLElement>(step.sel)
      const r = el?.getBoundingClientRect()
      setRect(r && r.width > 0 && r.bottom > 0 && r.top < innerHeight ? r : null)
    }
    find()
    const id = setInterval(find, 250)
    return () => clearInterval(id)
  }, [step])

  if (!step || !rect) return null
  const below = rect.bottom < innerHeight - 150
  const cx = Math.min(Math.max(rect.left + rect.width / 2, 24), innerWidth - 24)
  const tipLeft = Math.min(Math.max(cx - 130, 10), innerWidth - 270)
  const seen = () => {
    localStorage.setItem(DRAG_SEEN, '1')
    setDismissed(true)
  }

  return createPortal(
    <div className="guide" aria-live="polite">
      <span className="guide-ring" style={{ left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10 }} />
      <span className={`guide-hand${below ? '' : ' up'}`} style={{ left: cx - 18, top: below ? rect.bottom + 2 : rect.top - 46 }} aria-hidden="true">
        {below ? '👆' : '👇'}
      </span>
      <div className="guide-tip" style={below ? { left: tipLeft, top: rect.bottom + 48 } : { left: tipLeft, bottom: innerHeight - rect.top + 50 }}>
        {step.text}
        {step.ok && <button className="tap guide-ok" onClick={seen}>{t('guide.ok')}</button>}
      </div>
    </div>,
    document.body,
  )
}
