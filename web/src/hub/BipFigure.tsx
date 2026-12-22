import { useId } from 'react'
import { disc, DRAW, rr, type Vol } from './costumes'
import { lookOf } from './avatars'

/** Humeur de Bip : content, fâché, endormi, surpris, fier, concentré. */
export type BipMood = '' | 'happy' | 'angry' | 'sleep' | 'surprised' | 'proud' | 'focus'

/**
 * Bip dessiné dans un repère 60×60 (le même pour le plateau et le menu), avec son apparence.
 * dx/dy décalent le regard (vers où il va sur le plateau).
 */
export function BipFigure({ avatar = 'lime', dx = 0, dy = 0, shadow = false, mood = '' }: { avatar?: string; dx?: number; dy?: number; shadow?: boolean; mood?: BipMood }) {
  const id = `bip${useId().replace(/\W/g, '')}`
  const { skin, tint: p } = lookOf(avatar)
  const c = DRAW[skin] ?? {}
  const vol: Vol = (d, fill, line) => (
    <>
      <path d={d} fill={fill} stroke={line} strokeWidth={line ? 1 : undefined} strokeLinejoin="round" />
      <path d={d} fill={`url(#${id}v)`} />
    </>
  )
  const stroke = (d: string, color = p.eye, w = 2.6) => <path d={d} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  const ghost = skin === 'ghost'
  const eye = (x: number, r = 3.6, fill = p.eye) => (
    <>
      <circle cx={x + dx} cy={24.8 + dy} r={r * 2} fill={`url(#${id}e)`} />
      <circle cx={x + dx} cy={24.8 + dy} r={r} fill={fill} />
      <circle cx={x + 1.2 + dx} cy={23.5 + dy} r={r * 0.32} fill="#FFF" />
    </>
  )
  return (
    <g className={`bip-fig skin-${skin}`}>
      <defs>
        <linearGradient id={`${id}v`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF" stopOpacity=".42" /><stop offset=".42" stopColor="#FFF" stopOpacity="0" />
          <stop offset=".55" stopColor="#120A3A" stopOpacity="0" /><stop offset="1" stopColor="#120A3A" stopOpacity=".34" />
        </linearGradient>
        <radialGradient id={`${id}e`}><stop offset="0" stopColor={p.eye} stopOpacity=".55" /><stop offset="1" stopColor={p.eye} stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}f`} cx=".5" cy=".9" r=".8"><stop offset="0" stopColor={p.eye} stopOpacity=".26" /><stop offset="1" stopColor={p.eye} stopOpacity="0" /></radialGradient>
      </defs>
      {shadow && <ellipse cx="30" cy="56" rx="18" ry="4" fill="rgba(0,0,0,.35)" />}
      {c.back?.(p, vol)}
      {!c.noAntenna && (
        <g className="bip-antenna">
          <path d="M30 13C30 9 31.5 8 31 4" stroke={skin === 'neon' ? p.a : p.body} strokeWidth="2.6" strokeLinecap="round" fill="none" />
          {vol(rr(26, 10.5, 8, 4, 1.8), p.feet)}
          <g className="bip-tip"><circle cx="31" cy="2.5" r="7" fill={p.a} opacity=".18" />{vol(disc(31, 2.5, 4.2), p.a)}<circle cx="29.6" cy="1" r="1.2" fill="#FFF" opacity=".85" /></g>
        </g>
      )}
      {!c.noFeet && <>{vol(rr(12.5, 49, 12, 7, 3.2), p.feet)}{vol(rr(35.5, 49, 12, 7, 3.2), p.feet)}</>}
      {!c.noArms && (
        <>
          <g className="bip-arm-l">{vol('M18.5 40C14 40 11.5 43 11.5 47h4.5q.5-2.5 3-3z', p.body)}{vol(disc(13.5, 47.5, 2.9), p.head)}</g>
          <g className="bip-arm-r">{vol('M41.5 40C46 40 48.5 43 48.5 47H44q-.5-2.5-3-3z', p.body)}{vol(disc(46.5, 47.5, 2.9), p.head)}</g>
        </>
      )}
      {!ghost && vol(rr(17, 37, 26, 14.5, 6), p.body)}
      {!ghost && (c.torso?.(p, vol) ?? <><circle cx="30" cy="45" r="5" fill={`url(#${id}e)`} />{vol(disc(30, 45, 2.8), p.eye)}</>)}
      {c.helm?.(p, vol)}
      {!ghost && (
        <>
          {vol(rr(7.5, 21, 5, 10, 2.2), p.feet)}{vol(rr(47.5, 21, 5, 10, 2.2), p.feet)}
          {vol(rr(10, 12, 40, 28, 11.5), p.head)}
          <path d="M14 20q1-5.5 7-6h9q-8 1-11 3t-5 3z" fill="#FFF" opacity=".55" />
        </>
      )}
      <path d={rr(14.5, 16.8, 31, 18.4, 8.4)} fill={p.face} />
      <path d={rr(14.5, 16.8, 31, 18.4, 8.4)} fill={`url(#${id}f)`} />
      {mood === 'happy' && <g className="bip-eyes">{stroke('M20.3 26.5l3.7-4.3 3.7 4.3M32.3 26.5l3.7-4.3 3.7 4.3')}{stroke('M27 29.5q3 3.2 6 0', p.eye, 1.8)}<circle cx="19" cy="30" r="1.8" fill="#FF8FD0" opacity=".7" /><circle cx="41" cy="30" r="1.8" fill="#FF8FD0" opacity=".7" /></g>}
      {mood === 'sleep' && <>{stroke('M20.5 25.5q3.5 2.5 7 0M32.5 25.5q3.5 2.5 7 0', p.eye, 2.3)}<ellipse cx="30" cy="30.5" rx="1.5" ry="1.2" fill={p.eye} opacity=".8" /></>}
      {mood === 'angry' && <>{[24, 36].map((x) => <circle key={x} cx={x} cy="26.3" r="3" fill="#FF5D73" />)}{stroke('M19.5 20.5l7.5 3M40.5 20.5l-7.5 3', '#FF5D73', 2.3)}{stroke('M27.5 32q2.5-2 5 0', '#FF5D73', 1.6)}</>}
      {mood === 'surprised' && <g className="bip-eyes">{eye(24, 4.3)}{eye(36, 4.3)}<ellipse cx="30" cy="31.3" rx="1.7" ry="2" fill={p.eye} /></g>}
      {mood === 'proud' && <g className="bip-eyes">{eye(24, 3.4)}{stroke('M32.3 25.8l3.7-3.3 3.7 3.3')}{stroke('M26.5 30q4 3.5 7-.8', p.eye, 1.8)}</g>}
      {mood === 'focus' && <g className="bip-eyes">{eye(24, 3.2)}{eye(36, 3.2)}{stroke('M20.5 20.8h6.5M33 20.8h6.5', p.eye, 1.8)}{stroke('M28 31h4', p.eye, 1.6)}</g>}
      {!mood && <g className="bip-eyes">{eye(24)}{eye(36)}{stroke('M28 30.8q2 1.5 4 0', p.eye, 1.5)}</g>}
      <path d="M17 24q0-5.5 6-5.8h6q-7.5 1.2-10 6.6-1.5 2.8-2-.8z" fill="#FFF" opacity=".16" />
      {c.mask?.(p, vol)}
      {c.top?.(p, vol)}
    </g>
  )
}
