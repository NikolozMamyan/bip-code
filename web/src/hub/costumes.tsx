import type { ReactNode } from 'react'
import type { Tint } from './avatars'

/** Dessine une forme avec du volume (lumière en haut, ombre en bas). */
export type Vol = (d: string, fill: string, line?: string) => ReactNode
type Draw = (p: Tint, vol: Vol) => ReactNode
/** Couches d'un costume, de l'arrière vers l'avant. */
export type Costume = { back?: Draw; torso?: Draw; helm?: Draw; mask?: Draw; top?: Draw; noAntenna?: boolean; noFeet?: boolean; noArms?: boolean }

/** Rectangle arrondi en chemin. */
export const rr = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`
export const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0z`
const spark = (x: number, y: number, r: number) =>
  `M${x} ${y - r}q${r * 0.2} ${r * 0.8} ${r} ${r}q-${r * 0.8} ${r * 0.2} -${r} ${r}q-${r * 0.2} -${r * 0.8} -${r} -${r}q${r * 0.8} -${r * 0.2} ${r} -${r}z`
const star = (x: number, y: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const l = i % 2 ? r * 0.48 : r
    return `${i ? 'L' : 'M'}${(x + l * Math.cos(a)).toFixed(2)} ${(y + l * Math.sin(a)).toFixed(2)}`
  }).join('') + 'z'
const line = (d: string, stroke: string, w: number, opacity = 1) =>
  <path d={d} stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={opacity} />

