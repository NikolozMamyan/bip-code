import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTrans } from '../i18n/useTrans'
import { nodes } from './engine'
import { revealInScroller } from './scroll'
import type { Tutorial } from './useTutorial'

/**
 * Main qui montre le geste à faire dans le tutoriel, jamais la réponse (comme les premiers puzzles de code.org
 * ou de Swift Playgrounds) : une seule action à la fois, sur l'élément réel de l'interface.
 */
/** `up` : bulle au-dessus, pour laisser voir les blocs à toucher */
interface Step { sel: string; text: string; ok?: boolean; up?: boolean }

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
  if (g.run.frames) return null
  const slot = (br: string, key: string): Step => ({ sel: `.prog .slot[data-slot="${br}"]`, text: t(`guide.${key}`), up: true })
  const at = (k: string) => g.prog.findIndex((b) => b.k === k)
  if (g.slug === 'tuto-variables') {
    const box = nodes(g.prog).find((b) => b.k === 'setvar')
    if (!box) return { sel: '[data-block="setvar"]', text: t('guide.setvar') }
    if (box.v !== g.def?.doorCode) return { sel: '.prog input.num', text: t('guide.setval') }
  }
  if (g.slug === 'tuto-conditions') {
    const i = at('cond')
    const b = g.prog[i]
    if (!b) return g.prog.reduce((n, m) => n + (m.k === 'move' ? m.n ?? 1 : 0), 0) >= 2 ? { sel: '[data-block="cond"]', text: t('guide.cond') } : null
    if (!b.then?.length) return g.target?.br === 'then' ? slot('then', 'condThen') : null
    if (!b.other?.length) return g.target?.br === 'other' ? null : slot('other', 'condElse')
    if (g.target && i === g.prog.length - 1) return slot('end', 'condAfter')
  }
  if (g.slug === 'tuto-boucles') {
    const i = at('repeat')
    const b = g.prog[i]
    if (!b) return g.prog.length ? null : { sel: '[data-block="repeat"]', text: t('guide.loop') }
    if (!b.body?.length) return slot('body', 'loopBody')
    if (b.body.length >= 4 && g.target && i === g.prog.length - 1) return slot('end', 'loopAfter')
  }
  // Trois nouveautés d'un coup (« tant que », « si » dedans, « sauter ») : beaucoup ouvraient la mission sans rien essayer
  if (g.slug === 'tuto-defi') {
    const loop = g.prog.find((b) => b.k === 'loopwhile')
    if (!loop) return g.prog.length ? null : { sel: '[data-block="loopwhile"]', text: t('guide.defiLoop') }
    const c = loop.body?.find((b) => b.k === 'cond')
    if (!c) return loop.body?.length ? null : g.target?.br === 'body' ? slot('body', 'defiCond') : slot('body', 'defiInside')
    if (c.c !== 'trapA') return null
    if (!c.then?.length) return slot('then', 'defiJump')
    if (!c.other?.length) return g.target?.br === 'other' ? slot('other', 'defiMove') : slot('other', 'defiElse')
    return { sel: '[data-guide="run"]', text: t('guide.defiRun') }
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
  const sel = step?.sel
  useEffect(() => {
    if (!sel) return
    let tries = 8
    const find = () => {
      const blocked = document.querySelector('[aria-modal="true"], .loading-screen')
      const el = blocked ? null : document.querySelector<HTMLElement>(sel)
      const r = el?.getBoundingClientRect()
      const shown = !!el && !!r && r.width > 0 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
      // Hors de la liste visible (le « sinon », sur téléphone) : on l'y amène, puis le joueur défile comme il veut
      if (shown) tries = 0
      else if (el && tries-- > 0) revealInScroller(el)
      setRect(shown ? r : null)
    }
    find()
    const id = setInterval(find, 250)
    return () => clearInterval(id)
  }, [sel])

  if (!step || !rect) return null
  const below = !step.up && rect.bottom < innerHeight - 150
  // Bulle au-dessus d'un emplacement : la main reste à droite, sans cacher la condition écrite juste avant
  const cx = Math.min(Math.max(step.up ? rect.right - 24 : rect.left + rect.width / 2, 24), innerWidth - 24)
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
