import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTrans } from '../i18n/useTrans'
import { revealInScroller } from './scroll'
import type { Block, BlockKind, Branch, GuideStep, Program, Target } from './types'
import type { Tutorial } from './useTutorial'

/**
 * Main qui montre, sur l'élément réel de l'interface, le geste suivant décrit par le niveau (`content.guide`) :
 * le bloc à prendre dans la palette, l'endroit où le mettre, le nombre à régler, puis Exécuter.
 * Un bloc de trop ou au mauvais endroit : la main montre sa croix pour le retirer.
 */
/** `up` : bulle au-dessus, pour laisser voir les blocs à toucher ; `run` : dernière étape (lancer) */
interface Step { sel: string; text: string; ok?: boolean; up?: boolean; run?: boolean }

const DRAG_SEEN = 'bipcode.guide.drag'
type T = ReturnType<typeof useTrans>['t']

function useGuideStep(g: Tutorial, dragSeen: boolean): Step | null {
  const { t } = useTrans()
  const steps = g.level?.content.guide
  if (!steps || g.stars[g.slug] || g.busy || g.run.outcome || g.run.frames) return null
  const step = dataStep(g, steps, t)
  // Mission 2, juste avant de lancer : montrer une fois qu'on peut réordonner en glissant
  if (g.slug === 'tuto-virage' && step?.run && !dragSeen) return { sel: '.prog .row-block:last-of-type .blk-handle', text: t('guide.drag'), ok: true }
  return step
}

const pathKey = (at: (number | Branch)[]) => at.join('/')

/** Le bloc à ce chemin, la liste qui le contient et l'emplacement de cette liste ; null si un bloc parent manque. */
function resolve(prog: Program, at: (number | Branch)[]) {
  let list = prog
  let parent: Block | null = null
  let target: Target = null
  for (let i = 0; i + 1 < at.length; i += 2) {
    const b = list[at[i] as number]
    if (!b) return null
    parent = b
    target = { id: b.id, br: at[i + 1] as Branch }
    list = b[target.br] ?? []
  }
  const i = at[at.length - 1] as number
  return { list, i, b: list[i] as Block | undefined, parent, target }
}

function isDone(prog: Program, s: GuideStep): boolean {
  if (s.run) return false
  const r = resolve(prog, s.at ?? [])
  if (!r?.b) return false
  if (s.add) return r.b.k === s.add
  if (s.set === 'l') return JSON.stringify(r.b.l ?? []) === JSON.stringify(s.value)
  return (s.set === 'n' ? r.b.n : s.set === 'v' ? r.b.v : s.set === 'op' ? r.b.op : r.b.c) === s.value
}

/** Premier bloc qui n'a rien à faire là (mauvais bloc ou en trop), parcouru dans l'ordre du programme. */
function strayBlock(prog: Program, expected: Map<string, BlockKind>): Block | null {
  const walk = (list: Program, at: (number | Branch)[]): Block | null => {
    for (const [i, b] of list.entries()) {
      const here = [...at, i]
      if (expected.get(pathKey(here)) !== b.k) return b
      for (const br of ['body', 'then', 'other'] as Branch[]) {
        const found = b[br] && walk(b[br], [...here, br])
        if (found) return found
      }
    }
    return null
  }
  return walk(prog, [])
}

/** Phrase par défaut d'un ajout : dit toujours quel bloc prendre, et où il va. */
function addText(t: T, k: BlockKind, parent: Block | null, br: Branch | undefined): string {
  const block = t(`blocks.${k}.label`)
  if (!parent) return t('guide.add', { block })
  if (br === 'then') return t('guide.addThen', { block })
  if (br === 'other') return t('guide.addElse', { block })
  return t(parent.k === 'func' || parent.k === 'funcx' ? 'guide.addFunc' : 'guide.addLoop', { block })
}

function dataStep(g: Tutorial, steps: GuideStep[], t: T): Step | null {
  const s = steps.find((x) => !isDone(g.prog, x))
  if (!s) return null
  const expected = new Map(steps.filter((x) => x.add).map((x) => [pathKey(x.at ?? []), x.add as BlockKind]))
  const stray = strayBlock(g.prog, expected)
  if (stray) return { sel: `.prog [data-id="${stray.id}"] .del-btn`, text: t('guide.remove'), up: true }
  if (s.run) return { sel: '[data-guide="run"]', text: s.t || t('guide.run'), run: true }
  const r = resolve(g.prog, s.at ?? [])
  if (!r) return null
  if (s.add) {
    if (r.list.length !== r.i) return null
    const here = r.target ? g.target?.id === r.target.id && g.target.br === r.target.br : !g.target
    if (!here) {
      const slot = r.target ? `${r.target.id}-${r.target.br}` : 'end'
      return { sel: `.prog .slot[data-target="${slot}"]`, text: t('guide.slotFor', { block: t(`blocks.${s.add}.label`) }), up: true }
    }
    return { sel: `[data-block="${s.add}"]`, text: s.t || addText(t, s.add, r.parent, r.target?.br) }
  }
  const b = r.b
  if (!b) return null
  const row = `.prog [data-id="${b.id}"]`
  if (s.set === 'c') return { sel: `${row} .cond-btn`, text: s.t || t('guide.cond', { cond: t(`code.cond.${s.value as string}`, { n: b.n ?? 0 }) }), up: true }
  if (s.set === 'op') return { sel: `${row} .op-btn`, text: s.t || t('guide.op', { op: s.value as string }), up: true }
  if (s.set === 'l') {
    const want = s.value as number[]
    const l = b.l ?? []
    if (l.length < want.length) return { sel: `${row} .list-box .stepper-btn:last-child`, text: t('guide.listMore'), up: true }
    if (l.length > want.length) return { sel: `${row} .list-box .stepper-btn:nth-last-child(2)`, text: t('guide.listLess'), up: true }
    const i = want.findIndex((v, j) => v !== l[j])
    return { sel: `${row} .list-box input:nth-of-type(${i + 1})`, text: t('guide.type', { n: want[i] }), up: true }
  }
  const want = s.value as number
  if (b.k === 'setvar') return { sel: `${row} input.num`, text: s.t || t('guide.type', { n: want }), up: true }
  const v = (s.set === 'n' ? b.n : b.v) ?? 0
  // Le texte écrit dans le niveau dit « appuie sur + » : on le garde seulement dans ce sens-là
  if (v < want) return { sel: `${row} .stepper-btn:last-child`, text: s.t || t('guide.more', { n: want }), up: true }
  return { sel: `${row} .stepper-btn:first-child`, text: t('guide.less', { n: want }), up: true }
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
      <span className="guide-spot" style={{ left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10 }} />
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
