import { avatarColor } from './avatars'

/** Couleurs du corps par apparence (les autres gardent le corps blanc). */
const BODY: Record<string, { head: string; face: string; body: string; feet: string }> = {
  golden: { head: '#FFD25E', face: '#5A3A06', body: '#F2B92C', feet: '#9A6A10' },
  neon: { head: '#1B1840', face: '#05041A', body: '#241F5E', feet: '#0B0924' },
  hero: { head: '#F6F5FF', face: '#1B1840', body: '#3F6BE8', feet: '#D93A4F' },
  ninja: { head: '#2A2466', face: '#05041A', body: '#3B3296', feet: '#1D1856' },
}
const DEFAULT_BODY = { head: '#F6F5FF', face: '#1B1840', body: '#C9C3FF', feet: '#3B3296' }

/**
 * Bip dessiné dans un repère 60×60 (le même pour le plateau et le menu), avec son apparence :
 * couleur des yeux, corps et accessoire. dx/dy décalent le regard (vers où il va sur le plateau).
 */
/** Humeur de Bip : content (yeux en ^ ^), fâché (sourcils froncés), endormi (yeux fermés). */
export type BipMood = '' | 'happy' | 'angry' | 'sleep'

export function BipFigure({ avatar = 'lime', dx = 0, dy = 0, shadow = false, mood = '' }: { avatar?: string; dx?: number; dy?: number; shadow?: boolean; mood?: BipMood }) {
  const eye = avatarColor(avatar)
  const b = BODY[avatar] ?? DEFAULT_BODY
  const neon = avatar === 'neon'
  const stroke = neon ? { stroke: '#5FD3FF', strokeWidth: 1.6 } : {}
  const hatOnHead = avatar === 'wizard' || avatar === 'king' || avatar === 'party' || avatar === 'pirate'
  return (
    <g className={`bip-fig skin-${avatar}`}>
      {shadow && <ellipse cx="30" cy="55" rx="16" ry="4" fill="rgba(0,0,0,.35)" />}
      {avatar === 'hero' && <path d="M19 37h22l12 15q-6 3-10 0-4 4-8 1-5 4-10 0-4 3-8-1-5 3-10 0z" fill="#FF5D73" stroke="#C22E45" strokeWidth="1.2" strokeLinejoin="round" />}
      {avatar === 'ninja' && <path d="M46 16c6 1 9 4 11 9M46 18c5 3 7 7 7 12" stroke="#E04A3A" strokeWidth="3" strokeLinecap="round" fill="none" />}
      {!hatOnHead && (
        <>
          <line x1="30" y1="4" x2="30" y2="13" stroke={neon ? '#5FD3FF' : '#C9C3FF'} strokeWidth="3" strokeLinecap="round" />
          <circle className="bip-tip" cx="30" cy="5" r="4.5" fill={avatar === 'lime' || avatar === 'rainbow' ? '#FF7E67' : eye} />
        </>
      )}
      {avatar === 'cat' && (
        <>
          <path d="M12 19L14 5l10 8z" fill={b.head} stroke="#C9C3FF" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M48 19L46 5 36 13z" fill={b.head} stroke="#C9C3FF" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M15 15l1-6 4 4zM45 15l-1-6-4 4z" fill="#FF8FD0" />
        </>
      )}
      <rect x="17" y="38" width="26" height="13" rx="5" fill={b.body} {...stroke} />
      {avatar === 'hero'
        ? <path d="M30 39.4l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#FFD25E" />
        : <circle cx="30" cy="44.5" r="2.6" fill={eye} />}
      <rect x="12" y="49" width="11" height="6" rx="3" fill={b.feet} />
      <rect x="37" y="49" width="11" height="6" rx="3" fill={b.feet} />
      <rect x="10" y="12" width="40" height="28" rx="11" fill={b.head} {...stroke} />
      <rect x="15" y="17" width="30" height="17" rx="8" fill={b.face} />
      {avatar === 'ninja' && <rect x="10" y="12" width="40" height="5" rx="2" fill="#E04A3A" />}
      {avatar === 'hero' && <path d="M9.5 20q10-3 20.5 1 10.500-4 20.500-1l-1 9q-3 4-11 3-6-1-8.500-4-2.500 3-8.500 4-8 1-11-3z" fill="#E8384F" />}
      {mood === 'happy' && (
        <path className="bip-eyes" d="M20.5 27.5l3.5-4 3.5 4M32.5 27.5l3.5-4 3.5 4" stroke={eye} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      )}
      {mood === 'sleep' && (
        <path d="M20.5 26.5q3.5 2.5 7 0M32.5 26.5q3.5 2.5 7 0" stroke={eye} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      )}
      {mood === 'angry' && (
        <>
          <circle cx={24} cy={27} r="3" fill="#FF5D73" />
          <circle cx={36} cy={27} r="3" fill="#FF5D73" />
          <path d="M19.5 20.5l7.5 3M40.5 20.5l-7.5 3" stroke="#FF5D73" strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {!mood && (
        <g className="bip-eyes">
          <circle cx={24 + dx} cy={25.5 + dy} r="3.5" fill={eye} />
          {avatar === 'pirate'
            ? <rect x={31.5 + dx} y={21 + dy} width="9" height="9" rx="4" fill="#05041A" stroke="#3B3296" strokeWidth="1" />
            : <circle cx={36 + dx} cy={25.5 + dy} r="3.5" fill={eye} />}
        </g>
      )}
      {avatar === 'cat' && <path d="M8 27h6M8 31h6M46 27h6M46 31h6" stroke="#C9C3FF" strokeWidth="1.4" strokeLinecap="round" />}
      {avatar === 'pirate' && (
        <>
          <path d="M10 22l26-9M38 14l12 6" stroke="#05041A" strokeWidth="1.5" />
          <path d="M9 17c4-11 38-11 42 0z" fill="#E04A3A" />
          <circle cx="20" cy="11" r="1.6" fill="#FFF" />
          <circle cx="30" cy="9" r="1.6" fill="#FFF" />
          <circle cx="40" cy="11" r="1.6" fill="#FFF" />
          <path d="M51 15l6-2-3 6z" fill="#E04A3A" />
        </>
      )}
      {avatar === 'dj' && (
        <>
          <path d="M8 26a22 22 0 0 1 44 0" stroke="#FF5D73" strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x="4" y="20" width="9" height="14" rx="4" fill="#FF5D73" />
          <rect x="47" y="20" width="9" height="14" rx="4" fill="#FF5D73" />
          <rect x="6" y="23" width="5" height="8" rx="2" fill="#FFB3C0" />
          <rect x="49" y="23" width="5" height="8" rx="2" fill="#FFB3C0" />
        </>
      )}
      {avatar === 'astro' && (
        <>
          <circle cx="30" cy="26" r="22" fill="rgba(150,220,255,.16)" stroke="#CFEFFF" strokeWidth="2" />
          <path d="M16 15a17 17 0 0 1 10-6" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity=".8" />
          <rect x="22" y="46" width="16" height="4" rx="2" fill="#CFEFFF" />
        </>
      )}
      {avatar === 'wizard' && (
        <>
          <ellipse cx="30" cy="13" rx="20" ry="4" fill="#4A35B8" />
          <path d="M16 13L33 -12 44 13z" fill="#6B4FD8" />
          <path d="M33 -12l4 2" stroke="#FFD25E" strokeWidth="2" strokeLinecap="round" />
          <path d="M27 3l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6L23.2 5.8l2.6-.4z" fill="#FFD25E" />
          <circle cx="36" cy="-1" r="1.3" fill="#FFD25E" />
        </>
      )}
      {avatar === 'king' && (
        <>
          <path d="M15 13L13 0l9 6 8-9 8 9 9-6-2 13z" fill="#FFD25E" stroke="#C8941D" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="30" cy="8" r="2.2" fill="#FF5D73" />
          <circle cx="21" cy="10" r="1.6" fill="#5FD3FF" />
          <circle cx="39" cy="10" r="1.6" fill="#57E389" />
        </>
      )}
      {avatar === 'party' && (
        <>
          <path d="M21 13L30 -10 39 13z" fill="#FF8FD0" />
          <path d="M23.5 7l11-3M26 1l7-2M22 12l15-3" stroke="#FFD25E" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="30" cy="-11" r="3" fill="#5FD3FF" />
          <circle cx="9" cy="8" r="1.6" fill="#B6F36B" />
          <circle cx="52" cy="6" r="1.6" fill="#FFD25E" />
          <rect x="48" y="14" width="3" height="3" fill="#5FD3FF" transform="rotate(20 49 15)" />
        </>
      )}
      {avatar === 'golden' && <path d="M14 16l3-3M44 35l2-2" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity=".9" />}
    </g>
  )
}