export const DRAW: Record<string, Costume> = {
  cat: {
    back: (p) => <g className="bip-tail">{line('M42 48c10 2 15-4 13-11-1-4-6-4-6 0', p.b, 5)}{line('M42 47.5c9 1.5 13-4 11.5-10', p.head, 1.6, 0.5)}</g>,
    helm: (p, vol) => (
      <>
        {vol('M11 21C10 13 11 6 13.5 3.5 18 5 23 9 26 13.5z', p.head, p.b)}
        {vol('M49 21C50 13 49 6 46.5 3.5 42 5 37 9 34 13.5z', p.head, p.b)}
        <path d="M14 14c0-3 .3-5.5 1-7 2.5 1.2 5 3.5 6.5 5.5zM46 14c0-3-.3-5.5-1-7-2.5 1.2-5 3.5-6.5 5.5z" fill={p.a} />
      </>
    ),
    torso: (p, vol) => <>{line('M20 39.8q10 3 20 0', p.a, 2.6)}{vol(disc(30, 43.4, 3), p.c)}{line('M28.3 43.8h3.4', '#5A3A06', 0.9)}</>,
    mask: (p) => (
      <>
        {line('M27 13.5v2.6M30 13v3.4M33 13.5v2.6', p.b, 1.8)}
        <path d="M28.6 29h2.8l-1.4 1.6z" fill={p.a} />
        {line('M9 28l-6-1M9 31.5l-5.5 1.5M51 28l6-1M51 31.5l5.5 1.5', '#FFFFFF', 1.1, 0.85)}
      </>
    ),
  },
  astro: {
    back: (p, vol) => <>{vol(rr(10, 34, 40, 15, 5), p.b)}{vol(rr(6.5, 37, 5, 10, 2.5), p.c)}{vol(rr(48.5, 37, 5, 10, 2.5), p.c)}</>,
    torso: (_, vol) => (
      <>
        {vol(rr(22, 43, 16, 6, 2), '#26305E')}
        <circle cx="25.5" cy="46" r="1.3" fill="#FF5D73" /><circle cx="30" cy="46" r="1.3" fill="#FFD25E" /><circle cx="34.5" cy="46" r="1.3" fill="#57E389" />
      </>
    ),
    top: (p, vol) => (
      <>
        <circle cx="30" cy="24" r="24" fill="rgba(140,215,255,.13)" stroke="#DDF3FF" strokeWidth="1.8" />
        <path d="M11 17a21 21 0 0 1 12-12c-4 4-7 8-8.5 13-.8 2.5-4.5 2-3.5-1z" fill="#FFF" opacity=".6" />
        <path d="M49 34a21 21 0 0 1-7 8" stroke="#FFF" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity=".45" />
        {vol(rr(16, 39.5, 28, 4.5, 2.2), p.a)}
      </>
    ),
  },
  dj: {
    torso: (p) => <g className="bip-eq">{[21, 25, 29, 33, 37].map((x, i) => <rect key={x} x={x} y={[45, 42.5, 44, 41.5, 45.5][i]} width="2.4" height={[4, 6.5, 5, 7.5, 3.5][i]} rx="1" fill={i % 2 ? p.c : p.a} />)}</g>,
    top: (p, vol) => (
      <>
        {line('M8 24C8 1 52 1 52 24', p.b, 5.5)}
        {line('M8.5 22C9.5 2.5 50.5 2.5 51.5 22', p.a, 3)}
        {[2, 48].map((x) => (
          <g key={x}>
            {vol(rr(x, 18, 10, 17, 4.5), p.a, p.b)}
            <circle cx={x + 5} cy="26.5" r="3.3" fill="#17143A" /><circle className="bip-led" cx={x + 5} cy="26.5" r="1.8" fill={p.c} />
          </g>
        ))}
        {line('M6 34c0 5 4 6 8 5', '#17143A', 1.8)}{vol(disc(15, 38, 1.8), p.c)}
      </>
    ),
  },
  ninja: {
    noAntenna: true,
    back: (p, vol) => (
      <>
        <g transform="rotate(42 44 16)">{vol(rr(42.2, -5, 3.8, 14, 1.2), '#1A1730')}{vol(rr(42.8, 8, 2.6, 10, 0.5), p.c)}{vol(rr(39.5, 7, 9.2, 2.6, 1), p.c)}{line('M42.8-2l2.6 2M42.8 1.5l2.6 2', p.a, 1)}</g>
        <g className="bip-ribbon">{line('M12 15C5 13 3 17-3 14', p.b, 4)}{line('M12 16C7 18 6 23 0 23', p.a, 4)}</g>
      </>
    ),
    torso: (p) => <>{line('M20 39.5l10 7 10-7', p.a, 2.2)}{line('M18.5 48h23', p.b, 2.6)}{line('M29 48l-2 4M31 48l2.5 3.5', p.a, 1.8)}</>,
    mask: (p, vol) => (
      <>
        {vol('M10 19.5C10 15 13 12 20 11.5q10-1 20 0c7 .5 10 3.5 10 8q-20-4-40 0z', p.a, p.b)}
        {vol(rr(22.5, 11.3, 15, 6, 1.6), p.c)}
        {line('M27.5 14.3q2.5-2 5 0t-2.5 1.2', '#4A4E66', 1)}
        <circle cx="24.3" cy="14.3" r=".7" fill="#4A4E66" /><circle cx="35.7" cy="14.3" r=".7" fill="#4A4E66" />
      </>
    ),
  },
  wizard: {
    noAntenna: true,
    back: (p, vol) => vol('M17 38C13 43 11 49 9 54q21 5 42 0c-2-5-4-11-8-16z', p.b),
    torso: (p, vol) => <>{line('M30 39v12', p.c, 1.4)}{vol(star(30, 44.5, 3.4), p.c)}</>,
    top: (p, vol) => (
      <>
        {vol('M7 14c0-3.5 10-5.5 23-5.5S53 10.5 53 14s-10 5-23 5S7 17.5 7 14z', p.b)}
        {vol('M15 13C20 4 24-6 31-12c4-3.5 10-3 13 1-4-1-6 .5-6.5 3C39 0 42 7 45 13q-15 4.5-30 0z', p.a, p.b)}
        <path d="M15.5 12.2l1.7-3.3q12.6 3.6 25.4 0l1.8 3.6q-14.9 4.2-28.9-.3z" fill={p.c} />
        <path d={star(26.5, 3, 2.8)} fill={p.c} /><path d={spark(34, -3, 2.2)} fill={p.c} /><circle cx="36.5" cy="5" r="1" fill={p.c} />
        {vol(disc(44, -10.5, 2), p.c)}
        {line('M48 47L55 34', '#8A5A33', 2.2)}<circle cx="55.5" cy="32.5" r="5" fill={p.c} opacity=".25" /><path className="bip-spark" d={spark(55.5, 32.5, 4)} fill={p.c} />
      </>
    ),
  },
  pirate: {
    noAntenna: true,
    torso: (p, vol) => (
      <>
        <path d="M18 42.2h24v2.6H18zM18.5 47h23v2.4h-23z" fill="#FFF" opacity=".9" />
        {line('M20 39.5l20 11', '#3A2413', 2.8)}{vol(rr(27.5, 42.5, 5, 5, 1.2), p.b)}
      </>
    ),
    mask: () => (
      <>
        {line('M10.5 19L35 24l15.5-5.5', '#0C0A1C', 1.5)}
        <path d="M31 21.5h10.5q.8 9-5.2 9t-5.3-9z" fill="#0C0A1C" stroke="#4A4270" strokeWidth=".8" />
      </>
    ),
    top: (p, vol) => (
      <>
        {vol('M3 13.5C8 12 11 5 15 0 20-6 40-6 45 0c4 5 7 12 12 13.5-3 4-8 4.5-12 3q-15-5-30 0c-4 1.5-9 1-12-3z', p.a)}
        {line('M4.5 13.8c3.5 2.2 7 1.7 10.5.4q15-5 30 0c3.5 1.3 7 1.8 10.5-.4', p.b, 1.7)}
        <path d="M25.5 2.5a4.5 4.3 0 0 1 9 0c0 1.8-.8 2.7-1.9 3.2v1.8h-5.2V5.7c-1.1-.5-1.9-1.4-1.9-3.2z" fill="#FFF" />
        <circle cx="28.2" cy="2.9" r="1.1" fill={p.a} /><circle cx="31.8" cy="2.9" r="1.1" fill={p.a} />
        {line('M23.5 9.5l13-2.5M23.5 7l13 2.5', '#FFF', 1.4)}
        <g className="bip-feather">{line('M45 1c4-3 8-9 7-14', p.c, 4)}{line('M45.5 0c3-3 6-7 6-11', '#FFF', 0.8, 0.6)}</g>
      </>
    ),
  },
  king: {
    noAntenna: true,
    back: (p, vol) => (
      <>
        <g className="bip-cape">{vol('M16 37C10 42 7 49 5 55q25 6 50 0c-2-6-5-13-11-18z', p.b)}{line('M5.5 54.5q24.5 6 49 0', '#FFF', 3.2)}
          {[12, 21, 30, 39, 48].map((x) => <circle key={x} cx={x} cy={56.8 - Math.abs(x - 30) * 0.07} r=".8" fill="#2B1540" />)}</g>
        {line('M10 48L5 31', p.a, 2.2)}{vol(disc(4.5, 28.5, 3.2), p.c, p.a)}
      </>
    ),
    torso: (p, vol) => <>{line('M19 40q11 4.5 22 0', '#FFF', 3.6)}{vol(disc(30, 44.5, 2.8), p.c, p.a)}</>,
    top: (p, vol) => (
      <>
        {vol('M13 14L9.5-2l10 6.5L30-8 40.5 4.5l10-6.5L47 14q-17 4-34 0z', p.a, 'rgba(90,50,0,.45)')}
        <path d="M13 13.8l-.7-3.3q17.7 4 35.4 0l-.7 3.3q-17 4-34 0z" fill="rgba(90,50,0,.22)" />
        {vol(disc(9.5, -2.5, 2), p.a)}{vol(disc(50.5, -2.5, 2), p.a)}{vol(disc(30, -8.5, 2.4), p.b)}
        {vol('M30 1.5l3 4-3 4-3-4z', p.b)}{vol(disc(20.5, 8, 1.7), p.c)}{vol(disc(39.5, 8, 1.7), p.c)}
      </>
    ),
  },
  golden: {
    torso: (p, vol) => <>{vol(star(30, 44.5, 4.6), p.a, p.b)}</>,
    mask: (p) => (
      <>
        <path d="M14 14.5l6-2.3-7 14zM24 12h4l-9.5 28h-4z" fill="#FFF" opacity=".32" />
        {line('M12 36.5h4M44 36.5h4', p.b, 1.2)}
        <g className="bip-spark"><path d={spark(51, 9, 5)} fill={p.c} /><path d={spark(6, 34, 3.6)} fill={p.c} /><path d={spark(9, 7, 2.6)} fill={p.a} /></g>
      </>
    ),
  },
  party: {
    noAntenna: true,
    torso: (p, vol) => <>{vol('M30 43l-7.5-3.5v7.5zM30 43l7.5-3.5v7.5z', p.a)}{vol(disc(30, 43, 2), p.b)}</>,
    top: (p, vol) => (
      <>
        {vol('M18 13.5L30-13l12 26.5q-12 3.5-24 0z', p.a)}
        {line('M21 8.5q9 3 18-1M24.5 1q5.5 2 10-.8M27.5-6q2.5 1 4.5-.3', p.b, 2.4)}
        {line('M18.5 13.5q11.5 3.5 23 0', p.c, 3)}
        {vol(disc(30, -13.5, 3.8), p.c)}
        <g className="bip-confetti">
          <circle cx="7" cy="7" r="1.8" fill={p.b} /><circle cx="53" cy="3" r="1.7" fill={p.c} />
          <rect x="49" y="9" width="3.4" height="3.4" rx=".6" fill={p.a} transform="rotate(25 50 10)" /><rect x="10" y="-3" width="3" height="3" rx=".6" fill={p.c} transform="rotate(-20 11 -2)" />
          {line('M3 17q2-2 3 0t3 0', p.a, 1.5)}{line('M52 17q2-2 3 0t3 0', p.b, 1.5)}
        </g>
      </>
    ),
  },
  neon: {
    torso: (p) => <>{line(rr(17, 38.5, 26, 12.5, 5), p.a, 1.3)}{line('M20 47h5l2-2.5h6l2 2.5h5', p.b, 1.2)}</>,
    mask: (p) => (
      <>
        <path d={rr(8.5, 10.5, 43, 31, 12.5)} fill="none" stroke={p.a} strokeWidth="4" opacity=".22" />{line(rr(10, 12, 40, 28, 11), p.a, 1.5)}
        {line(rr(15, 17, 30, 17.5, 8), p.b, 0.9, 0.9)}
        {line('M12 22v-3q0-4.5 5-5h4M48 30v3q0 4-5 4.5h-4', p.b, 1.2)}
        <circle cx="22.5" cy="14" r="1.1" fill={p.b} /><circle cx="37.5" cy="37.5" r="1.1" fill={p.b} />
        {line('M12 52h11M37 52h11', p.a, 1.2)}
      </>
    ),
  },
  hero: {
    back: (p, vol) => <g className="bip-cape">{vol('M19 37h22c8 4 13 10 16 17q-6 3-9.5-.5-4 5-8.7.8-4.3 4.7-8.8 0-4.7 4.2-8.8-.8Q13 57 3 54c3-7 8-13 16-17z', p.a, p.b)}{line('M20 41c-3 4-6 8-7 11M40 41c3 4 6 8 7 11', p.b, 1.2, 0.7)}</g>,
    torso: (p, vol) => <>{vol(star(30, 43.5, 4.4), p.c)}{line('M18.5 49h23', p.c, 2)}</>,
    helm: (p, vol) => <>{vol('M11 20L3 15l3.5 6L1 23l5.5 2.5L4 31l7-2zM49 20l8-5-3.5 6 5.5 2-5.5 2.5L56 31l-7-2z', p.c, 'rgba(90,50,0,.35)')}</>,
    mask: (p, vol) => (
      <>
        <path fillRule="evenodd" d="M9.5 22C9.5 14 14 11.5 21 11.5h18c7 0 11.5 2.5 11.5 10.5l-.7 8q-4.8 4.5-12.3 2.7-5-1.4-7.5-4.2-2.5 2.8-7.5 4.2-7.5 1.8-12.3-2.7zM24 19.5a6 6 0 1 0 0 12 6 6 0 1 0 0-12zM36 19.5a6 6 0 1 0 0 12 6 6 0 1 0 0-12z" fill={p.a} />
        <path d="M12 18q3-5 9-5h18q6 0 9 5-6-3-9-3H21q-3 0-9 3z" fill="#FFF" opacity=".3" />
        {vol('M27.5 12h5l-2.5 5z', p.c)}
      </>
    ),
  },
  comet: {
    noAntenna: true,
    back: (p, vol) => (
      <g className="bip-cape">
        {vol('M24 51C5 50-6 37-10 13c9 11 20 17 31 20z', p.b)}{vol('M26 47C11 42 2 30 0 9c8 11 16 16 26 20z', p.a)}
        {line('M-3 25c4 9 10 15 19 19M6 22c3 6 7 10 12 13', '#FFF', 1.2, 0.55)}
        {vol(spark(-9, 7, 4), p.c)}{vol(spark(-1, 1, 2.6), p.c)}
      </g>
    ),
    torso: (p, vol) => <>{vol(star(30, 44, 4.8), p.c)}{line('M18.5 49.5h5.5M36 49.5h5.5', p.a, 1.8)}</>,
    top: (p, vol) => (
      <>
        {vol('M22 14C17 3 25-8 41-14c-4 6-3 10-4 15 4-2 6-5 7-8 4 9 0 18-7 21z', p.a)}
        {vol('M27 14c-3-7 1-13 8-17-2 6 2 8 0 17z', p.c)}
        {vol('M9 21c1-6 7-9.5 21-9.5S50 15 51 21q-6-4-21-4T9 21z', p.b)}{vol(star(30, 13.5, 4), p.c)}
        {vol(spark(12.5, 11, 2.8), '#FFF')}{vol(spark(49.5, 9, 2.2), '#FFF')}
      </>
    ),
  },
  dragon: {
    noAntenna: true,
    back: (p, vol) => (
      <>
        <g className="bip-wing-l">{vol('M18 42C10 40 5 33-3 30c0 6 1 9 3 11 3-.5 4 .5 4.5 3 3-.5 4 .5 5 3q4-1 8.5 0z', p.b)}</g>
        <g className="bip-wing-r">{vol('M42 42c8-2 13-9 21-12 0 6-1 9-3 11-3-.5-4 .5-4.5 3-3-.5-4 .5-5 3q-4-1-8.5 0z', p.b)}</g>
        {line('M40 51c8 4 14 2 16-3', p.body, 4.5)}{vol('M53 49l5-7 2.5 8z', p.c)}
      </>
    ),
    torso: (p, vol) => <>{vol('M23 38.5h14q2 12-7 12.5-9-.5-7-12.5z', p.a)}{line('M24 42.5h12M24.5 46h11', 'rgba(90,50,0,.35)', 1)}</>,
    helm: (p, vol) => (
      <>
        {vol('M14 15C8 11 7 3 10-4c2 6 6 9 12 16z', p.a, 'rgba(90,50,0,.4)')}{vol('M46 15c6-4 7-12 4-19-2 6-6 9-12 16z', p.a, 'rgba(90,50,0,.4)')}
        {vol('M24 13.5L25.5 6l4 7zM28 13L30 2l4 11zM32 13l4.5-6.5.5 7z', p.c)}
        {vol('M11 25L4 22l3 5-4 2.5 8 2zM49 25l7-3-3 5 4 2.5-8 2z', p.c)}
      </>
    ),
    mask: (p) => <><circle cx="27" cy="37.2" r="1" fill={p.face} /><circle cx="33" cy="37.2" r="1" fill={p.face} /><path d="M22.5 34.2l1.6 2.8 1.6-2.8zM34.3 34.2l1.6 2.8 1.6-2.8z" fill="#FFF" /></>,
  },
  samurai: {
    noAntenna: true,
    back: (p, vol) => (
      <>
        <g transform="rotate(52 46 14)">{vol(rr(44, -9, 4, 15, 1.2), '#241A30')}{vol(rr(44.7, 5, 2.6, 12, 0.5), '#D5DAEA')}{vol(rr(41.2, 4, 9.6, 2.6, 1), p.c)}{line('M44.7-6l2.7 2M44.7-2l2.7 2', p.c, 1)}</g>
        {vol('M9 15C4 21 2 28 1 35l10 2.5zM51 15c5 6 7 13 8 20l-10 2.5z', p.b)}
        {line('M3.5 28.5l8 2M56.5 28.5l-8 2M6 22l6 1.5M54 22l-6 1.5', p.c, 1.1)}
      </>
    ),
    torso: (p, vol) => (
      <>
        {line('M18 42.5h24M18 46.5h24', p.c, 1)}{line('M22 39.5v11M26 39.5v11M34 39.5v11M38 39.5v11', p.b, 0.9)}
        {vol(disc(30, 44.5, 3.2), p.c)}
        {vol(rr(7.5, 37.5, 9, 8, 2), p.a, p.b)}{vol(rr(43.5, 37.5, 9, 8, 2), p.a, p.b)}{line('M8.5 41.5h7M44.5 41.5h7', p.c, 1)}
      </>
    ),
    top: (p, vol) => (
      <>
        {vol('M7 18.5C7 5 17-1 30-1s23 6 23 19.5q-4-2.5-7-3-16-3-32 0-3 .5-7 3z', p.a, p.b)}
        {line('M30-1v12M20 1.5q-3 5-3.5 11.5M40 1.5q3 5 3.5 11.5', p.b, 1.2)}
        {line('M7.5 18.3q3.5-2.3 6.5-2.9 16-3 32 0 3 .6 6.5 2.9', p.c, 2)}
        {vol('M30 9C20 8 14-1 14-12 17-4 23 .5 30 .5S43-4 46-12C46-1 40 8 30 9z', p.c, 'rgba(90,50,0,.4)')}
        {vol(disc(30, 6.5, 3), p.b, p.c)}
      </>
    ),
  },
  diver: {
    noAntenna: true,
    back: (p, vol) => <>{vol(rr(13, 33, 9, 17, 4), p.a)}{vol(rr(38, 33, 9, 17, 4), p.a)}</>,
    torso: (p, vol) => <>{line('M22.5 39.5v10.5M37.5 39.5v10.5', p.a, 2.4)}{vol(disc(30, 45, 3.2), '#E3E8F5')}{line('M30 45l1.6-1.6', '#E8384F', 1)}{vol('M12 50l-6 5.5q0 2 3 2h12.5q2 0 2-2.5l-1.5-5zM48 50l6 5.5q0 2-3 2H38.5q-2 0-2-2.5l1.5-5z', p.feet)}</>,
    mask: (p) => (
      <>
        {line('M10 25.5h4M46 25.5h4', '#17143A', 4)}
        <path fillRule="evenodd" d={rr(12.5, 14.5, 35, 22, 9.5) + rr(16, 18, 28, 15, 6.5)} fill={p.a} />
        <path d="M15 21q1-4.5 6.5-5h17q5.5.5 6.5 5-2.5-3-6.5-3h-17q-4 0-6.5 3z" fill="#FFF" opacity=".45" />
      </>
    ),
    top: (p) => (
      <>
        {line('M36 38.5q15 3 17-6V6q0-7-6-8', p.b, 4.6)}{line('M53 30V6q0-7-6-8', p.a, 2.6)}{line('M53 10V6q0-7-6-8', p.c, 4.6)}
        <g className="bip-bubbles" fill="rgba(155,231,255,.25)" stroke="#CFF4FF" strokeWidth="1"><circle cx="41" cy="-4" r="2.6" /><circle cx="36" cy="3.5" r="1.6" /><circle cx="43" cy="-11" r="1.5" /></g>
      </>
    ),
  },
  knight: {
    noAntenna: true,
    helm: (p, vol) => <g className="bip-feather">{vol('M29 11C25 2 31-9 43-9c6 0 11 4 12 10-4-3-7-3-10-1 2 1 3 3 3 5-4-2-7-1.5-9 1 1 1 1.5 2 1 3z', p.a)}{line('M33 8C32 0 37-5 45-5', '#FFF', 1, 0.45)}</g>,
    torso: (p, vol) => (
      <>
        {line('M30 38.5v12M19 45h22', p.b, 1)}
        {vol('M41 39.5q5.5 0 8-2 2.5 2 8 2 1 11-8 16-9-5-8-16z', p.a, p.c)}{line('M49 41v11M44 45h10', p.c, 1.8)}
        {line('M9 47L3 27', '#E3E8F5', 3)}{line('M5.5 42.5l7-2', p.c, 2.4)}
      </>
    ),
    mask: (p, vol) => (
      <>
        {vol('M8.5 20.5C8.5 12 15 8.5 30 8.5s21.5 3.5 21.5 12q-5-3-9-3.3-12.5-1-25 0-4 .3-9 3.3z', p.head, p.b)}
        {line('M30 8.8v7.5', p.c, 2.4)}{line('M17 13.5h6M37 13.5h6M17.5 11h5M37.5 11h5', p.b, 1)}
        {vol(disc(10.5, 22.5, 2.6), p.c)}{vol(disc(49.5, 22.5, 2.6), p.c)}
        <path d="M14 34.5q16 5 32 0l-1.5 3.5q-14.5 4-29 0z" fill={p.b} />
        {[22, 26, 30, 34, 38].map((x) => <circle key={x} cx={x} cy="37.7" r=".8" fill={p.face} />)}
      </>
    ),
  },
  ghost: {
    noAntenna: true, noFeet: true, noArms: true,
    back: (p, vol) => (
      <>
        <ellipse cx="30" cy="30" rx="30" ry="30" fill={p.head} opacity=".09" />
        {vol('M9 26C9 8 17 3 30 3s21 5 21 23c0 9 1.5 17 4 26-3 4-7 4-9.5 0-3 5-8 5-10.5.5-2.5 4.5-7.5 4.5-10 0-2.5 4.5-7.5 4.5-10.5-.5C12 56 8 56 5 52c2.5-9 4-17 4-26z', p.head, p.b)}
      </>
    ),
    mask: (p, vol) => (
      <>
        {vol('M12 38c-4-1-8 1-9 5 4 3 9 1.5 11-1zM48 38c4-1 8 1 9 5-4 3-9 1.5-11-1z', p.c, p.b)}
        {line('M20 42c0 4-.5 6-1.5 8.5M30 43v8M40 42c0 4 .5 6 1.5 8.5', p.b, 1.2, 0.6)}
        <path d="M14 15c2-5 6-7.5 11-8-4 2.5-6.5 5-8 9-.8 2-3.8 1.2-3-1z" fill="#FFF" opacity=".8" />
      </>
    ),
  },
  mecha: {
    noAntenna: true,
    back: (p, vol) => (
      <>
        {vol('M14 40L-1 27l3 14 10 8zM46 40l15-13-3 14-10 8z', p.b)}{vol('M10 40L-1 27l1.5 7L11 45zM50 40l11-13-1.5 7L49 45z', p.a)}
        <g className="bip-flame"><path d="M14 54h7l-3.5 8zM39 54h7l-3.5 8z" fill="#FFD25E" /><path d="M15.5 54h4l-2 5zM40.5 54h4l-2 5z" fill="#FFF" /></g>
      </>
    ),
    torso: (p, vol) => (
      <>
        {vol(rr(6.5, 36.5, 11, 8, 2.5), p.head, p.b)}{vol(rr(42.5, 36.5, 11, 8, 2.5), p.head, p.b)}{line('M9 42h6M45 42h6', p.a, 1.6)}
        {vol('M21 40h7v5h-5zM39 40h-7v5h5z', p.c)}{line('M23 42.5h4M33 42.5h4', 'rgba(60,30,0,.5)', 0.8)}
        {vol('M27 46.5h6l-1 4.5h-4z', p.a)}
      </>
    ),
    helm: (p, vol) => <>{vol(rr(6.5, 17, 6, 16, 2), p.b)}{vol(rr(47.5, 17, 6, 16, 2), p.b)}{line('M8 21h3M8 25h3M8 29h3M49 21h3M49 25h3M49 29h3', p.c, 1)}</>,
    top: (p, vol) => (
      <>
        {vol('M24 14.5L26 5h8l2 9.5z', p.b)}
        {vol('M29 13L10-7l3.5 11L27 15zM31 13L50-7l-3.5 11L33 15z', p.c, 'rgba(90,50,0,.4)')}
        {vol('M26 11h8l-1 5.5h-6z', p.a)}<circle className="bip-led" cx="30" cy="8" r="1.5" fill={p.eye} />
        {vol('M24.5 35.5h11l-2.5 4.5h-6z', p.a)}
      </>
    ),
  },
}
