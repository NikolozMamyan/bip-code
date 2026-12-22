import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useAuth } from '../auth/AuthContext'
import { lookOf } from '../hub/avatars'
import { BipFigure, type BipMood } from '../hub/BipFigure'
import { SkinFx, SkinTrail } from '../hub/SkinFx'
import { moveOf } from '../hub/skinMoves'
import { AGENTS, beamCells, cellType, dronePos, DIRS, turretState, watchCells } from './engine'
import { AgentFigure, PowerBadge, SentryFigure, TankFigure } from './Fighters'
import type { CellType, Frame, Fx, LevelDefinition, World } from './types'

interface Props {
  def: LevelDefinition
  world: World
  frame: Frame | null
  moveMs: number
  fx: Fx
  /** change à chaque image : relance l'animation même si l'effet est identique */
  fxKey: string
  /** réduction pour les petits écrans (1 = taille réelle) */
  scale?: number
  /** aperçu d'un virage : Bip fantôme et angles (degrés) */
  ghost?: { x: number; y: number; from: number; to: number } | null
  /** virage en cours pendant l'exécution : 1 droite, -1 gauche */
  turning?: number
  /** humeur de Bip (victoire, échec, inactivité) */
  mood?: BipMood
  /** apparence d'un autre joueur (son programme rejoué) ; sinon la sienne */
  avatar?: string
}

const CONFETTI = ['#B6F36B', '#FFD25E', '#5FD3FF', '#FF7E67', '#B9A6FF', '#FF8FD0']

const BASE: CellType[] = ['floor', 'exit', 'door', 'crystal', 'signal', 'trap', 'rocket', 'pad']

