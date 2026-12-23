import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { BlockIcon } from '../components/Icons'
import { logEvent } from '../events'
import { useTrans } from '../i18n/useTrans'
import { BLOCKS, CAT_COLOR } from './blocks'
import { blockText, lineMap, lineText, placeText, stepDest, WITH_NUMBER, type DropDest } from './program'
import { NumInput } from './NumInput'
import { revealInScroller } from './scroll'
import { PythonEditor, type Written } from './PythonEditor'
import type { Block, BlockKind, Branch, CondKey, Program, Target } from './types'

export interface ProgramActions {
  add: (k: BlockKind) => void
  remove: (id: string) => void
  /** glisser-déposer : déplace un bloc (et son contenu) */
  move: (id: string, dest: DropDest) => void
  bump: (id: string, delta: number) => void
  setVal: (id: string, v: number) => void
  setList: (id: string, l: number[]) => void
  cycle: (id: string) => void
  setTarget: (t: Target) => void
  clear: () => void
  /** programme écrit en Python */
  replace: (prog: Program) => void
  toggleBreakpoint: (id: string) => void
}

const dropKey = (d: DropDest) => JSON.stringify(d)

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  let p = el?.parentElement ?? null
  while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement
  return p
}

/** Blocs disponibles du niveau. */
export function Palette({ palette, busy, onAdd, onHelp, onHover, className = 'palette' }: { palette: BlockKind[]; busy: boolean; onAdd: (k: BlockKind) => void; onHelp?: () => void; onHover?: (k: BlockKind | null) => void; className?: string }) {
  const { t } = useTrans()
  return (
    <div className={`${className}${palette.length > 6 ? ' dense' : ''}`}>
      {palette.map((k) => {
        const d = BLOCKS[k]
        return (
          <button key={k} data-block={k} className="hov tap pal-btn" onClick={() => onAdd(k)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHover?.(k) }} onPointerLeave={() => onHover?.(null)} aria-disabled={busy} title={t(`blocks.${k}.desc`)} style={{ background: CAT_COLOR[d.cat] }}>
            <span className="pal-icon"><BlockIcon def={d} size={26} strokeWidth={2.3} /></span>
            <span className="pal-text">
              <span className="pal-desc">{t(`blocks.${k}.desc`)}</span>
              <span className="pal-label">{t(`blocks.${k}.label`)}</span>
            </span>
          </button>
        )
      })}
      {onHelp && (
        <button className="hov tap pal-help" onClick={onHelp} title={t('intro.help')} aria-label={t('intro.help')}>
          <span aria-hidden="true">?</span>
        </button>
      )}
    </div>
  )
}

interface ListProps {
  prog: Program
  target: Target
  activeId: string | null
  busy: boolean
  actions: ProgramActions
  emptyText: string
  /** blocs déjà exécutés pendant le passage en cours */
  trail?: Set<string>
  /** bloc où Bip a échoué */
  errId?: string | null
  palette: BlockKind[]
  conds: CondKey[]
  breakpoints: Set<string>
  /** mission à écrire en Python : pas de vue en blocs */
  written?: Written
}

/** Blocs dont le nombre se règle avec − et +. */
const hasNumber = (b: Block) => ['move', 'wait', 'repeat', 'append', 'item', 'calc', 'setr', 'callx'].includes(b.k) || WITH_NUMBER.includes(b.c)

/** Rails de couleur à gauche : on voit d'un coup d'œil ce qui est dans une boucle ou un si (comme les blocs en C de Scratch). */
function Rails({ colors }: { colors: string[] }) {
  if (!colors.length) return null
  return (
    <span className="rails" aria-hidden="true">
      {colors.map((c, i) => <i key={i}><b style={{ background: c }} /></i>)}
    </span>
  )
}

