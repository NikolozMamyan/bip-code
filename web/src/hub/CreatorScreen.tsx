import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { api } from '../api/client'
import type { Creation, Puzzle } from '../api/types'
import { Board } from '../game/Board'
import { TutorialGame } from '../game/TutorialGame'
import type { BlockKind, CondKey, LevelDefinition } from '../game/types'
import type { PuzzleSession } from '../game/useTutorial'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'
import { ShareButton } from './ShareButton'
import { Contests } from './Contests'
import { collectionLink, puzzleLink, useCollections, useContests, useCreateDuel, useCreations, useLibrary } from './useArena'
import { goTo } from './useScreen'
import { Empty, Icon, IconButton, Tabs } from './ui'
import { useTab } from './useTab'

/** Créateur : mes missions, la bibliothèque validée, et l'éditeur (#creator/edit). */
export function CreatorScreen({ param }: { param: string }) {
  return param === 'edit' ? <Editor /> : <Lists />
}

function Lists() {
  const { t } = useTrans()
  const [tab, setTab] = useTab<'mine' | 'library' | 'collections' | 'contest'>('creator', 'mine')
  const mine = useCreations()
  const library = useLibrary()
  const contests = useContests().data ?? []
  const open = contests.filter((c) => c.state === 'open' && !c.mine).length
  // Remix : le plateau d'une création devient le point de départ d'une nouvelle mission (à renommer et réussir soi-même)
  const remix = useMutation({
    mutationFn: (c: Creation) => api<Puzzle>(`/puzzles/${c.code}`),
    onSuccess: (p) => {
      const d = p.definition
      const traps = d.worlds[0]?.trapsAt ?? []
      const grid = d.map.map((r, y) => [...r].map((ch, x) => (traps.some(([a, b]) => a === x && b === y) ? '^' : ch)).join(''))
      localStorage.setItem(KEY, JSON.stringify({ ...BLANK, grid, start: d.start, dir: d.dir ?? 0, doorCode: d.doorCode ?? 42, palette: PALETTE.filter((k) => d.palette.includes(k)) }))
      goTo('creator', 'edit')
    },
  })
  return (
    <div className="hub creator">
      <HubTop title={t('creator.title')} info={t({ mine: 'creator.intro', library: 'creator.libraryHint', collections: 'collection.hint', contest: 'contest.hint' }[tab])} />
      <div className="hub-scroll">
        <Tabs value={tab} onChange={setTab} tabs={[{ id: 'mine', icon: 'creator', label: t('creator.mine') }, { id: 'library', icon: 'book', label: t('creator.library') }, { id: 'collections', icon: 'box', label: t('collection.tab') },
          // Sans concours, pas d'onglet vide
          ...(contests.length ? [{ id: 'contest' as const, icon: 'trophy' as const, label: t('contest.tab'), count: open }] : [])]} />
        {tab === 'collections' && <Collections />}
        {tab === 'contest' && <Contests />}
        {tab === 'mine' && (
          <>
            <button className="hov btn-primary ui-wide" onClick={() => goTo('creator', 'edit')}><Icon name="plus" size={20} />{t('creator.new')}</button>
            {mine.isError && <p className="form-error" role="alert">{mine.error.message}</p>}
            {mine.data?.length === 0 && <Empty icon="creator" text={t('creator.mineEmpty')} />}
            {mine.data?.map((c) => <Mine key={c.code} c={c} />)}
          </>
        )}
        {tab === 'library' && (
          <>
            {remix.isError && <p className="form-error" role="alert">{remix.error.message}</p>}
            {library.isError && <p className="form-error" role="alert">{library.error.message}</p>}
            {library.data?.length === 0 && <Empty icon="book" text={t('creator.libraryEmpty')} />}
            {library.data?.map((c) => (
              <div key={c.code} className="ui-item">
                <button className="tap ui-item-main" onClick={() => goTo('puzzle', c.code)}><span className="ui-ico m-creator"><Icon name="play" /></span><span className="ui-row-text"><b>{c.name}</b><small>{c.author ?? t('arena.unknown')}</small></span></button>
                <button className="tap adm-chip" disabled={remix.isPending} onClick={() => remix.mutate(c)}>{t('creator.remix')}</button>
              </div>
            ))}
            {library.hasNextPage && <button className="hov btn-sec ui-wide" disabled={library.isFetchingNextPage} onClick={() => library.fetchNextPage()}>{t(library.isFetchingNextPage ? 'common.loading' : 'creator.more')}</button>}
          </>
        )}
      </div>
    </div>
  )
}

