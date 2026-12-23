import type { ReactNode } from 'react'
import { SHOP_SHIPS } from './shopShips'

/** Couleurs d'un vaisseau : coque, ventre, liseré, ombre (moteur, mât), verre, accent. */
export interface ShipTint { hull: string; belly: string; trim: string; dark: string; glass: string; glow: string }
/** Volume : aplat, puis lumière en haut et ombre en bas. */
export type Paint = (d: string, fill: string, className?: string) => ReactNode
/** Point d'accroche d'une pièce : x, y, échelle, rotation. */
type Spot = readonly [number, number, number?, number?]

export interface ShipSkin {
  tint: ShipTint
  hull: string
  /** ventre et motifs, découpés dans la coque */
  inside?: (p: ShipTint) => ReactNode
  back?: (p: ShipTint, vol: Paint) => ReactNode
  front?: (p: ShipTint, vol: Paint) => ReactNode
  /** cockpit : milieu, haut de la coque à cet endroit, échelle */
  seat: readonly [number, number, number]
  at?: Partial<Record<string, Spot>>
}

/** Places habituelles des pièces, dans un repère 200×130 où le vaisseau va vers la droite. */
export const SPOTS: Record<string, Spot> = {
  reactor: [30, 72],
  solar: [66, 58],
  antenna: [98, 46],
  telescope: [176, 63, 1, -14],
  box: [102, 95],
  compass: [72, 70],
  dashboard: [104, 80],
}

const SHUTTLE = 'M28 71C30 52 56 44 92 43C132 42 170 54 186 73C168 92 130 98 90 97C54 96 28 90 28 71z'
const line = (d: string, color: string, w = 2, className?: string) => <path className={className} d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