/** Le programme, ligne par ligne, avec les emplacements « + insérer ici ». */
export function ProgramList({ prog, target, activeId, busy, actions, emptyText, trail, errId, palette, conds, breakpoints, written }: ListProps) {
  const { t, tm } = useTrans()
  const lines = lineMap(prog)
  const rowRefs = useRef(new Map<string, HTMLDivElement>())
  const listRef = useRef<HTMLDivElement>(null)
  // Glisser-déposer à la souris ou au doigt, par la poignée du bloc
  const [drag, setDrag] = useState<{ id: string; label: string; color: string; x: number; y: number } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  // Vue « Python » : le même programme en vrai code, modifiable. Le choix est gardé d'une mission à l'autre.
  const [py, setPy] = useState(() => localStorage.getItem('bipcode.view') === 'python')
  const setView = (on: boolean) => { localStorage.setItem('bipcode.view', on ? 'python' : 'blocks'); setPy(on) }

  const startDrag = (e: ReactPointerEvent, b: Block) => {
    if (busy || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault()
    const sx = e.clientX
    const sy = e.clientY
    const label = tm(blockText(b))
    const color = CAT_COLOR[BLOCKS[b.k].cat]
    let started = false
    let dest: DropDest | null = null
    const scroller = scrollParent(listRef.current)
    const onMove = (ev: PointerEvent) => {
      if (!started && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return
      started = true
      setDrag({ id: b.id, label, color, x: ev.clientX, y: ev.clientY })
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-drop]')
      const key = el?.dataset.drop ?? null
      dest = key ? (JSON.parse(key) as DropDest) : null
      setOver(key)
      // Défilement automatique près des bords de la liste
      if (scroller) {
        const r = scroller.getBoundingClientRect()
        if (ev.clientY < r.top + 40) scroller.scrollBy({ top: -14 })
        else if (ev.clientY > r.bottom - 40) scroller.scrollBy({ top: 14 })
      }
    }
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      if (started && dest) actions.move(b.id, dest)
      setDrag(null)
      setOver(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  // Au clavier : le clavier suit le bloc déplacé, et passe au voisin d'un bloc supprimé
  const focusRow = (id: string | undefined) => {
    const el = id ? rowRefs.current.get(id)?.querySelector<HTMLElement>('.blk-handle') : listRef.current?.querySelector<HTMLElement>('.slot')
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'nearest' })
  }
  const moveBy = (b: Block, way: -1 | 1) => {
    const dest = busy ? null : stepDest(prog, b.id, way)
    if (dest) actions.move(b.id, dest)
  }
  const removeRow = (b: Block) => {
    if (busy) return
    const ids = [...lines.keys()]
    const at = ids.indexOf(b.id)
    focusRow(ids[at + lineMap([b]).size] ?? ids[at - 1])
    actions.remove(b.id)
  }
  const onHandleKey = (e: ReactKeyboardEvent, b: Block) => {
    if (e.ctrlKey || e.metaKey) return
    const way = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (way && e.altKey) {
      moveBy(b, way)
      requestAnimationFrame(() => focusRow(b.id))
    } else if (way) {
      const ids = [...lines.keys()]
      const to = ids[ids.indexOf(b.id) + way]
      if (to) focusRow(to)
    } else if (e.key === 'Delete' || e.key === 'Backspace') removeRow(b)
    else if (hasNumber(b) && ['+', '=', '-'].includes(e.key)) actions.bump(b.id, e.key === '-' ? -1 : 1)
    else return
    e.preventDefault()
  }

  // Après un changement du programme, l'emplacement choisi (« prochain bloc ici ») reste à l'écran
  const shownProg = useRef(prog)
  useEffect(() => {
    if (shownProg.current === prog) return
    shownProg.current = prog
    requestAnimationFrame(() => revealInScroller(listRef.current?.querySelector('.slot.on')))
  }, [prog])

  // Garde la ligne en cours d'exécution (ou fautive) visible, utile sur petit écran
  useEffect(() => {
    if (activeId) revealInScroller(rowRefs.current.get(activeId))
  }, [activeId])
  useEffect(() => {
    if (errId) requestAnimationFrame(() => revealInScroller(rowRefs.current.get(errId)))
  }, [errId])

  // Branche déjà remplie et pas choisie : l'emplacement se réduit à une fine ligne « + » (la liste reste lisible)
  const slot = (rails: string[], tg: Target, label: string, filled = false) => {
    const on = target ? tg !== null && target.id === tg.id && target.br === tg.br : tg === null
    const mini = filled && !on
    return (
      <div key={`slot-${tg ? `${tg.id}-${tg.br}` : 'root'}`} className={`row${over === dropKey({ target: tg }) ? ' drop-in' : ''}`} data-drop={dropKey({ target: tg })}>
        <span className="ln" />
        <div className="row-body">
          <Rails colors={rails} />
          <button className={`slot${on ? ' on' : ''}${mini ? ' mini' : ''}`} title={mini ? label : undefined} data-slot={tg?.br ?? 'end'} data-target={tg ? `${tg.id}-${tg.br}` : 'end'} onClick={() => actions.setTarget(tg)} aria-disabled={busy} aria-pressed={on}>
            {on ? t('program.slotHere') : mini ? '+' : label}<span className="sr-only">{tm(placeText(prog, tg))}</span>
          </button>
        </div>
      </div>
    )
  }

  const stepper = (b: Block) => (
    <span className="stepper">
      <button className="stepper-btn" onClick={() => actions.bump(b.id, -1)} aria-label={t('program.decrease')} aria-disabled={busy}>−</button>
      <span className="stepper-val">{b.k === 'item' || b.k === 'setr' ? b.v : b.n}</span>
      <button className="stepper-btn" onClick={() => actions.bump(b.id, 1)} aria-label={t('program.increase')} aria-disabled={busy}>+</button>
    </span>
  )
  // Liste : une case par nombre, modifiable ; + et − ajoutent ou retirent la dernière
  const listBox = (b: Block) => {
    const l = b.l ?? []
    return (
      <span className="list-box">
        {l.map((v, i) => (
          <input key={i} className="num list-num" type="number" inputMode="numeric" min={1} max={9} value={v} readOnly={busy} aria-label={t('program.listItem', { i })}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              // Le dernier chiffre tapé remplace l'ancien, où que soit le curseur : une case contient un nombre de 1 à 9
              const n = Number(((e.nativeEvent as InputEvent).data ?? e.target.value).slice(-1))
              if (n) actions.setList(b.id, l.map((x, j) => (j === i ? n : x)))
            }} />
        ))}
        <button className="stepper-btn" onClick={() => { if (l.length) actions.setList(b.id, l.slice(0, -1)) }} aria-label={t('program.listLess')} aria-disabled={busy || !l.length}>−</button>
        <button className="stepper-btn" onClick={() => { if (l.length < 8) actions.setList(b.id, [...l, 1]) }} aria-label={t('program.listMore')} aria-disabled={busy || l.length >= 8}>+</button>
      </span>
    )
  }
  const condBtn = (b: Block) => (
    <>
    <button className="cond-btn" onClick={() => actions.cycle(b.id)} aria-label={`${t('program.changeCond')} : ${t(`code.cond.${b.c}`, { n: b.n ?? 0 })}`} title={t('program.changeCond')} aria-disabled={busy}>
      {WITH_NUMBER.includes(b.c) ? t(`code.condPre.${b.c}`) : t(`code.cond.${b.c}`)}
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFD9CC" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />
      </svg>
    </button>
    {WITH_NUMBER.includes(b.c) && stepper(b)}
    </>
  )
  // Calcul : toucher le signe pour en changer
  const calcBox = (b: Block) => (
    <>
      <button className="cond-btn op-btn" onClick={() => actions.cycle(b.id)} aria-label={t('program.changeOp', { op: b.op ?? '+' })} title={t('program.changeOp', { op: b.op ?? '+' })} aria-disabled={busy}>{b.op}</button>
      {stepper(b)}
    </>
  )

  const renderList = (list: Program, rails: string[], out: ReactNode[]) => {
    for (const b of list) {
      const def = BLOCKS[b.k]
      let pre = t(`code.${b.k}`)
      let mid: ReactNode = null
      let post = ''
      if (b.k === 'move') { pre = t('code.movePre'); mid = stepper(b); post = ')' }
      else if (b.k === 'wait') { pre = t('code.waitPre'); mid = stepper(b); post = ')' }
      else if (b.k === 'repeat') { pre = t('code.repeatPre'); mid = stepper(b); post = t('code.repeatPost') }
      else if (b.k === 'list') { pre = t('code.listPre'); mid = listBox(b); post = ']' }
      else if (b.k === 'append') { pre = t('code.appendPre'); mid = stepper(b); post = ')' }
      else if (b.k === 'callx') { pre = t('code.callxPre'); mid = stepper(b); post = ')' }
      else if (b.k === 'item') { pre = t('code.itemPre'); mid = stepper(b); post = ']' }
      else if (b.k === 'calc') { pre = t('code.calcPre'); mid = calcBox(b) }
      else if (b.k === 'setr') { pre = t('code.setrPre'); mid = stepper(b) }
      else if (b.k === 'setvar') {
        pre = t('code.setvarPre')
        mid = (
          <NumInput className="num" value={b.v ?? 0} readOnly={busy} onChange={(v) => actions.setVal(b.id, v)} label={t('program.valueLabel')} />
        )
      }
      else if (b.k === 'cond') { pre = t('code.ifPre'); mid = condBtn(b); post = ':' }
      else if (b.k === 'loopwhile') { pre = t('code.whilePre'); mid = condBtn(b); post = ':' }

      out.push(
        <div
          key={b.id}
          className={`row row-block${over === dropKey({ before: b.id }) ? ' drop-before' : ''}${drag?.id === b.id ? ' dragging' : ''}${trail?.has(b.id) && activeId !== b.id ? ' done' : ''}${errId === b.id ? ' err' : ''}`}
          data-drop={dropKey({ before: b.id })}
          data-id={b.id}
          role="group"
          aria-label={tm(lineText(prog, b.id))}
          ref={(el) => { if (el) rowRefs.current.set(b.id, el); else rowRefs.current.delete(b.id) }}
        >
          <button className={`ln${breakpoints.has(b.id) ? ' bp' : ''}`} onClick={() => actions.toggleBreakpoint(b.id)} aria-pressed={breakpoints.has(b.id)} aria-label={t('program.breakpointLine', { n: lines.get(b.id) ?? 0 })} title={t('program.breakpoint')}>{lines.get(b.id)}</button>
          <div className="row-body">
            <Rails colors={rails} />
            <div className={`blk blk-box${activeId === b.id ? ' act' : ''}`} style={{ background: CAT_COLOR[def.cat] }}>
              <button className="blk-handle" onPointerDown={(e) => startDrag(e, b)} onKeyDown={(e) => onHandleKey(e, b)} title={t('program.drag')} aria-label={t('program.handle')} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Delete" aria-disabled={busy}>
                <span className="blk-grip">⠿</span>
                <span className="blk-icon"><BlockIcon def={def} size={22} strokeWidth={2.4} /></span>
              </button>
              <span className="blk-txt">{pre}</span>
              {mid}
              {post && <span className="blk-txt">{post}</span>}
              <button className="del-btn" onClick={() => removeRow(b)} aria-label={t('program.remove')} aria-disabled={busy}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#16123A" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              {/* Lecteurs d'écran, téléphone compris : déplacer sans glisser */}
              <button className="sr-only" tabIndex={-1} onClick={(e) => { e.currentTarget.focus(); moveBy(b, -1) }}>{t('program.moveUp')}</button>
              <button className="sr-only" tabIndex={-1} onClick={(e) => { e.currentTarget.focus(); moveBy(b, 1) }}>{t('program.moveDown')}</button>
            </div>
          </div>
        </div>,
      )
      const inner = [...rails, CAT_COLOR[def.cat]]
      const branch = (br: Branch, label: string) => {
        renderList(b[br] ?? [], inner, out)
        out.push(slot(inner, { id: b.id, br }, label, (b[br]?.length ?? 0) > 0))
      }
      if (b.k === 'repeat' || b.k === 'loopwhile' || b.k === 'foreach') branch('body', t('program.slotLoop'))
      if (b.k === 'func' || b.k === 'funcx') branch('body', t('program.slotFunc'))
      if (b.k === 'cond') {
        branch('then', t('program.slotThen'))
        out.push(
          <div key={`${b.id}-else`} className="row row-else">
            <span className="ln" />
            <div className="row-body">
              <Rails colors={rails} />
              <span className="else-tag">{t('code.else')}</span>
            </div>
          </div>,
        )
        branch('other', t('program.slotElse'))
      }
    }
  }

  const rows: ReactNode[] = []
  renderList(prog, [], rows)
  rows.push(slot([], null, t('program.slotEnd')))

  const switcher = (
    <div className="view-switch" role="group" aria-label={t('program.viewLabel')}>
      <button className={!py ? 'on' : ''} onClick={() => setView(false)} aria-pressed={!py}>{t('program.viewBlocks')}</button>
      <button className={py ? 'on' : ''} onClick={() => { if (!py) logEvent('python_view_opened', { mode: 'adventure' }); setView(true) }} aria-pressed={py}>Python</button>
    </div>
  )

  if (py || written) {
    return (
      <div className="prog prog-py">
        {!written && switcher}
        <PythonEditor written={written} prog={prog} palette={palette} conds={conds} busy={busy} activeId={activeId} trail={trail} errId={errId}
          breakpoints={breakpoints} onChange={actions.replace} onBreakpoint={actions.toggleBreakpoint} />
      </div>
    )
  }

  return (
    <div className={`prog${drag ? ' is-dragging' : ''}`} ref={listRef}>
      {switcher}
      {prog.length === 0 && (
        <div className="prog-empty">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#5B5596" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 6l-6 6 6 6" />
            <path d="M16 6l6 6-6 6" />
          </svg>
          <span className="prog-empty-title">{t('program.emptyTitle')}</span>
          <span className="prog-empty-text">{emptyText}</span>
        </div>
      )}
      {rows}
      {drag && (
        <div className="drag-ghost mono" style={{ left: drag.x, top: drag.y, background: drag.color }} aria-hidden="true">{drag.label}</div>
      )}
    </div>
  )
}
