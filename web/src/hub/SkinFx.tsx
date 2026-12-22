import { useState, type CSSProperties } from 'react'
import { lookOf, type Tint } from './avatars'
import { GLYPH_COLORS, GLYPHS, moveOf, type Flow, type Glyph } from './skinMoves'

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const COUNT = 14

const colorsOf = (glyph: Glyph, p: Tint) => GLYPH_COLORS[glyph] ?? (glyph === 'smoke' ? ['#F3F1FF', p.eye, '#C9C3FF'] : [p.eye, p.c, p.a])

/** Départ et arrivée d'une particule, dans un repère où Bip occupe ±30 autour du centre. */
function path(flow: Flow, i: number) {
  const k = ((i * 37) % 100) / 100
  const spread = ((i + 0.5) / COUNT) * 2 - 1
  switch (flow) {
    case 'rise': return [spread * 26, 18, spread * 42, -38 - k * 22]
    case 'rain': return [spread * 44, -52 + k * 10, spread * 44 + 6, 4 + k * 30]
    case 'breath': return [8, 2, 30 + k * 36, spread * 24]
    default: {
      const a = (i / COUNT) * 2 * Math.PI
      const d = 42 + k * 18
      return [Math.cos(a) * 10, Math.sin(a) * 10, Math.cos(a) * d, Math.sin(a) * d]
    }
  }
}

/** Effet du costume, joué une fois autour de Bip (toucher, essayage, victoire). Le parent est positionné et de la taille de Bip. */
export function SkinFx({ avatar = 'lime' }: { avatar?: string }) {
  if (REDUCED) return null
  const { skin, tint } = lookOf(avatar)
  const m = moveOf(skin)
  const colors = colorsOf(m.glyph, tint)
  return (
    <svg className="skin-fx" viewBox="-60 -60 120 120" aria-hidden="true">
      {m.ring && [0, 1].map((i) => <circle key={i} className="sf-ring" r="46" fill="none" stroke={i ? tint.c : tint.eye} strokeWidth="2.5" style={{ animationDelay: `${i * 180}ms` }} />)}
      {m.slash && <path className="sf-slash" d="M-48 30Q0 10 46-40" fill="none" stroke="#FFF" strokeWidth="4" strokeLinecap="round" pathLength="1" />}
      {Array.from({ length: COUNT }, (_, i) => {
        const [x0, y0, x1, y1] = path(m.flow, i).map((v) => `${v.toFixed(1)}px`)
        return (
          <g key={i} className="sf-p" style={{ '--x0': x0, '--y0': y0, '--x1': x1, '--y1': y1, '--r': `${(i % 2 ? 1 : -1) * (60 + i * 14)}deg`, animationDelay: `${(i * 53) % 260}ms` } as CSSProperties}>
            <path d={GLYPHS[m.glyph]} fill={colors[i % colors.length]} fillRule="evenodd" transform={`scale(${m.glyph === 'smoke' ? 1.7 : 0.8 + (i % 3) * 0.2})`} />
          </g>
        )
      })}
    </svg>
  )
}

/** Traces laissées sur les dernières cases quittées par Bip. */
export function SkinTrail({ x, y, on, avatar = 'lime' }: { x: number; y: number; on: boolean; avatar?: string }) {
  const [s, setS] = useState({ x, y, n: 0, marks: [] as { x: number; y: number; id: number }[] })
  if (s.x !== x || s.y !== y) {
    setS({ x, y, n: s.n + 1, marks: on ? [...s.marks, { x: s.x, y: s.y, id: s.n }].slice(-3) : [] })
  }
  if (REDUCED || !on) return null
  const { skin, tint } = lookOf(avatar)
  const { trail } = moveOf(skin)
  const colors = colorsOf(trail, tint)
  return s.marks.map((m) => (
    <svg key={m.id} className="skin-trail" width="60" height="60" viewBox="0 0 60 60" style={{ left: m.x * 60, top: m.y * 60 }} aria-hidden="true">
      {[[18, 38], [31, 46], [43, 36]].map(([cx, cy], i) => (
        <g key={i} transform={`translate(${cx} ${cy})`}>
          <path className="st-p" d={GLYPHS[trail]} fill={colors[i % colors.length]} fillRule="evenodd" style={{ animationDelay: `${i * 70}ms` }} />
        </g>
      ))}
    </svg>
  ))
}