/** Skins du vaisseau (mêmes identifiants que content/catalog/ship.json). Les classes sh-… s'animent dans ship.css. */
export const SHIPS: Record<string, ShipSkin> = {
  ...SHOP_SHIPS,
  scout: {
    tint: { hull: '#F3F1FF', belly: '#7C6BF2', trim: '#B6F36B', dark: '#4A3FB0', glass: '#9BE7FF', glow: '#B6F36B' },
    hull: SHUTTLE,
    seat: [132, 44, 1],
    back: (p, vol) => <>{vol('M34 60L16 26q-2-6 5-5l19 4q6 1 10 6l20 20z', p.belly)}{line('M24 30l16 22', p.trim, 3.5)}</>,
    inside: (p) => <><path d="M20 78q80 16 176-6v40H20z" fill={p.belly} /><path d="M20 76q80 16 176-6" stroke={p.trim} strokeWidth="4" fill="none" /></>,
    front: (p, vol) => vol('M84 88q24-4 40 1l-26 21q-5 4-12 3l-16-2q-5-1-2-5z', p.dark),
  },
  saucer: {
    tint: { hull: '#C9C3FF', belly: '#5B50C9', trim: '#FF8FD0', dark: '#3A2F96', glass: '#B6F5DF', glow: '#FFD25E' },
    hull: 'M16 78C16 62 54 53 102 53C150 53 190 62 190 78C190 92 150 101 102 101C54 101 16 92 16 78z',
    seat: [102, 53, 1.16],
    at: { reactor: [20, 78, 0.9], solar: [52, 64], antenna: [58, 57], telescope: [180, 71, 0.95, -10], box: [102, 100], compass: [148, 79, 0.9], dashboard: [96, 79] },
    back: (p, vol) => vol('M70 98h64l-9 12q-3 4-8 4H87q-5 0-8-4z', p.dark),
    inside: (p) => <><path d="M10 84q92 20 186 0v30H10z" fill={p.belly} /><path d="M12 80q92 22 182 0" stroke={p.trim} strokeWidth="3.5" fill="none" /></>,
    front: (p) => <>{[34, 54, 76, 100, 124, 146, 168].map((x, i) => <circle key={x} className="sh-a sh-run" style={{ animationDelay: `${i * 0.14}s` }} cx={x} cy={[90, 93.5, 95.6, 96.2, 95.6, 93.5, 90][i]} r="2.6" fill={p.glow} />)}</>,
  },
  bee: {
    tint: { hull: '#FFD25E', belly: '#33244A', trim: '#33244A', dark: '#4B3570', glass: '#BDEBFF', glow: '#FF9142' },
    hull: 'M26 72C26 50 60 41 96 41C138 41 178 53 184 73C178 92 138 101 96 101C60 101 26 93 26 72z',
    seat: [132, 43, 1],
    at: { solar: [66, 62], compass: [58, 71], antenna: [112, 42], dashboard: [112, 82], box: [104, 99] },
    back: () => (
      <g fill="#E4F6FF" stroke="#9BE7FF" strokeWidth="1.6">
        <path className="sh-a sh-buzz" d="M96 46C70 30 58 6 74 1c16-4 30 22 28 44z" opacity=".78" />
        <path className="sh-a sh-buzz b" d="M100 46C92 24 98 0 114 2c15 3 8 30-8 45z" opacity=".9" />
      </g>
    ),
    inside: (p) => <><path d="M40 30q-10 42 0 84h16q-10-42 0-84zM80 30q-9 42 0 84h16q-8-42 0-84z" fill={p.belly} /><path d="M120 92q34 4 66-16v34h-66z" fill="#F0A52E" opacity=".55" /></>,
    front: (p) => <>{line('M166 84q6 3 11-3', p.belly, 2.6)}<circle cx="160" cy="80" r="3.6" fill="#FF8FA0" opacity=".8" />{line('M167 54q1-14 11-18M173 58q6-11 15-11', p.belly, 2.6)}<circle cx="179" cy="35.5" r="3.6" fill={p.glow} /><circle cx="189" cy="46.5" r="3.6" fill={p.glow} /></>,
  },
  shark: {
    tint: { hull: '#5C93D6', belly: '#EAF4FF', trim: '#FF7E67', dark: '#2B5490', glass: '#C8F4FF', glow: '#5FD3FF' },
    hull: 'M26 68C44 50 78 43 108 43C148 43 180 54 194 68C186 76 178 80 168 83C140 98 78 100 48 86C38 82 30 76 26 68z',
    seat: [130, 44, 0.96],
    at: { reactor: [34, 70, 0.9], solar: [82, 60], antenna: [100, 45], telescope: [186, 64, 0.85, -12], compass: [76, 68, 0.9], dashboard: [98, 80], box: [100, 95] },
    back: (p, vol) => <><g className="sh-a sh-wag">{vol('M44 68L18 30q-3-6 3-5 26 5 36 34zM44 72L24 104q-3 6 3 5 20-5 28-26z', p.dark)}</g>{vol('M62 50Q64 22 90 14q4-1 3 4-3 18 10 28z', p.hull)}</>,
    inside: (p) => <path d="M20 76q60 14 110 6 40-6 74-14v50H20z" fill={p.belly} />,
    front: (p, vol) => (
      <>
        {vol('M94 88q14-4 26-1-6 20-26 27-6 2-4-4 4-12 4-22z', p.dark)}
        <path d="M150 80q22 0 34-7-6 14-30 15z" fill="#7A1F3A" />
        <path d="M153 80l4 5 4-5.3 4 4.8 4-5.8 4 4 3-5.6z" fill="#FFF" />
        {line('M136 68q-4 6 0 12M143 67q-4 6 0 12M129 69q-4 6 0 12', p.dark, 2.2)}
        <circle cx="170" cy="64" r="3.6" fill="#14102E" /><circle cx="171.2" cy="62.8" r="1.2" fill="#FFF" />
      </>
    ),
  },
  dragon: {
    tint: { hull: '#46B058', belly: '#FFE3A3', trim: '#FF9142', dark: '#256E3B', glass: '#FFF0B8', glow: '#FFD25E' },
    hull: 'M24 74C34 54 66 45 100 44C134 43 156 50 172 56C188 58 196 66 194 76C192 87 176 89 164 88C140 98 100 100 72 96C46 92 28 86 24 74z',
    seat: [121, 44, 0.92],
    at: { reactor: [32, 74, 0.9], solar: [58, 66, 0.9], antenna: [94, 45, 0.9], telescope: [180, 88, 0.85, 8], compass: [64, 74, 0.85], dashboard: [92, 86], box: [102, 96] },
    back: (p, vol) => (
      <>
        <g className="sh-a sh-flap">{vol('M104 52Q92 14 50 2q8 12 4 20-12-4-22 0 14 6 14 17-10 0-16 8 30-2 52 14z', p.trim)}{line('M98 50Q78 24 50 2M94 53Q68 36 32 22M90 56Q62 46 30 47', p.dark, 2)}</g>
        <path d="M58 53l5-13 9 9zM74 48l6-13 8 11z" fill={p.trim} />
      </>
    ),
    inside: (p) => <><path d="M20 86q70 10 130 2 24-4 50-4v30H20z" fill={p.belly} /><path d="M78 87l-3 14M96 88l-2 14M114 88l0 14M132 87l3 12" stroke="#D9A85A" strokeWidth="2" /></>,
    front: (p, vol) => (
      <>
        {vol('M157 54q-2-15-14-23-5 10 1 22zM168 56q1-13-7-22-6 9-3 21z', p.belly)}
        <circle cx="165" cy="66" r="6" fill={p.glow} /><path d="M166 61q3 5 0 10-3-5 0-10z" fill="#14102E" />
        {line('M157 58q8-4 15 2', p.dark, 3)}{line('M172 82q12 1 20-5', p.dark, 2.4)}
        <path d="M178 81l2.5 5 2.5-5.5z" fill="#FFF" /><circle cx="188" cy="68" r="1.8" fill={p.dark} />
      </>
    ),
  },
  whale: {
    tint: { hull: '#4E6FE0', belly: '#D9E6FF', trim: '#FF8FD0', dark: '#2F459F', glass: '#D9F6FF', glow: '#9BE7FF' },
    hull: 'M30 64C46 62 58 52 78 44C112 32 164 38 184 62C194 82 176 100 138 103C92 106 44 98 30 64z',
    seat: [134, 39, 0.96],
    at: { reactor: [38, 78, 0.85], solar: [84, 54], antenna: [104, 40, 0.9], telescope: [188, 62, 0.85, -14], compass: [82, 68], dashboard: [104, 82], box: [108, 102] },
    back: (p, vol) => (
      <>
        <g className="sh-a sh-wag">{vol('M46 70Q26 62 20 44 6 46 2 34q18-8 27 4 4-14 20-15 4 13-13 21 4 14 22 18z', p.dark)}</g>
        <g className="sh-a sh-spout" fill="none" stroke={p.glow} strokeWidth="3.5" strokeLinecap="round"><path d="M84 40q2-16-10-20-8 0-8 7M84 40q0-18 11-21 8 1 7 8" /></g>
      </>
    ),
    inside: (p) => <><path d="M24 80q60 14 106 6 34-6 66-4v40H24z" fill={p.belly} />{[92, 97].map((y) => <path key={y} d={`M56 ${y - 4}q50 8 122-4`} stroke="#A9BFF0" strokeWidth="2" fill="none" />)}</>,
    front: (p, vol) => (
      <>
        {vol('M92 90q16-2 26 4-8 20-28 22-6 0-3-5 5-10 5-21z', p.dark)}
        {line('M156 80q14 4 27-4', p.dark, 2.6)}
        <circle cx="164" cy="69" r="3.8" fill="#14102E" /><circle cx="165.3" cy="67.7" r="1.3" fill="#FFF" /><circle cx="154" cy="76" r="4" fill={p.trim} opacity=".7" />
      </>
    ),
  },
  galleon: {
    tint: { hull: '#B06A35', belly: '#7A4320', trim: '#FFD25E', dark: '#5A2F16', glass: '#CFF4FF', glow: '#FF7E67' },
    hull: 'M24 50q10 6 22 6h96q30 0 48-10-4 26-26 42-12 10-32 10H70Q42 98 32 80 24 66 24 50z',
    seat: [147, 55, 0.98],
    at: { reactor: [30, 74, 0.95], solar: [60, 76, 0.85], antenna: [118, 56, 0.9], telescope: [180, 56, 0.95, -18], compass: [66, 77, 0.9], dashboard: [104, 73], box: [104, 97] },
    back: (p, vol) => (
      <>
        <path d="M76 60V4" stroke={p.dark} strokeWidth="5" strokeLinecap="round" />
        <path className="sh-a sh-flag" d="M76 4q-9-5-16 0t-16 0v11q9 5 16 0t16 0z" fill="#E8483E" />
        <g className="sh-a sh-sail">{vol('M80 14q34 8 36 36-18-4-36 2z', '#FFF6E3')}<path d="M89 26h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H89a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4z" fill="#33244A" /><path d="M90 31v3M99 31v3" stroke={p.trim} strokeWidth="3" strokeLinecap="round" /></g>
      </>
    ),
    inside: (p) => <><path d="M20 82h170v30H20z" fill={p.belly} /><path d="M20 66h172M20 82h160" stroke={p.dark} strokeWidth="2" opacity=".6" /><path d="M20 53q12 8 26 8h98q30 0 50-11" stroke={p.trim} strokeWidth="4.5" fill="none" /></>,
    front: (p) => <><path d="M164 90q16-10 24-38 8 2 8 9-6 22-32 29z" fill={p.trim} opacity=".9" /><circle cx="194" cy="50" r="5" fill={p.trim} /></>,
  },
  neon: {
    tint: { hull: '#1D1945', belly: '#0E0B2B', trim: '#5FD3FF', dark: '#120E33', glass: '#FF9BE8', glow: '#FF5DC8' },
    hull: 'M28 60L64 46L128 42L196 74L150 90L70 98L36 88z',
    seat: [120, 42, 0.94],
    at: { reactor: [32, 74], solar: [72, 60], antenna: [84, 46, 0.9], telescope: [180, 66, 0.9, 4], compass: [66, 73, 0.9], dashboard: [94, 80], box: [98, 94] },
    back: (p) => <><path d="M72 52L30 14l10-2 62 32zM68 92L34 122l12 1 52-28z" fill={p.belly} stroke={p.glow} strokeWidth="2.2" strokeLinejoin="round" /></>,
    inside: (p) => <><path d="M20 78l130 2 50-8v40H20z" fill={p.belly} /><path d="M36 74l110-2 40 2" stroke={p.glow} strokeWidth="2" opacity=".8" /></>,
    front: (p) => <>
      <path d="M28 60L64 46L128 42L196 74L150 90L70 98L36 88z" fill="none" stroke={p.trim} strokeWidth="2.6" strokeLinejoin="round" />
      <path className="sh-a sh-dash" d="M28 60L64 46L128 42L196 74L150 90L70 98L36 88z" pathLength="100" strokeDasharray="14 86" fill="none" stroke="#FFF" strokeWidth="3.2" strokeLinecap="round" />
    </>,
  },
  // Offre Fondateur seulement
  founder: {
    tint: { hull: '#2A2466', belly: '#FFC94A', trim: '#FFE9A6', dark: '#C98A1B', glass: '#D8F4FF', glow: '#FFD25E' },
    hull: 'M24 72C28 52 60 43 98 43C140 43 174 55 196 72C174 91 140 102 98 102C60 102 28 92 24 72z',
    seat: [122, 44, 1],
    at: { reactor: [28, 72, 0.95], solar: [62, 58], antenna: [84, 45], telescope: [184, 62, 0.85, -14], box: [104, 99], compass: [150, 78, 0.85], dashboard: [118, 84] },
    back: (p, vol) => <>{vol('M52 54L26 16q-3-6 5-6 26 2 44 36z', p.belly)}{line('M36 18q16 10 26 30', p.trim, 3)}{vol('M52 92L26 126q-3 5 5 4 26-3 46-32z', p.belly)}</>,
    inside: (p) => <><path d="M160 30h50v90h-50q12-45 0-90z" fill={p.belly} /><path d="M156 30q12 45 0 90" stroke={p.trim} strokeWidth="3" fill="none" /><path d="M10 88q80 14 160 2v30H10z" fill={p.belly} /><path d="M10 87q80 14 154 2" stroke={p.trim} strokeWidth="3" fill="none" /><path d="M40 36q-9 36 0 74" stroke={p.trim} strokeWidth="3.5" fill="none" /></>,
    front: (p) => (
      <>
        <path d="M78 53l4.7 9.5 10.5 1.5-7.6 7.4 1.8 10.4-9.4-4.9-9.4 4.9 1.8-10.4-7.6-7.4 10.5-1.5z" fill={p.belly} stroke={p.trim} strokeWidth="1.8" strokeLinejoin="round" />
        {[[52, 58, 0], [146, 58, 0.6], [104, 70, 1.2]].map(([x, y, d]) => <path key={x} className="sh-a sh-twinkle" style={{ animationDelay: `${d}s` }} d={`M${x} ${y - 5}q1 4 5 5q-4 1-5 5q-1-4-5-5q4-1 5-5z`} fill="#FFF" />)}
      </>
    ),
  },
  royal: {
    tint: { hull: '#FFD25E', belly: '#8E2F6B', trim: '#FFF3C4', dark: '#B57C12', glass: '#E6D9FF', glow: '#FF8FD0' },
    hull: 'M26 72C26 54 54 44 92 42C134 40 172 52 190 72C172 94 132 101 90 100C54 99 26 91 26 72z',
    seat: [132, 43, 1],
    at: { antenna: [90, 44], compass: [72, 68], box: [102, 98] },
    back: (p, vol) => <>{vol('M40 60Q20 44 22 18q12 4 18 14 2-14 14-22 6 12 4 24 8-6 18-6-2 18-14 26z', p.belly)}{line('M26 26q4 20 20 32M54 18q0 22-2 38M70 34q-6 14-14 20', p.hull, 2)}</>,
    inside: (p) => <><path d="M18 80q84 18 180-6v40H18z" fill={p.belly} /><path d="M18 78q84 18 180-6" stroke={p.trim} strokeWidth="3.5" fill="none" />{[52, 76, 126, 150].map((x) => <path key={x} d={`M${x} 88l5 5-5 5-5-5z`} fill={p.glow} />)}</>,
    front: (p, vol) => (
      <>
        <g transform="translate(20 49) scale(.92)">{vol('M120 27l-3-17 9 7 9-12 10 11 9-8-1 18z', p.glow)}<circle cx="135.5" cy="21" r="2.6" fill="#C8323F" /><circle cx="125" cy="22" r="1.8" fill="#5FD3FF" /><circle cx="146" cy="21.5" r="1.8" fill="#5FD3FF" /></g>
        {[[58, 54, 0], [170, 62, 0.7], [110, 60, 1.3]].map(([x, y, d]) => <path key={x} className="sh-a sh-twinkle" style={{ animationDelay: `${d}s` }} d={`M${x} ${y - 6}q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6z`} fill="#FFF" />)}
        {vol('M86 92q22-3 36 1l-24 18q-5 3-11 2l-14-2q-5-1-2-5z', p.dark)}
      </>
    ),
  },
}

export const shipOf = (id: string | undefined): ShipSkin => SHIPS[id ?? ''] ?? SHIPS.scout