export function Board({ def, world, frame, moveMs, fx, fxKey, scale, ghost, turning = 0, mood = '', avatar }: Props) {
  const cols = def.map[0].length
  const rows = def.map.length
  const px = frame ? frame.x : def.start[0]
  const py = frame ? frame.y : def.start[1]
  const dir = frame ? frame.dir : def.dir ?? 0
  const rot = frame ? frame.rot : dir * 90
  const fxRef = useRef<HTMLDivElement>(null)
  const { user } = useAuth()
  const look = avatar ?? user?.avatar
  /** Bip lit le terminal sur cette image */
  const reading = frame?.say?.key === 'sim.say.read' || frame?.say?.key === 'sim.say.readList'
  const message = world.list ?? def.list
  // Fonderie : temps du monde, moteur, fusée, drones neutralisés
  const time = frame?.t ?? 0
  const power = frame?.power ?? false
  const launched = frame?.launched ?? false
  const turrets = def.turrets ?? []
  const drones = def.drones ?? []
  // Comètes : des cibles sur le plateau ; Bip arrêté sur une cible voit la comète arriver, puis elle rebondit sur le bouclier ou le frappe
  const targets = world.cometsAt ?? def.cometsAt ?? []
  const cleared = frame?.cleared ?? []
  const shielded = fx === 'shield' && frame?.say?.key === 'sim.say.shielded'
  const struck = fx === 'hit' && frame?.say?.key === 'sim.say.comet'
  const incoming = !shielded && !struck && fx !== 'win' && targets.some(([x, y]) => x === px && y === py && !cleared.includes(`${x},${y}`))
  // Agents de Bip (arène) : leur position vient de l'image en cours, sinon du départ
  const agents = frame?.agents ?? (def.agents ?? []).map((a) => ({ x: a.at[0], y: a.at[1], dir: a.dir ?? 0, rot: (a.dir ?? 0) * 90, on: false, ko: false }))
  // L'impact dure plus longtemps qu'une image du programme : on le garde jusqu'au suivant (l'animation finit invisible)
  const [impact, setImpact] = useState<{ kind: 'deflect' | 'strike'; x: number; y: number; key: string } | null>(null)
  if ((shielded || struck) && impact?.key !== fxKey) setImpact({ kind: shielded ? 'deflect' : 'strike', x: px, y: py, key: fxKey })
  if (!frame && impact) setImpact(null)

  useLayoutEffect(() => {
    const el = fxRef.current
    if (!el) return
    el.className = 'bot-fx'
    if (fx) {
      void el.offsetWidth
      el.className = `bot-fx fx-${fx}`
    }
  }, [fx, fxKey])

  const cells = []
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const t = cellType(def, world, x, y)
      const got = frame?.got[`${x},${y}`]
      const sig = world.signal === 'rouge' ? '#FF5D73' : '#57E389'
      cells.push(
        <div key={`${x},${y}`} className="cell">
          {BASE.includes(t) && <div className="tile" style={{ background: (x + y) % 2 ? '#E2DEFF' : '#D3CCFF' }} />}
          {(t === 'wall' || t === 'term') && <div className="wall" />}
          {t === 'gear' && (
            <div className={`machine gear-cell${power ? ' on' : ''}`}>
              <svg className="gear-svg" width="46" height="46" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L2 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z" fill="#FFB547" stroke="#8A5410" strokeWidth="1" strokeLinejoin="round" />
                <circle cx="12" cy="12" r="3.4" fill="#5A3608" />
              </svg>
            </div>
          )}
          {t === 'motor' && (
            <div className={`machine motor${power ? ' on' : ''}`}>
              <span className="motor-piston" /><span className="motor-piston" />
              <span className="motor-led" />
              {power && <span className="motor-smoke" aria-hidden="true"><i /><i /><i /></span>}
            </div>
          )}
          {t === 'turret' && (() => {
            const tu = turrets.find((u) => u.at[0] === x && u.at[1] === y)
            const st = tu ? turretState(tu, time, world) : '-'
            return (
              <div className={`machine turret st-${st === '*' ? 'fire' : st === '~' ? 'charge' : 'off'}`}>
                <span className="turret-head" style={{ transform: `rotate(${(tu?.dir ?? 0) * 90}deg)` }}><span className="turret-barrel" /></span>
                <span className="turret-led" />
              </div>
            )
          })()}
          {t === 'pad' && <div className="pad-ring" />}
          {t === 'rocket' && (!launched || frame?.fx === 'launch') && (
            <div className={`rocket${power ? ' ready' : ''}${frame?.fx === 'launch' ? ' fly' : ''}`} aria-hidden="true">
              <svg width="34" height="50" viewBox="0 0 34 50">
                <path d="M17 2c8 7 11 17 9 30H8C6 19 9 9 17 2z" fill="#F3F1FF" stroke="#3B3296" strokeWidth="2" />
                <circle cx="17" cy="17" r="5" fill="#5FD3FF" stroke="#3B3296" strokeWidth="2" />
                <path d="M8 26l-6 9 7-1zM26 26l6 9-7-1z" fill="#FF7E67" stroke="#3B3296" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
              <span className="rocket-flame" />
            </div>
          )}
          {t === 'pad' && launched && frame?.fx !== 'launch' && (
            <div className={`rocket landed${frame?.fx === 'land' ? ' arrive' : ''}`} aria-hidden="true">
              <svg width="34" height="50" viewBox="0 0 34 50">
                <path d="M17 2c8 7 11 17 9 30H8C6 19 9 9 17 2z" fill="#F3F1FF" stroke="#3B3296" strokeWidth="2" />
                <circle cx="17" cy="17" r="5" fill="#5FD3FF" stroke="#3B3296" strokeWidth="2" />
                <path d="M8 26l-6 9 7-1zM26 26l6 9-7-1z" fill="#FF7E67" stroke="#3B3296" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </div>
          )}
          {t === 'term' && (
            <div className={`term${reading ? ' reading' : ''}${message ? ' term-list' : ''}`}>
              {message ? message.join(' ') : world.code ?? def.doorCode}
              <span className="caret blink" />
              {reading && <span className="term-scan" aria-hidden="true" />}
            </div>
          )}
          {t === 'pit' && (
            <>
              <div className="pit-edge" />
              <div className="pit-hole" />
            </>
          )}
          {t === 'trap' && (
            <svg className="trap" width="44" height="34" viewBox="0 0 44 34" aria-hidden="true">
              <path d="M2 32L9 8l7 24zM15 32l7-28 7 28zM28 32l7-24 7 24z" fill="#FF7E67" stroke="#A83A2A" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          )}
          {t === 'exit' && (
            <>
              <div className="exit-ring pulse" />
              <div className="exit-dot" />
            </>
          )}
          {t === 'crystal' && got && (
            <div className="burst" aria-hidden="true">
              <span className="burst-ring" />
              {Array.from({ length: 14 }, (_, k) => <i key={k} style={{ '--a': `${k * (360 / 14)}deg`, '--d': `${26 + (k % 3) * 12}px` } as CSSProperties} />)}
              <span className="burst-plus">+1</span>
            </div>
          )}
          {t === 'exit' && fx === 'win' && <div className="exit-win" aria-hidden="true"><span /><span /><span /></div>}
          {t === 'crystal' && !got && (
            <div className="crystal bob">
              <svg width="26" height="34" viewBox="0 0 26 34" aria-hidden="true">
                <path d="M13 1l12 11-12 21L1 12z" fill="#5FD3FF" stroke="#1F7FAE" strokeWidth="2" strokeLinejoin="round" />
                <path d="M1 12h24M13 1l-5 11 5 21 5-21z" fill="none" stroke="#C9F1FF" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            </div>
          )}
          {t === 'signal' && (
            <div className="signal">
              <span className="signal-light" style={{ background: sig, boxShadow: `0 0 16px ${sig}, 0 0 4px ${sig}` }} />
            </div>
          )}
          {t === 'door' && frame?.door && (
            <span className="door-burst" aria-hidden="true">
              <span className="door-wave" />
              {Array.from({ length: 10 }, (_, k) => <i key={k} style={{ '--a': `${k * 36 + 18}deg` } as CSSProperties} />)}
            </span>
          )}
          {t === 'door' && (
            <div className={`door${frame?.door ? ' open' : ''}`}>
              <span className="door-lock">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFD25E" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
              </span>
            </div>
          )}
        </div>,
      )
    }
  }

  const transition = `transform ${moveMs}ms ease`
  // Atterrissage : Bip apparaît directement sur l'aire (pas de glissement à travers le vide)
  const botTransition = fx === 'land' ? 'none' : transition
  // Un cristal ramassé fait plaisir à Bip ; la victoire le fait danser
  const face: BipMood = mood || (frame?.say?.key === 'sim.say.crystal' ? 'happy' : reading ? 'focus' : '')
  const win = fx === 'win'
  const { act } = moveOf(lookOf(look).skin)
  // Longueur de l'éclair : jusqu'au drone touché
  const zapLen = fx === 'zap' && frame?.boom ? Math.max(Math.abs(frame.boom[0] - px), Math.abs(frame.boom[1] - py)) * 60 : 0

  return (
    <div className="board" aria-hidden="true" style={{ width: cols * 60, height: rows * 60, ...(scale !== undefined && { transform: `translate(-50%, -50%) scale(${scale})` }) }}>
      <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 60px)` }}>
        {cells}
      </div>
      {turrets.map((tu, i) => {
        const cellsIn = beamCells(def, world, tu, frame?.door ?? false)
        const st = turretState(tu, time, world)
        if (!cellsIn.length || st === '-') return null
        const xs = cellsIn.map((c) => c[0])
        const ys = cellsIn.map((c) => c[1])
        const x0 = Math.min(...xs)
        const y0 = Math.min(...ys)
        const vertical = tu.dir % 2 === 1
        return (
          <div key={`beam${i}`} className={`beam ${vertical ? 'v' : 'h'} ${st === '*' ? 'fire' : 'charge'}`} aria-hidden="true"
            style={{ left: x0 * 60, top: y0 * 60, width: (Math.max(...xs) - x0 + 1) * 60, height: (Math.max(...ys) - y0 + 1) * 60 }} />
        )
      })}
      {/* Zone surveillée par chaque sentinelle encore active */}
      {drones.map((d, i) => {
        if (d.kind !== 'sentry' || frame?.zapped.includes(i)) return null
        const seen = watchCells(def, world, d, frame?.door ?? false)
        if (!seen.length) return null
        const xs = seen.map((c) => c[0])
        const ys = seen.map((c) => c[1])
        const x0 = Math.min(...xs)
        const y0 = Math.min(...ys)
        return <div key={`watch${i}`} className={`watch d${d.dir ?? 0}`} style={{ left: x0 * 60 + 3, top: y0 * 60 + 3, width: (Math.max(...xs) - x0 + 1) * 60 - 6, height: (Math.max(...ys) - y0 + 1) * 60 - 6 }} aria-hidden="true" />
      })}
      {drones.map((d, i) => {
        const [dx, dy] = dronePos(d, time, world)
        const gone = frame?.zapped.includes(i)
        const hurt = !!frame?.hurt?.includes(i)
        return (
          <div key={`drone${i}`} className={`drone enemy-${d.kind ?? 'drone'}${gone ? ' gone' : ''}${hurt ? ' hurt' : ''}`} style={{ transform: `translate(${dx * 60}px, ${dy * 60}px)`, transition }} aria-hidden="true">
            {d.kind === 'tank' ? <TankFigure hurt={hurt} /> : d.kind === 'sentry' ? <SentryFigure dir={d.dir ?? 0} /> : (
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
            )}
          </div>
        )
      })}
      {targets.map(([x, y]) => {
        const off = cleared.includes(`${x},${y}`)
        return (
          <div key={`target${x},${y}`} className={`comet-target${off ? ' off' : incoming && x === px && y === py ? ' hot' : ''}`} style={{ left: x * 60, top: y * 60 }} aria-hidden="true">
            {off ? <span className="comet-crater" /> : (
              <svg width="60" height="60" viewBox="0 0 60 60">
                <g className="target-ring">
                  <circle cx="30" cy="27" r="18" fill="rgba(255,120,50,.16)" stroke="#FF8A3D" strokeWidth="2.5" strokeDasharray="7 5" />
                  <path d="M30 6v6M30 42v6M9 27h6M45 27h6" stroke="#FF8A3D" strokeWidth="2.5" strokeLinecap="round" />
                </g>
                <circle cx="30" cy="27" r="6" fill="none" stroke="#FFB067" strokeWidth="2.5" />
                <circle cx="30" cy="27" r="2" fill="#FFB067" />
              </svg>
            )}
          </div>
        )
      })}
      {[incoming && { kind: 'incoming', x: px, y: py, key: `incoming${px},${py}` }, impact].map((c) => c && (
        <div key={c.key} className={`comet ${c.kind}`} style={{ left: c.x * 60, top: c.y * 60, '--ms': `${Math.max(moveMs, 260)}ms` } as CSSProperties} aria-hidden="true">
          <svg className="comet-body" width="100" height="100" viewBox="0 0 100 100">
            <defs>
              <linearGradient id="comet-tail" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FF7A3D" stopOpacity="0" />
                <stop offset=".65" stopColor="#FFB347" stopOpacity=".75" />
                <stop offset="1" stopColor="#FFF4D0" />
              </linearGradient>
              <radialGradient id="comet-head" cx=".4" cy=".4">
                <stop offset="0" stopColor="#FFFFFF" />
                <stop offset=".35" stopColor="#FFE08A" />
                <stop offset=".75" stopColor="#FF8A3D" />
                <stop offset="1" stopColor="#D9480F" />
              </radialGradient>
            </defs>
            <path d="M13 73L98 2L27 87Z" fill="url(#comet-tail)" />
            <path d="M17 77L80 22L23 83Z" fill="#FFF4D0" opacity=".55" />
            <circle cx="20" cy="80" r="15" fill="rgba(255,150,60,.3)" />
            <circle cx="20" cy="80" r="9" fill="url(#comet-head)" />
            <circle cx="50" cy="52" r="1.6" fill="#FFF4D0" /><circle cx="66" cy="34" r="1.3" fill="#FFE08A" /><circle cx="40" cy="70" r="1.2" fill="#FFF4D0" />
          </svg>
          {c.kind !== 'incoming' && <span className="comet-burst">{Array.from({ length: 12 }, (_, k) => <i key={k} style={{ '--a': `${k * 30}deg` } as CSSProperties} />)}</span>}
        </div>
      ))}
      {agents.map((a, i) => {
        const shot = frame?.shots?.find((sh) => sh.from === i)
        return (
          <div key={`agent${i}`} className={`agent agent-${i}${a.ko ? ' ko' : a.on ? '' : ' off'}${shot ? ' firing' : ''}`} style={{ transform: `translate(${a.x * 60}px, ${a.y * 60}px)`, transition: botTransition }} aria-hidden="true">
            <AgentFigure index={i} rot={a.rot} on={a.on} ko={a.ko} moveMs={moveMs} />
            {shot && (
              <div className="agent-aim" style={{ transform: `rotate(${(Math.atan2(shot.at[1] - a.y, shot.at[0] - a.x) * 180) / Math.PI}deg)` }}>
                <span key={fxKey} className="zap-bolt agent-bolt" style={{ width: Math.hypot(shot.at[0] - a.x, shot.at[1] - a.y) * 60 - 14 }} />
              </div>
            )}
            {a.ko ? <span className="agent-smoke"><i /><i /><i /></span> : <PowerBadge key={String(a.on)} on={a.on} />}
            <span className="agent-name">{AGENTS[i]}</span>
          </div>
        )
      })}
      {[...(frame?.boom ? [frame.boom] : []), ...(frame?.shots ?? []).map((sh) => sh.at)].map(([bx, by], n) => (
        <div key={`boom${fxKey}-${n}`} className="boom" style={{ left: bx * 60, top: by * 60 }} aria-hidden="true">
          {Array.from({ length: 10 }, (_, k) => <i key={k} style={{ '--a': `${k * 36}deg` } as CSSProperties} />)}
        </div>
      ))}
      {ghost && (
        <div className="ghost" key={`${ghost.x},${ghost.y},${ghost.from},${ghost.to}`} style={{ transform: `translate(${ghost.x * 60}px, ${ghost.y * 60}px)` }} aria-hidden="true">
          <svg className="ghost-bip" width="60" height="60" viewBox="0 0 60 60"><BipFigure avatar={look} /></svg>
          <svg className="ghost-arc" width="60" height="60" viewBox="0 0 60 60">
            <path d={ghost.to > ghost.from ? 'M54 30A24 24 0 0 1 30 54' : 'M54 30A24 24 0 0 0 30 6'} fill="none" stroke="#FFD25E" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="5 5" style={{ transformOrigin: '30px 30px', transform: `rotate(${ghost.from}deg)` }} />
          </svg>
          <div className="ghost-dir" style={{ '--from': `${ghost.from}deg`, '--to': `${ghost.to}deg` } as CSSProperties}>
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 12h14M12 6l6 6-6 6" fill="none" stroke="#FFD25E" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        </div>
      )}
      {win && (
        <div className="board-confetti" style={{ left: px * 60 + 30, top: py * 60 + 20 }} aria-hidden="true">
          {Array.from({ length: 26 }, (_, k) => (
            <i key={k} style={{ '--a': `${k * (360 / 26)}deg`, '--d': `${70 + (k * 37) % 60}px`, '--t': `${(k * 53) % 300}ms`, background: CONFETTI[k % CONFETTI.length] } as CSSProperties} />
          ))}
        </div>
      )}
      <SkinTrail x={px} y={py} on={!!frame} avatar={look} />
      <div className={`bot${reading ? ' bot-reading' : ''}${face ? ` mood-${face}` : ''}${win ? ` dance${act && ` do-${act}`}` : ''}`} style={{ transform: `translate(${px * 60}px, ${py * 60}px)`, transition: botTransition }}>
        {face === 'sleep' && <span className="bot-zzz" aria-hidden="true"><i>z</i><i>z</i><i>Z</i></span>}
        {face === 'angry' && <span className="bot-steam" aria-hidden="true"><i /><i /></span>}
        {turning !== 0 && (
          <svg key={fxKey} className={`turn-fx ${turning > 0 ? 'cw' : 'ccw'}`} width="76" height="76" viewBox="0 0 24 24" aria-hidden="true">
            <path d={turning > 0 ? 'M21 12a9 9 0 1 1-9-9 9.7 9.7 0 0 1 6.7 2.7L21 8M21 3v5h-5' : 'M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8M3 3v5h5'} fill="none" stroke="#FFD25E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {fx === 'shield' && <span key={`shield${fxKey}`} className={`shield-bubble${shielded ? ' hit' : ''}`} aria-hidden="true" />}
        {win && <SkinFx avatar={look} />}
        <div className="bot-fx" ref={fxRef}>
          <div className="bot-dir" style={{ transform: `rotate(${rot}deg)`, transition }}>
            <svg className="bot-arrow" width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
              <path d="M1 1l8 7-8 7z" fill="#B6F36B" />
            </svg>
            {zapLen > 0 && <span key={fxKey} className="zap-bolt" style={{ width: zapLen }} aria-hidden="true" />}
          </div>
          {/* Un pas animé (rebond + poussière) à chaque nouvelle case */}
          <div key={`${px},${py}`} className={`bot-walk${frame && fx !== 'land' ? ' step' : ''}`} style={{ '--ms': `${moveMs}ms` } as CSSProperties}>
            {frame && <span className="bot-dust" aria-hidden="true"><i /><i /></span>}
            <svg className={look === 'rainbow' ? 'bip-avatar rainbow' : 'bip-avatar'} width="60" height="60" viewBox="0 0 60 60">
              <BipFigure avatar={look} dx={DIRS[dir][0] * 3} dy={DIRS[dir][1] * 2.5} shadow mood={face} />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}