function Collections() {
  const { t } = useTrans()
  const { data, isError, error } = useCollections()
  return (
    <>
      <button className="hov btn-primary ui-wide" onClick={() => goTo('collection', 'new')}><Icon name="plus" size={20} />{t('collection.new')}</button>
      {isError && <p className="form-error" role="alert">{error.message}</p>}
      {data?.length === 0 && <Empty icon="box" text={t('collection.mineEmpty')} />}
      {data?.map((c) => (
        <div key={c.code} className="ui-item">
          <button className="tap ui-item-main" onClick={() => goTo('collection', c.code)}><span className="ui-ico m-creator"><Icon name="box" /></span><span className="ui-row-text"><b>{c.name}</b><small>{t('collection.count', { count: c.missions })}</small></span></button>
          <ShareButton icon text={t('collection.shareText', { name: c.name })} url={collectionLink(c.code)} label={t('creator.share')} />
        </div>
      ))}
    </>
  )
}

function Mine({ c }: { c: Creation }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const duel = useCreateDuel()
  const share = useMutation({
    mutationFn: (library: boolean) => api(`/creations/${c.code}`, { method: 'PATCH', body: { library } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['creations'] }),
  })
  return (
    <div className="ui-item">
      <button className="tap ui-item-main" disabled={c.status === 'hidden'} onClick={() => goTo('puzzle', c.code)}>
        <span className="ui-ico m-creator"><Icon name="play" /></span>
        <span className="ui-row-text"><b>{c.name}</b><small>{t(`creator.status.${c.status}`)}{c.players > 0 && ` · ${t('daily.players', { count: c.players })}`}</small></span>
      </button>
      {c.status !== 'hidden' && (
        <>
          <ShareButton icon text={t('creator.shareText', { name: c.name })} url={puzzleLink(c.code)} label={t('creator.share')} />
          <IconButton icon="arena" label={t('arena.challenge')} disabled={duel.isPending} onClick={() => duel.mutate([{ puzzle: c.code }])} />
          {!user?.guest && <button className="link-btn" disabled={share.isPending} onClick={() => share.mutate(c.status === 'private')}>{t(c.status === 'private' ? 'creator.propose' : 'creator.withdraw')}</button>}
        </>
      )}
      {(share.isError || duel.isError) && <p className="form-error" role="alert">{(share.error ?? duel.error)!.message}</p>}
    </div>
  )
}

/* ---------- Éditeur ---------- */

const TOOLS = ['.', ' ', '#', 'E', 'c', '^', 'D', 'B'] as const
type Tool = (typeof TOOLS)[number]
const PALETTE: BlockKind[] = ['move', 'left', 'right', 'jump', 'repeat', 'loopwhile', 'cond', 'setvar', 'open', 'list', 'append', 'reverse', 'item', 'foreach', 'movex']
const CONDS: CondKey[] = ['trapA', 'clearA', 'wallA', 'notArr']
const LIMITS = { w: [2, 12], h: [1, 8] } as const

interface Sketch {
  name: string
  /** une chaîne par ligne ; « ^ » : piège */
  grid: string[]
  start: [number, number]
  dir: number
  doorCode: number
  palette: BlockKind[]
}
const BLANK: Sketch = { name: '', grid: ['......', '......', '......', '.....E'], start: [0, 0], dir: 0, doorCode: 42, palette: ['move', 'left', 'right', 'repeat'] }
const KEY = 'bipcode.creator'

function readSketch(): Sketch {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Sketch>
    return Array.isArray(s.grid) && Array.isArray(s.start) && Array.isArray(s.palette) ? { ...BLANK, ...s } : BLANK
  } catch {
    return BLANK
  }
}

const trapsOf = (grid: string[]) => grid.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === '^' ? [[x, y] as [number, number]] : [])))

