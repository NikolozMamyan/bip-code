import { useId, type CSSProperties, type ReactNode } from 'react'
import { lookOf } from './avatars'
import { BipFigure, type BipMood } from './BipFigure'
import { shipOf, SPOTS, type Paint, type ShipTint } from './shipSkins'
import { GLYPHS, type Glyph } from './skinMoves'

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`

/** Pièces du vaisseau, chacune autour de 0,0. `ghost` : silhouette de la pièce manquante ; `behind` : derrière la coque. */
const PARTS: Record<string, { ghost: string; behind?: boolean; draw: (p: ShipTint, vol: Paint) => ReactNode }> = {
  solar: {
    behind: true,
    ghost: 'M-2-14L-22-50l34-6 10 40zM-2 46L-18 70l32 3 6-26z',
    draw: (_, vol) => (
      <>
        <path d="M8-6L2-30M12-4L5 58" stroke="#C9C3FF" strokeWidth="4" strokeLinecap="round" />
        {['M-2-14L-22-50l34-6 10 40z', 'M-2 46L-18 70l32 3 6-26z'].map((d) => <g key={d}>{vol(d, '#2E63D8')}<path d={d} fill="none" stroke="#DCE6FF" strokeWidth="2.4" strokeLinejoin="round" /></g>)}
        <path d="M10-15L-5-53M-9-26l29-3M-16-38l33-4M9 47l-9 24M-10 58l27 2" stroke="#9BC4FF" strokeWidth="1.5" />
        <path className="sh-a sh-sheen" d="M-12-34l12-2 8 19-10 2z" fill="#FFF" opacity=".55" />
      </>
    ),
  },
  reactor: {
    behind: true,
    ghost: 'M10-15H-8q-8 0-10 6v18q2 6 10 6h18z',
    draw: (p, vol) => <>{vol('M12-15H-6l-12-3v36l12-3h18z', p.dark)}<path d="M-6-15v30" stroke={p.trim} strokeWidth="3.5" /><ellipse cx="-18" cy="0" rx="4.5" ry="17" fill="#FFE9A3" /><ellipse cx="-18" cy="0" rx="2.5" ry="11" fill="#FFF" /></>,
  },
  antenna: {
    behind: true,
    ghost: 'M-3 4V-14q-12-2-12-13L11-20q-4 7-9 7V4z',
    draw: (p, vol) => (
      <>
        <path d="M0 6V-16" stroke={p.dark} strokeWidth="4.5" strokeLinecap="round" />
        <g className="sh-a sh-scan">{vol('M-13-30q1 16 23 15z', '#F3F1FF')}<path d="M-2-22l6-9" stroke="#C9C3FF" strokeWidth="2.4" /><circle cx="4.5" cy="-32" r="3" fill="#FF8FD0" /></g>
        <g fill="none" stroke="#FF8FD0" strokeWidth="2.4" strokeLinecap="round">{[7, 13].map((r, i) => <path key={r} className="sh-a sh-wave" style={{ animationDelay: `${i * 0.25}s` }} d={`M${4 + r * 0.2} ${-33 - r}a${r} ${r} 0 0 1 ${r * 0.85} ${r * 0.8}`} />)}</g>
      </>
    ),
  },
  telescope: {
    ghost: 'M-10-6h16v-2h16V9H6V7h-16z',
    draw: (p, vol) => <><g className="sh-a sh-scan">{vol('M-10-6h16v13h-16z', p.dark)}{vol('M5-8.5h16v18H5z', '#FFD25E')}<ellipse cx="21" cy=".5" rx="3.2" ry="9" fill="#CFF4FF" /><path className="sh-a sh-beam" d="M22-7L52-17v35L22 8z" fill="#FFF3C4" opacity=".22" /></g></>,
  },
  box: {
    ghost: 'M-24-4h48v15q0 4-4 4h-40q-4 0-4-4z',
    draw: (p, vol) => <><path d="M-15-6v6M15-6v6" stroke={p.dark} strokeWidth="5" />{vol('M-24-3h48v14q0 4-4 4h-40q-4 0-4-4z', '#3FD9C0')}<path d="M-8-3V15M8-3V15" stroke="#1C8F80" strokeWidth="2.4" /><path d="M-20 3h7M13 3h7" stroke="#FFF" strokeWidth="2.6" strokeLinecap="round" /><circle className="sh-a sh-run" cx="0" cy="6" r="2.8" fill="#FFD25E" /></>,
  },
  compass: {
    ghost: circle(0, 0, 11),
    draw: () => <><circle r="12" fill="#F3F1FF" /><circle r="9.5" fill="#2A1F6B" /><path className="sh-a sh-spin" d="M0-8.5L2.3-2.3 8.5 0 2.3 2.3 0 8.5-2.3 2.3-8.5 0-2.3-2.3z" fill="#B9A6FF" /><circle r="2" fill="#FFF" /></>,
  },
  dashboard: {
    ghost: 'M-14-5h34q4 0 4 4v2q0 4-4 4h-34q-4 0-4-4v-2q0-4 4-4z',
    draw: () => <><path d="M-14-5h34q4 0 4 4v2q0 4-4 4h-34q-4 0-4-4v-2q0-4 4-4z" fill="#14102E" />{['#B6F36B', '#FFD25E', '#5FD3FF', '#FF8FD0'].map((c, i) => <circle key={c} className="sh-a sh-run" style={{ animationDelay: `${i * 0.22}s` }} cx={-11 + i * 9.3} cy="0" r="2.9" fill={c} />)}</>,
  },
}

/** Traînées : une forme et ses couleurs (mêmes identifiants que content/catalog/ship.json). */
const TRAILS: Record<string, { glyph?: Glyph; colors: string[] }> = {
  flame: { colors: ['#FFD25E', '#FF9142', '#FF5D73'] },
  star: { glyph: 'star', colors: ['#FFD25E', '#FFF3C4', '#FF8FD0'] },
  bubble: { glyph: 'bubble', colors: ['#9BE7FF', '#CFF4FF'] },
  bits: { colors: ['#B6F36B', '#7CFF9B'] },
  petal: { glyph: 'petal', colors: ['#FF8FD0', '#FFC2E4', '#FFE3F1'] },
  heart: { glyph: 'heart', colors: ['#FF5D8F', '#FF8FD0', '#FFC2E4'] },
  note: { glyph: 'note', colors: ['#B9A6FF', '#5FD3FF', '#B6F36B'] },
  bolt: { glyph: 'bolt', colors: ['#FFE45E', '#FFF6D8', '#5FD3FF'] },
  coin: { glyph: 'coin', colors: ['#FFD25E', '#FFE9A3', '#F2B92C'] },
  rainbow: { colors: ['#FF5D73', '#FF9142', '#FFD25E', '#57E389', '#5FD3FF', '#B9A6FF'] },
}
const PUFFS = [0, 1, 2, 3, 4, 5, 6]

/** Ce qui sort du moteur, depuis 0,0 vers la gauche. Moteur en panne : petite flamme et fumée. */
function Trail({ id, strong }: { id: string; strong: boolean }) {
  const t = TRAILS[id] ?? TRAILS.flame
  // Une traînée gagnée ou achetée se voit toujours ; la fumée de panne remplace seulement les flammes de départ
  const shown = strong || id !== 'flame'
  return (
    <g className={strong ? undefined : 'sh-weak'}>
      {id === 'rainbow' && <g className="sh-a sh-ribbon">{t.colors.map((c, i) => <path key={c} d={`M0 ${-11 + i * 4.4}q-22-9-44 0t-44 0`} fill="none" stroke={c} strokeWidth="4.6" />)}</g>}
      <g transform={strong ? undefined : 'scale(.5)'}>
        <g className="sh-a sh-flame"><path d="M0-12Q-30-12-52 0-30 12 0 12z" fill="#FF7A4D" /><path d="M0-8.5Q-20-8-36 0-20 8 0 8.5z" fill="#FFC24D" /><path d="M0-5Q-12-4-20 0-12 4 0 5z" fill="#FFF6D8" /></g>
      </g>
      {shown ? id !== 'rainbow' && PUFFS.map((i) => (
        <g key={i} className="sh-a sh-puff" style={{ '--y': `${((i * 37) % 26) - 13}px`, animationDelay: `${i * -0.23}s` } as CSSProperties}>
          {id === 'bits'
            ? <text className="sh-bit" fill={t.colors[i % 2]} y="4">{i % 3 ? 1 : 0}</text>
            : <path d={t.glyph ? GLYPHS[t.glyph] : circle(0, 0, 3 + (i % 3))} fill={t.colors[i % t.colors.length]} fillRule="evenodd" />}
        </g>
      )) : [0, 1, 2].map((i) => <g key={i} className="sh-a sh-smoke" style={{ animationDelay: `${i * -0.8}s` }}><circle r="6" fill="#8D86BD" /></g>)}
    </g>
  )
}

/** Taille de Bip dans son cockpit, et hauteur de son menton au-dessus de la coque. */
const BIP = 0.86
const CHIN = 8

/** Cockpit ouvert, autour de 0,0 (haut de la coque) : dossier, Bip en entier jusqu'aux épaules, rebord et pare-brise. */
function Cockpit({ p, vol, avatar, mood }: { p: ShipTint; vol: Paint; avatar: string | null; mood: BipMood }) {
  return (
    <>
      {vol('M-44 14Q-33 2-28-13q2-5 7-5h9v32z', p.hull)}
      <path d="M-24 14V-9q0-4 4-4h43q5 0 5 5v22z" fill="#1B1550" />
      {avatar === null
        ? <>{vol('M-19 6v-28q0-8 8-8h6q8 0 8 8V6z', p.trim)}<path d="M-14-21h12" stroke="#FFF" strokeWidth="2.6" strokeLinecap="round" opacity=".6" /><path d="M16 0l-3-14" stroke="#C9C3FF" strokeWidth="3.2" strokeLinecap="round" /><circle cx="12.6" cy="-16" r="3.8" fill={p.glow} /></>
        : <g className="sh-a sh-pilot"><g transform={`translate(${-30 * BIP} ${-CHIN - 40 * BIP}) scale(${BIP})`}><BipFigure avatar={avatar} dx={2} mood={mood} /></g></g>}
      {vol('M-34 22Q-29 6-27-2q1-4 5-4h45q4 0 6 4 4 12 15 24z', p.hull)}
      <path d="M-25-4.5h51" stroke={p.trim} strokeWidth="4" strokeLinecap="round" />
      {avatar !== null && [-14, 13].map((x) => <g key={x}>{vol(circle(x, -5.5, 3.6), lookOf(avatar).tint.head)}</g>)}
      <path d="M20-6.5h9Q30-22 18-33q5 13 2 26.5z" fill={p.glass} opacity=".42" />
      <path d="M29-6.5Q30-22 18-33" fill="none" stroke={p.glass} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M25.5-13q0-7-3-12" fill="none" stroke="#FFF" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
    </>
  )
}

/**
 * Le vaisseau de Bip, vu de côté.
 * @param avatar Bip aux commandes ; `null` : cockpit vide
 * @param mood humeur de Bip
 * @param fixed pièces réparées
 * @param ghosts montre en pointillés les pièces à réparer
 * @param hot pièce mise en avant
 * @param live joue les animations en continu ; sinon seulement au survol de son bouton
 */
export function ShipFigure({ skin, trail = 'flame', avatar = 'lime', mood = '', fixed, ghosts = false, hot, live = false, colors, onPart, className = '' }: {
  skin?: string; trail?: string; avatar?: string | null; mood?: BipMood; fixed: string[]; ghosts?: boolean; hot?: string; live?: boolean; colors?: Record<string, string>; onPart?: (part: string) => void; className?: string
}) {
  const id = `sh${useId().replace(/\W/g, '')}`
  const s = shipOf(skin)
  const p = s.tint
  const [cx, cy, ck] = s.seat
  const spot = (part: string) => {
    const [x, y, k = 1, a = 0] = s.at?.[part] ?? SPOTS[part]
    return `translate(${x} ${y}) rotate(${a}) scale(${k})`
  }
  const vol: Paint = (d, fill, cls) => <g className={cls}><path d={d} fill={fill} /><path d={d} fill={`url(#${id}v)`} /></g>
  const part = (name: string) => {
    const on = fixed.includes(name)
    if (!on && !ghosts) return null
    return (
      <g key={name} transform={spot(name)} onClick={onPart && (() => onPart(name))} className={onPart ? 'sh-tap' : undefined}>
        <g className={`sh-part${on ? '' : ' ghost'}${hot === name ? ' hot' : ''}`} style={{ '--c': colors?.[name] ?? '#B9A6FF' } as CSSProperties}>
          {on ? PARTS[name].draw(p, vol) : <path d={PARTS[name].ghost} />}
        </g>
      </g>
    )
  }
  const names = Object.keys(PARTS)
  const strong = fixed.includes('reactor')
  const [ex, ey, ek = 1] = s.at?.reactor ?? SPOTS.reactor
  return (
    <svg className={`ship-fig${live ? ' live' : ''} ${className}`} viewBox="0 0 200 130" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}v`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF" stopOpacity=".42" /><stop offset=".4" stopColor="#FFF" stopOpacity="0" />
          <stop offset=".55" stopColor="#120A3A" stopOpacity="0" /><stop offset="1" stopColor="#120A3A" stopOpacity=".36" />
        </linearGradient>
        <clipPath id={`${id}h`}><path d={s.hull} /></clipPath>
      </defs>
      <g className="sh-a sh-bob">
        <g transform={`translate(${ex - (strong ? 18 : 4) * ek} ${ey}) scale(${ek})`}><Trail id={trail} strong={strong} /></g>
        {names.filter((n) => PARTS[n].behind).map(part)}
        {s.back?.(p, vol)}
        <g transform={`translate(${cx} ${cy}) scale(${ck})`}><Cockpit p={p} vol={vol} avatar={avatar} mood={mood} /></g>
        <path d={s.hull} fill={p.hull} />
        <g clipPath={`url(#${id}h)`}>{s.inside?.(p)}</g>
        <path d={s.hull} fill={`url(#${id}v)`} />
        {s.front?.(p, vol)}
        {names.filter((n) => !PARTS[n].behind).map(part)}
      </g>
    </svg>
  )
}
