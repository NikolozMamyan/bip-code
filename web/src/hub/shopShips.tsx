import type { ShipSkin } from './shipSkins'

const line = (d: string, color: string, w = 2) => <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

/** Skins de la boutique, payés en cristaux (mêmes identifiants que content/catalog/ship.json). */
export const SHOP_SHIPS: Record<string, ShipSkin> = {
  burger: {
    tint: { hull: '#F0A94E', belly: '#7A3F22', trim: '#8EDB5A', dark: '#B96A24', glass: '#CFF4FF', glow: '#FFD25E' },
    hull: 'M18 74C18 52 58 43 102 43C146 43 186 52 186 74C194 78 194 86 186 89C184 100 160 105 102 105C44 105 20 100 18 89C10 86 10 78 18 74z',
    seat: [104, 43, 1],
    at: { reactor: [22, 80, 0.9], solar: [50, 60], antenna: [64, 50, 0.9], telescope: [182, 64, 0.9, -12], box: [102, 103], compass: [150, 62, 0.85], dashboard: [102, 98, 0.9] },
    inside: (p) => (
      <>
        <path d="M0 74h204v16H0z" fill={p.belly} />
        <path d="M0 72h204v6q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0q-8.5 11-17 0z" fill={p.trim} />
        <path d="M34 78h44l-20 13zM112 78h50l-24 14z" fill="#FFD25E" />
        <path d="M0 71h204" stroke="#E8483E" strokeWidth="4" />
      </>
    ),
    front: () => <>{[[40, 62, -20], [56, 54, 10], [70, 63, 35], [142, 55, -15], [160, 63, 20], [172, 69, -30]].map(([x, y, a]) => <ellipse key={x} cx={x} cy={y} rx="3.6" ry="2.1" transform={`rotate(${a} ${x} ${y})`} fill="#FFF1CC" />)}</>,
  },
  submarine: {
    tint: { hull: '#FFC93C', belly: '#F08A24', trim: '#E8483E', dark: '#8A5A12', glass: '#BDF0FF', glow: '#9BE7FF' },
    hull: 'M34 74C34 54 58 46 88 46H140C172 46 188 58 188 74C188 91 170 101 138 101H88C58 101 34 93 34 74z',
    seat: [107, 46, 1],
    at: { reactor: [34, 74, 0.85], solar: [70, 60], antenna: [82, 47, 0.85], telescope: [182, 64, 0.85, -10], box: [104, 100], compass: [66, 76, 0.9], dashboard: [112, 90, 0.9] },
    back: (p, vol) => (
      <>
        {vol('M52 58L30 38q-3-5 4-5l18 3q8 2 12 14zM52 90L30 108q-3 5 4 5l18-2q8-2 12-14z', p.trim)}
        <path d="M144 50V22q0-6 6-6h12" fill="none" stroke={p.dark} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="163" cy="16" r="5.5" fill={p.glow} /><circle cx="164.5" cy="14.5" r="1.8" fill="#FFF" />
      </>
    ),
    inside: (p) => <><path d="M20 84h180v24H20z" fill={p.belly} /><path d="M20 83h180" stroke={p.trim} strokeWidth="3.5" /><path d="M56 40v66" stroke={p.dark} strokeWidth="2" opacity=".5" /></>,
    front: (p) => <>
      {[92, 134, 160].map((x) => <g key={x}><circle cx={x} cy="74" r="8.5" fill={p.dark} /><circle cx={x} cy="74" r="6" fill={p.glow} /><path d={`M${x - 3.5} 73a4 4 0 0 1 3-3`} stroke="#FFF" strokeWidth="1.8" strokeLinecap="round" fill="none" /></g>)}
      {[[176, 46, 0], [184, 34, 0.5], [178, 24, 1]].map(([x, y, d]) => <circle key={y} className="sh-a sh-run" style={{ animationDelay: `${d}s` }} cx={x} cy={y} r="2.8" fill="none" stroke={p.glow} strokeWidth="1.6" />)}
    </>,
  },
  kitty: {
    tint: { hull: '#8C86A8', belly: '#F6F1FF', trim: '#FF8FD0', dark: '#55507A', glass: '#D3F5FF', glow: '#FFD25E' },
    hull: 'M28 74C30 54 60 45 98 45C120 45 134 48 146 48C172 44 192 56 192 74C192 91 172 99 150 98C128 102 60 104 40 92C32 87 28 81 28 74z',
    seat: [104, 45, 1],
    at: { reactor: [32, 76, 0.88], solar: [62, 60, 0.95], antenna: [74, 48, 0.85], telescope: [190, 88, 0.8, 6], box: [98, 100], compass: [60, 74, 0.88], dashboard: [96, 84, 0.95] },
    back: (p, vol) => (
      <>
        <g className="sh-a sh-wag"><path d="M50 66Q22 58 24 34 25 16 40 18" fill="none" stroke={p.dark} strokeWidth="11" strokeLinecap="round" /><path d="M29 25q3-8 11-7" fill="none" stroke={p.belly} strokeWidth="11" strokeLinecap="round" /></g>
        {vol('M146 56l1-30q1-4 4-1l18 22zM172 52l12-24q3-3 4 1l4 34z', p.hull)}
        <path d="M151 47l1-13 10 13zM179 50l6-12 3 16z" fill={p.trim} />
      </>
    ),
    inside: (p) => <><path d="M20 86q70 12 124 4 30-8 60 2v24H20z" fill={p.belly} /><path d="M46 40l6 20M66 38l4 18M130 40l-3 16" stroke={p.dark} strokeWidth="6" strokeLinecap="round" /></>,
    front: (p) => (
      <>
        <ellipse cx="158" cy="69" rx="4.6" ry="6" fill="#14102E" /><ellipse cx="180" cy="69" rx="4" ry="6" fill="#14102E" />
        <circle cx="159.6" cy="66.6" r="1.8" fill="#FFF" /><circle cx="181.2" cy="66.6" r="1.6" fill="#FFF" />
        <path d="M167 77h6l-3 3.6z" fill={p.trim} />{line('M170 81q-1 5-6 4M170 81q1 5 6 4', '#14102E', 2)}
        {line('M150 78l-15-2M150 82l-14 3', '#FFF', 1.8)}
        <path d="M130 92q8 5 16 5" stroke={p.trim} strokeWidth="4" strokeLinecap="round" fill="none" /><circle cx="147" cy="99" r="4.6" fill={p.glow} /><path d="M147 99v3" stroke="#8A5A12" strokeWidth="1.6" />
      </>
    ),
  },
  unicorn: {
    tint: { hull: '#FFF7FF', belly: '#E3D3FF', trim: '#FF8FD0', dark: '#A98BE8', glass: '#CDEBFF', glow: '#FFD25E' },
    hull: 'M28 74C30 54 60 44 96 44C126 44 148 48 164 52C186 54 197 66 194 78C191 89 176 91 164 89C140 99 98 102 70 98C44 94 28 88 28 74z',
    seat: [106, 44, 0.96],
    at: { reactor: [32, 75, 0.9], solar: [58, 62, 0.95], antenna: [76, 46, 0.85], telescope: [186, 90, 0.8, 8], box: [102, 98], compass: [64, 74, 0.88], dashboard: [98, 84] },
    back: (p, vol) => (
      <>
        <g className="sh-a sh-wag">{['#FF5D73', '#FFD25E', '#57E389', '#5FD3FF', '#B9A6FF'].map((c, i) => <path key={c} d={`M46 ${64 + i * 4}Q${26 - i} ${44 + i * 9} ${8 + i * 2} ${34 + i * 13}`} fill="none" stroke={c} strokeWidth="6.5" strokeLinecap="round" />)}</g>
        {vol('M166 56l10-36q2-4 4 0l2 38z', p.glow)}{line('M171 46l11-3M174 35l7-2', '#D9921E', 2)}
        {['#FF5D73', '#FFD25E', '#57E389', '#5FD3FF', '#B9A6FF'].map((c, i) => <circle key={c} cx={164 - i * 6.5} cy={43 - (i % 2) * 4 + i * 1.2} r="8" fill={c} />)}
      </>
    ),
    inside: (p) => <><path d="M20 84q70 14 130 4 30-6 60-2v30H20z" fill={p.belly} /><path d="M20 82q70 14 130 4 26-6 60-3" stroke={p.trim} strokeWidth="3.5" fill="none" /></>,
    front: (p) => (
      <>
        <circle cx="172" cy="67" r="4.4" fill="#14102E" /><circle cx="173.6" cy="65.4" r="1.6" fill="#FFF" />{line('M167.5 65l-4-2M167.5 69l-4.5 .5', '#14102E', 1.8)}
        <circle cx="164" cy="76" r="4.4" fill={p.trim} opacity=".6" />{line('M180 82q5 1 9-3', p.dark, 2.4)}<circle cx="189" cy="71" r="1.5" fill={p.dark} />
        {[[50, 58, 0], [84, 78, 0.7], [138, 80, 1.3]].map(([x, y, d]) => <path key={x} className="sh-a sh-twinkle" style={{ animationDelay: `${d}s` }} d={`M${x} ${y - 6}q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6z`} fill={p.glow} />)}
      </>
    ),
  },
}
