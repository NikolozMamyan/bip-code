import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { DuelBlock, DuelEvent, DuelFrame, DuelSnap, Versus } from '../api/types'
import { BlockIcon } from '../components/Icons'
import { BLOCKS, SPEEDS } from '../game/blocks'
import { DIRS } from '../game/engine'
import { toPython } from '../game/python'
import { play, type Sfx } from '../game/sfx'
import { useFitScale } from '../game/useFitScale'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { BipFigure } from './BipFigure'
import { aimBlock, reach, sight, turned, type Aim } from './duelAim'
import { ShareButton } from './ShareButton'
import { useCreateVersus, useVersus, versusLink } from './useArena'
import { goTo } from './useScreen'
import { Icon } from './ui'

const MS = SPEEDS[1]

/** Duel coup par coup : même carte, un Bip chacun, un bloc par tour. Le serveur juge chaque coup ; ici on l'anime. */
export function VersusScreen({ code }: { code: string }) {
  const { t } = useTrans()
  const client = useQueryClient()
  const { data: v, isError, error } = useVersus(code)
  const again = useCreateVersus()
  const act = useMutation({
    mutationFn: (a: { join: true } | { block: DuelBlock } | { forfeit: true }) =>
      api<Versus>(`/versus/${encodeURIComponent(code)}/${'join' in a ? 'join' : 'forfeit' in a ? 'forfeit' : 'moves'}`, { method: 'POST', body: 'block' in a ? { block: a.block } : undefined }),
    onSuccess: (r) => {
      client.setQueriesData({ queryKey: ['versus', code] }, r)
      client.invalidateQueries({ queryKey: ['versus'] })
      client.invalidateQueries({ queryKey: ['versus-list'] })
    },
  })
  const [quit, setQuit] = useState(false)
  const { snap, frame, busy, toast } = usePlayback(v)
  // Écran « VS » au début d'un duel, une fois par duel et par onglet
  const [introSeen, setIntroSeen] = useState(() => !!sessionStorage.getItem(`vs-intro-${code}`))
  const intro = !introSeen && v?.status === 'playing' && v.seat !== null && v.moves.length === 0
  const endIntro = useCallback(() => {
    sessionStorage.setItem(`vs-intro-${code}`, '1')
    setIntroSeen(true)
  }, [code])
  // Fin du duel vue en direct : le son du résultat
  const prev = useRef(v?.status)
  useEffect(() => {
    if (prev.current === 'playing' && v?.status === 'done' && v.seat !== null) play(v.winner === v.seat || v.winner === 2 ? 'star' : 'fail')
    prev.current = v?.status
  }, [v?.status, v?.winner, v?.seat])
  const won = v?.status === 'done' && v.seat !== null && v.winner === v.seat
  const rival = v && v.seat !== null ? v.players[1 - v.seat] : null

  // Le but du jeu s'ouvre de lui-même au début d'une partie, puis sur « ? »
  const [rulesOpen, setRules] = useState<boolean | null>(null)
  const rules = rulesOpen ?? (!!v && v.seat !== null && v.moves.length < 2)
  const view = v ? flipView(v, snap ?? v.state, frame) : null
  const top = v?.seat === 1 ? 0 : 1
  const canQuit = !!v && v.status !== 'done' && (v.seat === 0 || (v.seat === 1 && v.status === 'playing'))
  // Le coup que je prépare : une case d'avance par défaut, pour voir tout de suite la démonstration ; oublié au coup suivant
  const [picked, setPicked] = useState<(Aim & { at: number }) | null>(null)
  const seat = v?.seat ?? null
  const cells = v && view && seat !== null && v.status === 'playing' && v.turn === seat && !busy && !act.isPending ? reach(view, seat, v.maxMove) : null
  const aim: Aim = picked && picked.at === v?.moves.length ? picked : { n: cells?.length ? 1 : 0, t: null }
  const setAim = (a: Aim) => { play(a.t && a.t !== aim.t ? 'turn' : 'tap'); setPicked({ ...a, at: v?.moves.length ?? 0 }) }
  const left = view ? view.snap.g.filter((h) => h === null).length : 0

  return (
    <div className="hub versus vs-screen">
      <header className="vs-bar">
        <button className="tap hub-back" onClick={() => goTo('arena')} aria-label={t('hub.back')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <h1 tabIndex={-1} data-start>{v ? v.map.name : t('versus.title')}</h1>
        {v && v.status !== 'open' && <span className="vs-bar-chip">{t('versus.turn', { n: Math.min(v.maxTurns, Math.floor(v.moves.length / 2) + 1), max: v.maxTurns })}</span>}
        {v && <span className="vs-bar-chip gems" role="img" aria-label={t('versus.goalGems', { count: left })}><Gem size={13} />{left}</span>}
        <button className="tap vs-bar-btn" onClick={() => setRules(!rules)} aria-expanded={rules} aria-label={t('versus.goal')}>?</button>
        {canQuit && <button className="tap vs-bar-btn" onClick={() => setQuit(true)} aria-label={t(v.status === 'open' ? 'versus.cancel' : 'versus.forfeit')}><Icon name="flag" size={16} /></button>}
      </header>
      {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => goTo('arena')}>{t('arena.title')}</button></p>}
      {!v && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
      {v && view && (
        <>
          <PlayerStrip v={v} seat={top as 0 | 1} snap={view.real} />
          <div className="vs-play">
            <DuelBoard v={v} view={view} plan={cells && !rules && !quit ? { cells, aim, onAim: setAim } : null} />
            {/* Pendant qu'un coup se joue, pas de « À toi de jouer » */}
            {!(v.status === 'playing' && v.turn === v.seat && (busy || act.isPending)) && <Banner key={v.moves.length} v={v} />}
            {toast && <EventToast key={toast.n} v={v} events={toast.events} />}
            {rules && <Rules v={v} onClose={() => setRules(false)} />}
          </div>
          <PlayerStrip v={v} seat={(1 - top) as 0 | 1} snap={view.real} />
          <div className="vs-dock">
            {quit ? (
              <div className="vs-quit">
                <span>{t(v.status === 'open' ? 'versus.cancelSure' : 'versus.forfeitSure')}</span>
                <button className="hov btn-sec" disabled={act.isPending} onClick={() => { setQuit(false); act.mutate({ forfeit: true }) }}>{t('versus.confirmQuit')}</button>
                <button className="link-btn" onClick={() => setQuit(false)}>{t('common.back')}</button>
              </div>
            ) : v.status === 'playing' && v.seat !== null ? (
              <Controls v={v} view={view} cells={cells} aim={aim} onAim={setAim} onPlay={(b) => { play('add'); act.mutate({ block: b }) }} />
            ) : v.status === 'open' ? (
              <div className="vs-cta">
                {v.seat === 0 && !v.players[1] && <ShareButton text={t('versus.shareText')} url={versusLink(v.code)} label={t('versus.share')} className="hov btn-primary vs-big" />}
                {v.seat === 0 && <button className="hov tap btn-sec" disabled={again.isPending} onClick={() => again.mutate({ bot: true })}>🤖 {t('versus.botMeanwhile')}</button>}
                {again.isError && <p className="form-error" role="alert">{again.error.message}</p>}
                {v.seat !== 0 && <button className="hov btn-run vs-big" disabled={act.isPending} onClick={() => act.mutate({ join: true })}><Icon name="arena" size={22} />{t('versus.join')}</button>}
                {v.seat === 1 && <button className="link-btn" disabled={act.isPending} onClick={() => act.mutate({ forfeit: true })}>{t('versus.decline')}</button>}
              </div>
            ) : v.seat !== null ? (
              <div className="vs-cta">
                {rival && v.winner !== null && <button className="hov btn-run vs-big" disabled={again.isPending} onClick={() => again.mutate({ rematch: v.code })}><Icon name="repeat" size={22} />{t('versus.rematch', { name: rival.displayName })}</button>}
                <button className={`hov ${rival && v.winner !== null ? 'btn-sec' : 'btn-run vs-big'}`} disabled={again.isPending} onClick={() => again.mutate(undefined)}><Icon name="arena" size={20} />{t('versus.again')}</button>
                {again.isError && <p className="form-error" role="alert">{again.error.message}</p>}
                <MyCode v={v} />
              </div>
            ) : null}
            {act.isError && <p className="form-error" role="alert">{act.error.message}</p>}
          </div>
          {won && <Confetti />}
          {intro && <VsIntro v={v} onDone={endIntro} />}
        </>
      )}
    </div>
  )
}

/** Un joueur : son Bip, son nom, ses vies et ses cristaux ; celui qui doit jouer brille. */
function PlayerStrip({ v, seat, snap }: { v: Versus; seat: 0 | 1; snap: DuelSnap }) {
  const { t } = useTrans()
  const p = v.players[seat]
  return (
    <div className={`vs-strip s${seat}${v.status === 'playing' && v.turn === seat ? ' on' : ''}${v.status === 'done' && v.winner === seat ? ' winner' : ''}`}>
      <span className="vs-av">
        {p ? <BipAvatar avatar={p.avatar} size={40} /> : <span className="vs-ghost" aria-hidden="true">?</span>}
        {v.status === 'done' && v.winner === seat && <span className="vs-crown" aria-hidden="true">♛</span>}
      </span>
      <span className="vs-strip-who">
        <b>{p ? (p.me ? t('versus.you') : p.displayName) : t('versus.nobody')}{p?.bot && <span className="vs-robot">🤖 {t('versus.robot')}</span>}</b>
        {p && !p.me && !p.bot && v.status !== 'done' && <small className={p.online ? 'vs-online' : ''}>{t(p.online ? 'versus.online' : 'versus.offline')}</small>}
      </span>
      {p && v.status !== 'open' && <Stats lives={snap.b[seat][3]} max={v.lives} gems={snap.g.filter((h) => h === seat).length} />}
    </div>
  )
}

/** Où en est le duel, du point de vue du joueur. */
function Banner({ v }: { v: Versus }) {
  const { t, locale } = useTrans()
  const other = v.seat === null ? null : v.players[1 - v.seat]
  const name = (seat: number) => v.players[seat]?.displayName ?? t('versus.nobody')
  let text = ''
  let tone = ''
  if (v.status === 'open') text = v.seat !== 0 ? t('versus.challenge', { name: name(0) }) : v.players[1] ? t('versus.waitingFor', { name: name(1) }) : t('versus.waiting')
  else if (v.status === 'playing') {
    if (v.seat === null) text = t('versus.watching')
    else if (v.turn === v.seat) {
      text = t('versus.yourTurn')
      tone = 'go'
    } else {
      text = other?.online ? t('versus.thinking', { name: name(1 - v.seat) }) : t('versus.later', { name: name(1 - v.seat), date: new Date(v.deadline ?? '').toLocaleDateString(locale, { day: 'numeric', month: 'short' }) })
    }
  } else {
    const mine = v.seat !== null
    text = v.winner === null ? t(v.ending === 'declined' ? 'versus.declined' : 'versus.cancelled') : v.winner === 2 ? t('versus.draw') : !mine ? t('versus.winnerIs', { name: name(v.winner) }) : v.winner === v.seat ? t('versus.win') : t('versus.lose')
    tone = v.winner === 2 ? 'draw' : mine && v.winner === v.seat ? 'win' : 'lose'
  }
  return (
    <div className={`vs-banner vs-pill${tone && ` vs-${tone}`}`} role="status">
      <strong key={text} className="pop">{text}</strong>
      {v.status === 'done' && v.winner !== null && v.ending && <span>{t(`versus.ending.${v.ending}`, { max: v.maxTurns })}</span>}
    </div>
  )
}

/** Vies et cristaux d'un joueur. */
function Stats({ lives, max, gems }: { lives: number; max: number; gems: number }) {
  const { t } = useTrans()
  return (
    <span className="vs-stats">
      <span className="vs-lives" role="img" aria-label={t('versus.livesOf', { count: lives })}>
        {Array.from({ length: max }, (_, i) => <i key={i} className={i < lives ? '' : 'lost'}>♥</i>)}
      </span>
      <span key={gems} className="vs-gems pop" role="img" aria-label={t('versus.gemsOf', { count: gems })}><Gem size={14} />{gems}</span>
    </span>
  )
}

/** Le but du jeu, en 4 lignes, par-dessus le plateau : ouvert au début, puis sur « ? ». */
function Rules({ v, onClose }: { v: Versus; onClose: () => void }) {
  const { t } = useTrans()
  return (
    <div className="vs-rules pop" role="dialog" aria-label={t('versus.goal')}>
      <h2>{t('versus.goal')}</h2>
      <ul>
        <li><span aria-hidden="true">👆</span>{t('versus.ruleMove')}</li>
        <li><span aria-hidden="true">💎</span>{t('versus.ruleGems')}</li>
        <li><span aria-hidden="true">⚡</span>{t('versus.ruleZap', { range: v.zapRange })}</li>
        <li><span aria-hidden="true">👾</span>{t('versus.ruleDrone')}</li>
        <li><span aria-hidden="true">❤️</span>{t('versus.ruleKo', { lives: v.lives })}</li>
      </ul>
      <button className="hov tap btn-run" onClick={onClose}>{t('versus.gotIt')}</button>
    </div>
  )
}

const SOUND: Partial<Record<DuelFrame['fx'], Sfx>> = { step: 'step', turn: 'turn', bump: 'bump', gem: 'crystal', zap: 'zap', boom: 'laser', hit: 'caught', drone: 'fall', home: 'whoosh' }

/**
 * Rejoue les coups pas encore vus, image par image.
 * À l'ouverture, si c'est mon tour, on me montre le dernier coup de l'autre.
 */
function usePlayback(v: Versus | undefined) {
  const [shown, setShown] = useState<number | null>(null)
  const [step, setStep] = useState(0)
  const [toast, setToast] = useState<{ n: number; events: DuelEvent[] } | null>(null)
  const total = v?.moves.length ?? 0
  if (v && shown === null) setShown(total - (v.status === 'playing' && v.seat !== null && v.turn === v.seat && total > 0 ? 1 : 0))
  const pending = useMemo(() => (v && shown !== null ? v.replay.filter((r) => r.n >= shown) : []), [v, shown])
  const frames = useMemo(() => pending.flatMap((r) => r.frames), [pending])
  const busy = shown !== null && shown < total && frames.length > 0
  const frame = busy ? frames[Math.min(step, frames.length - 1)] : null

  useEffect(() => {
    if (!busy || !frame) return
    const sound = SOUND[frame.fx]
    if (sound) play(sound)
    const last = step >= frames.length - 1
    const id = setTimeout(() => {
      if (!last) return setStep((n) => n + 1)
      const move = pending[pending.length - 1]
      setToast({ n: move.n, events: move.events })
      setShown(total)
      setStep(0)
    }, frame.fx === 'hit' || frame.fx === 'drone' ? MS * 2 : MS)
    return () => clearTimeout(id)
  }, [busy, frame, frames.length, pending, step, total])

  return { snap: frame, frame, busy, toast }
}

/** Ce qui vient de se passer, du point de vue du joueur. */
function EventToast({ v, events }: { v: Versus; events: DuelEvent[] }) {
  const { t } = useTrans()
  const name = (q: number) => v.players[q]?.displayName ?? '?'
  const mine = (q: number) => q === v.seat
  const lines: { text: string; good: boolean }[] = []
  for (const [kind, q] of events) {
    if (kind === 'hit') lines.push(mine(q) ? { text: t('versus.ev.hitMe', { name: name(1 - q) }), good: false } : { text: t('versus.ev.hitThem', { name: name(q) }), good: true })
    else if (kind === 'steal') lines.push(mine(q) ? { text: t('versus.ev.stealMe'), good: true } : { text: t('versus.ev.stealThem', { name: name(q) }), good: false })
    else if (kind === 'drone') lines.push(mine(q) ? { text: t('versus.ev.droneMe'), good: false } : { text: t('versus.ev.droneThem', { name: name(q) }), good: true })
    else if (kind === 'gem') lines.push(mine(q) ? { text: t('versus.ev.gemMe'), good: true } : { text: t('versus.ev.gemThem', { name: name(q) }), good: false })
    else if (kind === 'zapDrone') lines.push({ text: t('versus.ev.zapDrone'), good: true })
    else if (kind === 'miss' && mine(q)) lines.push({ text: t('versus.ev.miss'), good: false })
    else if (kind === 'bump' && mine(q)) lines.push({ text: t('versus.ev.bump'), good: false })
  }
  if (!lines.length) return null
  return (
    <div className={`vs-toast pop${lines[0].good ? ' good' : ' bad'}`} role="status">
      {lines.slice(0, 2).map((l) => <span key={l.text}>{l.text}</span>)}
    </div>
  )
}

const SEAT_COLOR = ['#5FD3FF', '#FF7EB6']

function Gem({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size * 34 / 26} viewBox="0 0 26 34" aria-hidden="true">
      <path d="M13 1l12 11-12 21L1 12z" fill="#5FD3FF" stroke="#1F7FAE" strokeWidth="2" strokeLinejoin="round" />
      <path d="M1 12h24M13 1l-5 11 5 21 5-21z" fill="none" stroke="#C9F1FF" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

/** Le plateau commun : bases, cristaux, drones et les deux Bip. */
/** Mon camp toujours en bas : pour le joueur 1, le plateau est tourné d'un demi-tour (les cartes sont symétriques). */
function flipView(v: Versus, snap: DuelSnap, frame: DuelFrame | null) {
  const cols = v.map.grid[0].length
  const rows = v.map.grid.length
  const flip = v.seat === 1
  const at = ([x, y]: [number, number]): [number, number] => (flip ? [cols - 1 - x, rows - 1 - y] : [x, y])
  const turn = (s: DuelSnap): DuelSnap => (flip ? {
    ...s,
    b: s.b.map(([x, y, d, l]) => [...at([x, y]), (d + 2) % 4, l]) as DuelSnap['b'],
    dr: s.dr.map((d) => d && at(d)),
  } : s)
  return {
    real: snap,
    grid: flip ? [...v.map.grid].reverse().map((r) => [...r].reverse().join('')) : v.map.grid,
    bases: v.map.bases.map(([x, y]) => at([x, y])),
    gems: v.map.gems.map(at),
    snap: turn(snap),
    frame: frame && { ...frame, ...turn(frame), ...(frame.at && { at: at(frame.at) }) },
  }
}

type View = ReturnType<typeof flipView>
interface Plan { cells: [number, number][]; aim: Aim; onAim: (a: Aim) => void }

function DuelBoard({ v, view, plan }: { v: Versus; view: View; plan: Plan | null }) {
  const { grid, snap, frame } = view
  const cols = grid[0].length
  const rows = grid.length
  const { ref, scale } = useFitScale(cols, rows, 6, 6)
  const transition = `transform ${Math.round(MS * 0.8)}ms ease`
  const boom = frame && (frame.fx === 'boom' || frame.fx === 'hit') && frame.at
  return (
    <div className={`vs-stage vs-one${v.status === 'playing' && v.seat !== null && v.turn === v.seat ? ' mine' : ''}`} ref={ref} style={{ '--c': v.map.color } as CSSProperties}>
      <div className="board" style={{ width: cols * 60, height: rows * 60, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 60px)` }}>
          {grid.flatMap((row, y) => [...row].map((c, x) => (
            <div key={`${x},${y}`} className="cell">
              {c === '#' ? <div className="wall" /> : <div className="tile" style={{ background: (x + y) % 2 ? '#E2DEFF' : '#D3CCFF' }} />}
            </div>
          )))}
        </div>
        {view.bases.map(([x, y], q) => <span key={`base${q}`} className="duel-base" style={{ left: x * 60, top: y * 60, '--s': SEAT_COLOR[q] } as CSSProperties} aria-hidden="true" />)}
        {view.gems.map(([x, y], i) => snap.g[i] === null && (
          <div key={`gem${i}`} className="crystal bob duel-gem" style={{ left: x * 60 + 17, top: y * 60 + 6 }} aria-hidden="true"><Gem /></div>
        ))}
        {snap.dr.map((d, i) => d && (
          <div key={`drone${i}`} className="drone" style={{ transform: `translate(${d[0] * 60}px, ${d[1] * 60}px)`, transition }} aria-hidden="true">
            <svg width="60" height="60" viewBox="0 0 60 60">
              <ellipse cx="30" cy="53" rx="13" ry="3.5" fill="rgba(0,0,0,.35)" />
              <g className="drone-body">
                <rect x="6" y="12" width="16" height="4" rx="2" fill="#C9C3FF" className="drone-prop" />
                <rect x="38" y="12" width="16" height="4" rx="2" fill="#C9C3FF" className="drone-prop" />
                <path d="M14 16v6M46 16v6" stroke="#6156D6" strokeWidth="3" />
                <rect x="12" y="20" width="36" height="22" rx="11" fill="#2A2466" stroke="#FF5D73" strokeWidth="2.5" />
                <circle cx="30" cy="31" r="6" fill="#FF5D73" className="drone-eye" />
                <circle cx="30" cy="31" r="2.4" fill="#FFE1E6" />
              </g>
            </svg>
          </div>
        ))}
        {plan && v.seat !== null && <AimLayer v={v} view={view} seat={v.seat} plan={plan} />}
        {([0, 1] as const).map((q) => <DuelBip key={q} seat={q} snap={snap} frame={frame} avatar={v.players[q]?.avatar} transition={transition} />)}
        {boom && (
          <div key={`boom${boom[0]},${boom[1]}${frame.fx}`} className="boom" style={{ left: boom[0] * 60, top: boom[1] * 60 }} aria-hidden="true">
            {Array.from({ length: 10 }, (_, k) => <i key={k} style={{ '--a': `${k * 36}deg` } as CSSProperties} />)}
          </div>
        )}
      </div>
    </div>
  )
}

/** Un Bip sur le plateau commun : anneau de sa couleur, flèche de direction, éclair quand il zappe. */
function DuelBip({ seat, snap, frame, avatar, transition }: { seat: 0 | 1; snap: DuelSnap; frame: DuelFrame | null; avatar?: string; transition: string }) {
  const [x, y, d] = snap.b[seat]
  // Rotation cumulée : un quart de tour à gauche ne fait pas un tour complet
  const [rot, setRot] = useState(d * 90)
  const delta = ((d * 90 - rot) % 360 + 540) % 360 - 180
  if (delta !== 0) setRot(rot + delta)
  const zapping = frame?.fx === 'zap' && frame.who === seat
  const zapLen = zapping ? (frame.at ? Math.max(Math.abs(frame.at[0] - x), Math.abs(frame.at[1] - y)) * 60 : 18) : 0
  const hurt = !!frame && frame.v === seat && (frame.fx === 'hit' || frame.fx === 'drone')
  const fx = frame && frame.who === seat && frame.fx === 'bump' ? 'fx-bump' : hurt ? 'fx-hit' : ''
  return (
    <div className={`bot duel-bot${hurt ? ' hurt' : ''}`} style={{ transform: `translate(${x * 60}px, ${y * 60}px)`, transition: frame?.tp === seat ? 'none' : transition, '--s': SEAT_COLOR[seat] } as CSSProperties}>
      <span className="duel-ring" aria-hidden="true" />
      <div key={`${frame?.fx}${x},${y},${d}`} className={`bot-fx ${fx}`}>
        <div className="bot-dir" style={{ transform: `rotate(${rot}deg)`, transition }}>
          <svg className="bot-arrow" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true"><path d="M1 1l8 7-8 7z" fill={SEAT_COLOR[seat]} /></svg>
          {zapLen > 0 && <span className="zap-bolt" style={{ width: zapLen }} aria-hidden="true" />}
        </div>
        <div key={`${x},${y}`} className={`bot-walk${frame?.fx === 'step' || frame?.fx === 'gem' ? ' step' : ''}`} style={{ '--ms': `${MS}ms` } as CSSProperties}>
          <svg className={avatar === 'rainbow' ? 'bip-avatar rainbow' : 'bip-avatar'} width="60" height="60" viewBox="0 0 60 60">
            <BipFigure avatar={avatar} dx={DIRS[d][0] * 3} dy={DIRS[d][1] * 2.5} shadow mood={hurt ? 'angry' : ''} />
          </svg>
        </div>
      </div>
    </div>
  )
}

/** Mon programme, coup après coup, en Python. */
function MyCode({ v }: { v: Versus }) {
  const { t } = useTrans()
  if (v.seat === null) return null
  const lines = toPython(v.moves.filter((m) => m.p === v.seat).flatMap(({ b: { t, ...b } }) => (t ? [b, { id: `${b.id}t`, k: t }] : [b])))
  if (!lines.length) return null
  return (
    <details className="vs-mycode">
      <summary>{t('versus.yourCode')}</summary>
      <pre className="mono">{lines.map((l) => '    '.repeat(l.depth) + l.text).join('\n')}</pre>
    </details>
  )
}

/** Flèche dans le sens réel de l'écran : 0 droite, 1 bas, 2 gauche, 3 haut. */
function Arrow({ d, size = 22 }: { d: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ transform: `rotate(${d * 90}deg)` }} fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7" /></svg>
  )
}

/** Sur le plateau : les cases où je peux aller, et un Bip fantôme qui montre en boucle mon coup (il avance, puis il tourne). */
function AimLayer({ v, view, seat, plan: { cells, aim, onAim } }: { v: Versus; view: View; seat: 0 | 1; plan: Plan }) {
  const { t } = useTrans()
  const [x, y, d] = view.snap.b[seat]
  const [gx, gy] = aim.n ? cells[aim.n - 1] : [x, y]
  const to = turned(d, aim.t)
  const drone = (cx: number, cy: number) => view.snap.dr.some((r) => r && r[0] === cx && r[1] === cy)
  // Un drone sur la case d'arrivée renvoie à la base : Bip ne tournera pas
  const crash = aim.n > 0 && drone(gx, gy)
  const now = sight(view, seat, x, y, d, v.zapRange)
  const target = now.target && now.cells[now.cells.length - 1]
  const quarter = aim.t === 'left' ? -90 : aim.t === 'right' ? 90 : 0
  return (
    <>
      {!crash && aimBlock(aim) && sight(view, seat, gx, gy, to, v.zapRange).cells.map(([cx, cy]) => <span key={`see${cx},${cy}`} className="aim-see" style={{ left: cx * 60, top: cy * 60 }} aria-hidden="true" />)}
      {cells.map(([cx, cy], i) => (
        <button key={`go${i}`} className={`aim-cell${aim.n === i + 1 ? ' on' : ''}${drone(cx, cy) ? ' danger' : ''}`} style={{ left: cx * 60, top: cy * 60 }} tabIndex={-1} aria-label={t('versus.aimMove', { count: i + 1 })} onClick={() => onAim({ ...aim, n: i + 1 })}><b>{i + 1}</b></button>
      ))}
      {!crash && (['left', 'right'] as const).map((side) => {
        const to = turned(d, side)
        const [cx, cy] = [gx + DIRS[to][0], gy + DIRS[to][1]]
        return view.grid[cy]?.[cx] !== undefined && (
          <button key={side} className={`aim-turn${aim.t === side ? ' on' : ''}`} style={{ left: cx * 60 + 8, top: cy * 60 + 8 }} tabIndex={-1} aria-label={t(`versus.then_${side}`)} onClick={() => onAim({ ...aim, t: aim.t === side ? null : side })}><Arrow d={to} size={24} /></button>
        )
      })}
      {target && <span className="aim-target" style={{ left: target[0] * 60, top: target[1] * 60 }} aria-hidden="true" />}
      {aimBlock(aim) && (
        <div key={`${aim.n}${aim.t}`} className="aim-ghost" style={{ left: gx * 60, top: gy * 60, '--dx': `${(x - gx) * 60}px`, '--dy': `${(y - gy) * 60}px`, '--from': `${d * 90}deg`, '--to': `${d * 90 + (crash ? 0 : quarter)}deg`, '--s': SEAT_COLOR[seat] } as CSSProperties} aria-hidden="true">
          <svg width="60" height="60" viewBox="0 0 60 60"><BipFigure avatar={v.players[seat]?.avatar} dx={DIRS[to][0] * 3} dy={DIRS[to][1] * 2.5} mood="" /></svg>
          <span className="aim-dir"><svg width="18" height="26" viewBox="0 0 10 16"><path d="M1 1l8 7-8 7z" /></svg></span>
        </div>
      )}
    </>
  )
}

/** Mon coup en deux choix : de combien avancer, puis où regarder. Le plateau le montre en direct ; « Jouer » l'envoie. Zapper est un coup à part. */
function Controls({ v, view, cells, aim, onAim, onPlay }: { v: Versus; view: View; cells: [number, number][] | null; aim: Aim; onAim: (a: Aim) => void; onPlay: (b: DuelBlock) => void }) {
  const { t } = useTrans()
  const seat = v.seat ?? 0
  const [x, y, d] = view.snap.b[seat]
  const off = !cells
  const block = aimBlock(aim)
  const target = cells && sight(view, seat, x, y, d, v.zapRange).target
  const name = v.players[1 - seat]?.displayName ?? ''
  const what = [aim.n > 0 && t('versus.aimMove', { count: aim.n }), aim.t && t(`versus.aim_${aim.t}`)].filter(Boolean).join(t('versus.aimThen'))
  const code = [aim.n > 0 && t('blocks.move.label').replace('(n)', `(${aim.n})`), aim.t && t(`blocks.${aim.t}.label`)].filter(Boolean).join(' · ')
  return (
    <section className={`vs-cards${v.turn === seat ? ' mine' : ''}`} aria-label={t('versus.pick')}>
      <div className="vs-pick" role="radiogroup" aria-label={t('versus.go')}>
        <span>{t('versus.go')}</span>
        {Array.from({ length: v.maxMove + 1 }, (_, n) => (
          <button key={n} role="radio" aria-checked={aim.n === n} className={`tap${!off && aim.n === n ? ' on' : ''}`} disabled={off || n > cells.length} aria-label={n ? t('versus.aimMove', { count: n }) : t('versus.stay')} onClick={() => onAim({ ...aim, n })}>{n}</button>
        ))}
      </div>
      <div className="vs-pick turn" role="radiogroup" aria-label={t('versus.then')}>
        <span>{t('versus.then')}</span>
        {(['left', null, 'right'] as const).map((k) => (
          <button key={k ?? 'none'} role="radio" aria-checked={aim.t === k} className={`tap${!off && aim.t === k ? ' on' : ''}`} disabled={off} onClick={() => onAim({ ...aim, t: k })}>
            <Arrow d={turned(d, k)} size={18} /><small>{t(`versus.then_${k ?? 'none'}`)}</small>
          </button>
        ))}
      </div>
      <button className={`tap vs-zap${target ? ' ready' : ''}`} disabled={!target} onClick={() => onPlay({ id: 'new', k: 'zap' })}>
        <BlockIcon def={BLOCKS.zap} size={22} strokeWidth={2.4} />
        <span><b>{t(target === 'bip' ? 'versus.zapThem' : target === 'drone' ? 'versus.zapDrone' : 'versus.zap', { name })}</b>{!off && !target && <small>{t('versus.zapNobody')}</small>}</span>
      </button>
      <button className="hov tap btn-run vs-send" disabled={off || !block} onClick={() => block && onPlay(block)}>
        <span><b>{off ? t('versus.sendWait') : block ? what : t(cells.length ? 'versus.sendPick' : 'versus.sendBlocked')}</b>{!off && block && <small className="mono">{code}</small>}</span>
        {!off && block && <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5v17l15-8.5z" /></svg>}
      </button>
    </section>
  )
}

const CONFETTI = ['#B6F36B', '#FFD25E', '#5FD3FF', '#FF7E67', '#B9A6FF', '#FFFFFF']

/** Pluie de confettis de la victoire (une fois). */
function Confetti() {
  return (
    <div className="vs-confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, q) => (
        <span key={q} className={q % 3 === 0 ? 'round' : ''} style={{ left: `${(q * 37 + 11) % 100}%`, background: CONFETTI[q % CONFETTI.length], animationDelay: `${((q * 7) % 14) / 10}s`, animationDuration: `${2.2 + ((q * 13) % 10) / 10}s`, '--dx': `${((q * 29) % 120) - 60}px` } as CSSProperties} />
      ))}
    </div>
  )
}

/** Début du duel : les deux Bip arrivent face à face, « VS », puis 3, 2, 1, GO ! Touché, il disparaît tout de suite. */
function VsIntro({ v, onDone }: { v: Versus; onDone: () => void }) {
  const { t } = useTrans()
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ids = still ? [] : [setTimeout(() => play('whoosh'), 50), setTimeout(() => play('stamp'), 600), ...[0, 1, 2].map((i) => setTimeout(() => play('tap'), 900 + i * 450))]
    ids.push(setTimeout(() => { if (!still) play('zap') }, 2250), setTimeout(onDone, still ? 0 : 2900))
    return () => ids.forEach(clearTimeout)
  }, [onDone])
  const side = (seat: 0 | 1) => {
    const p = v.players[seat]
    return (
      <div className={`vs-intro-side s${seat}`}>
        {p && <BipAvatar avatar={p.avatar} size={110} />}
        <b>{p?.me ? t('versus.you') : p?.displayName}</b>
      </div>
    )
  }
  return (
    <div className="vs-intro" role="status" aria-label={t('versus.introLabel')} onClick={onDone}>
      {side(0)}
      <span className="vs-intro-vs" aria-hidden="true">VS</span>
      {side(1)}
      <div className="vs-intro-count" aria-hidden="true"><i>3</i><i>2</i><i>1</i><i className="go">GO !</i></div>
    </div>
  )
}