function Editor() {
  const { t } = useTrans()
  const client = useQueryClient()
  const [s, setSketch] = useState(readSketch)
  const [tool, setTool] = useState<Tool>('#')
  const [testing, setTesting] = useState(false)
  const set = (patch: Partial<Sketch>) => setSketch((old) => {
    const next = { ...old, ...patch }
    localStorage.setItem(KEY, JSON.stringify(next))
    return next
  })
  const w = s.grid[0].length
  const h = s.grid.length
  // Au clavier : une seule case dans l'ordre de Tab, les flèches passent de l'une à l'autre
  const gridRef = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState(s.start)
  const [cx, cy] = [Math.min(cursor[0], w - 1), Math.min(cursor[1], h - 1)]
  const onGridKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: [cx - 1, cy], ArrowRight: [cx + 1, cy], ArrowUp: [cx, cy - 1], ArrowDown: [cx, cy + 1], Home: [0, cy], End: [w - 1, cy] }[e.key]
    if (!to) return
    e.preventDefault()
    gridRef.current?.children[to[1]]?.querySelectorAll('button')[to[0]]?.focus()
  }
  // Dernier changement, pour les lecteurs d'écran
  const [note, setNote] = useState('')
  const cellText = (x: number, y: number, what: Tool, dir: number) =>
    t('creator.cell', { x: x + 1, y: y + 1, what: what === 'B' ? t('board.bipHere', { dir: t(`board.dir.${dir}`) }) : t(`creator.tool.${TOOL_NAMES[what]}`) })

  const paint = (x: number, y: number) => {
    const onBip = s.start[0] === x && s.start[1] === y
    setNote(onBip && tool !== 'B' ? t('creator.bipThere') : cellText(x, y, tool, onBip ? (s.dir + 1) % 4 : s.dir))
    if (tool === 'B') {
      if (onBip) set({ dir: (s.dir + 1) % 4 })
      else set({ start: [x, y], grid: s.grid.map((r, j) => (j === y ? r.slice(0, x) + '.' + r.slice(x + 1) : r)) })
      return
    }
    if (onBip) return
    set({
      // Une seule sortie et une seule porte : la nouvelle remplace l'ancienne
      grid: s.grid.map((r, j) => [...r].map((ch, i) => (i === x && j === y ? tool : (tool === 'E' || tool === 'D') && ch === tool ? '.' : ch)).join('')),
      ...(tool === 'D' && { palette: PALETTE.filter((k) => s.palette.includes(k) || k === 'open' || k === 'setvar') }),
    })
  }
  const resize = (nw: number, nh: number) => {
    if (nw < LIMITS.w[0] || nw > LIMITS.w[1] || nh < LIMITS.h[0] || nh > LIMITS.h[1]) return
    const grid = Array.from({ length: nh }, (_, y) => (s.grid[y] ?? '.'.repeat(nw)).slice(0, nw).padEnd(nw, '.'))
    const start: [number, number] = [Math.min(s.start[0], nw - 1), Math.min(s.start[1], nh - 1)]
    setNote(t('creator.size', { w: nw, h: nh }))
    set({ grid: grid.map((r, y) => (y === start[1] ? r.slice(0, start[0]) + '.' + r.slice(start[0] + 1) : r)), start })
  }

  const def = useMemo<LevelDefinition>(() => {
    const traps = trapsOf(s.grid)
    return {
      map: s.grid.map((r) => r.replaceAll('^', '.')), start: s.start, dir: s.dir, palette: s.palette, conds: s.palette.includes('cond') ? CONDS : [],
      worlds: [traps.length ? { trapsAt: traps } : {}], ...(s.grid.join('').includes('D') && { doorCode: s.doorCode }),
    }
  }, [s])
  const hasExit = s.grid.join('').includes('E')
  const nameOk = s.name.trim().length >= 3

  const session = useMemo<PuzzleSession | undefined>(() => {
    if (!testing) return undefined
    const mission = t('creator.mission') + (def.doorCode === undefined ? '' : ` ${t('creator.doorIs', { code: def.doorCode })}`)
    const puzzle: Puzzle = {
      slug: 'creation', track: 'world1', position: 1, optimalBlocks: 60, maxBlocks: null, definition: def, source: 'creator', mode: null, family: null, difficulty: 1, result: null,
      content: { num: '★', concept: '', name: s.name, sector: t('creator.test'), color: '#5FD3FF', intro: t('creator.testIntro'), mission, conceptTitle: '', conceptText: '', example: [], learned: t('creator.saved'), hints: [], checks: [{ t: mission, rule: { type: 'won' } }] },
    }
    let code = ''
    return {
      puzzle,
      title: t('creator.test'),
      nextLabel: t('creator.seeMine'),
      // Réussir sa mission la valide et l'enregistre ; les essais suivants ne font qu'améliorer le record
      submit: async (program) => {
        if (code) return api(`/puzzles/${code}/completions`, { method: 'POST', body: { program } })
        const { map, start, dir, doorCode, palette, worlds } = def
        const r = await api<{ code: string }>('/creations', { method: 'POST', body: { name: s.name, map, start, dir, doorCode, palette, traps: worlds[0].trapsAt ?? [], program } })
        code = r.code
        localStorage.removeItem(KEY)
        client.invalidateQueries({ queryKey: ['creations'] })
        return { newBadges: [], stars: 3, blockCount: 0, firstCompletion: true, newBest: true }
      },
      onNext: () => goTo('creator', '', true),
      onBack: () => setTesting(false),
    }
  }, [testing, def, s.name, t, client])

  if (session) return <TutorialGame session={session} />
  return (
    <div className="hub creator">
      <HubTop title={t('creator.editor')} info={t('creator.editorHint')} />
      <div className="hub-scroll">
        <label className="v2-field">{t('creator.name')}
          <input className="v2-input" value={s.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder={t('creator.namePlaceholder')} autoComplete="off" />
        </label>
        <div className="creator-tools" role="group" aria-label={t('creator.tools')}>
          {TOOLS.map((k) => <button key={k} className={`tap creator-tool${tool === k ? ' on' : ''}`} aria-pressed={tool === k} onClick={() => setTool(k)}><span aria-hidden="true">{TOOL_ICONS[k]}</span>{t(`creator.tool.${TOOL_NAMES[k]}`)}</button>)}
        </div>
        <div className="creator-board" style={{ aspectRatio: `${w} / ${h}` }}>
          <div className="creator-preview" aria-hidden="true"><Fit w={w} h={h}>{(scale) => <Board def={def} world={def.worlds[0]} frame={null} moveMs={0} fx="" fxKey="" scale={scale} />}</Fit></div>
          <div className="creator-grid" role="grid" aria-label={t('creator.board')} ref={gridRef} onKeyDown={onGridKey} style={{ gridTemplateColumns: `repeat(${w}, 1fr)` }}>
            {s.grid.map((r, y) => (
              <div key={y} role="row">
                {[...r].map((ch, x) => {
                  const bip = s.start[0] === x && s.start[1] === y
                  return <button key={x} role="gridcell" tabIndex={x === cx && y === cy ? 0 : -1} onFocus={() => setCursor([x, y])} onClick={() => paint(x, y)} aria-label={cellText(x, y, bip ? 'B' : (ch as Tool), s.dir)} />
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="sr-only" role="status">{note}</div>
        <div className="v2-row">
          <span>{t('creator.width')}</span><button className="tap adm-chip" onClick={() => resize(w - 1, h)} aria-disabled={w <= LIMITS.w[0]} aria-label={t('creator.narrower')}>−</button><b>{w}</b><button className="tap adm-chip" onClick={() => resize(w + 1, h)} aria-disabled={w >= LIMITS.w[1]} aria-label={t('creator.wider')}>+</button>
          <span>{t('creator.height')}</span><button className="tap adm-chip" onClick={() => resize(w, h - 1)} aria-disabled={h <= LIMITS.h[0]} aria-label={t('creator.shorter')}>−</button><b>{h}</b><button className="tap adm-chip" onClick={() => resize(w, h + 1)} aria-disabled={h >= LIMITS.h[1]} aria-label={t('creator.taller')}>+</button>
          {def.doorCode !== undefined && (
            <label className="v2-row">{t('creator.doorCode')}
              <input className="v2-input mono" type="number" min={0} max={999} value={s.doorCode} onChange={(e) => set({ doorCode: Math.max(0, Math.min(999, Math.round(Number(e.target.value) || 0))) })} />
            </label>
          )}
        </div>
        <details className="ui-fold">
          <summary><b>{t('creator.blocks')}</b><i className="mode-dot">{s.palette.length}</i></summary>
          <div className="adm-chips">
            {PALETTE.map((k) => {
              const needed = k === 'move' || (def.doorCode !== undefined && (k === 'open' || k === 'setvar'))
              const on = s.palette.includes(k)
              return <button key={k} className={`tap adm-chip${on ? ' on' : ''}`} aria-pressed={on} disabled={needed} onClick={() => set({ palette: PALETTE.filter((p) => (p === k ? !on : s.palette.includes(p))) })}>{t(`blocks.${k}.label`)}</button>
            })}
          </div>
        </details>
        {(!hasExit || !nameOk) && <p className="adm-hint" id="creator-hint">{t(!nameOk ? 'creator.needName' : 'creator.needExit')}</p>}
        <div className="v2-row">
          <button className="hov btn-primary with-ico" aria-disabled={!hasExit || !nameOk} aria-describedby={hasExit && nameOk ? undefined : 'creator-hint'} onClick={() => { if (hasExit && nameOk) setTesting(true) }}><Icon name="play" size={20} />{t('creator.tryIt')}</button>
          <button className="link-btn" onClick={() => set(BLANK)}>{t('creator.reset')}</button>
        </div>
      </div>
    </div>
  )
}

const TOOL_ICONS: Record<Tool, string> = { '.': '⬜', ' ': '🕳️', '#': '🧱', E: '🎯', c: '💎', '^': '🔺', D: '🚪', B: '🤖' }
const TOOL_NAMES: Record<Tool, string> = { '.': 'floor', ' ': 'void', '#': 'wall', E: 'exit', c: 'crystal', '^': 'trap', D: 'door', B: 'bip' }

/** Échelle du plateau pour remplir la largeur disponible. */
function Fit({ w, h, children }: { w: number; h: number; children: (scale: number) => React.ReactNode }) {
  const [width, setWidth] = useState(0)
  return (
    <div className="creator-fit" ref={(el) => {
      if (!el) return
      const o = new ResizeObserver(() => setWidth(el.clientWidth))
      o.observe(el)
      return () => o.disconnect()
    }}>
      {width > 0 && children(Math.min(width / (w * CELL), (width * h) / w / (h * CELL)))}
    </div>
  )
}
const CELL = 60
