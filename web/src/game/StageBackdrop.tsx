import type { CSSProperties } from 'react'
import { WorldArt } from '../components/WorldArt'

/** Petit générateur pseudo-aléatoire stable : même niveau → même décor. */
function rng(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const GLYPHS = ['{ }', 'if', '01', '=>', 'x=', '( )', '↻', '#', '10', '< >', '[ ]', '++']

/**
 * Décor animé derrière le plateau, généré en code (aucune image à charger) :
 * « lab » pour le tutoriel, « espace » pour la station. Teinté par la couleur du niveau,
 * et disposé différemment à chaque niveau.
 */
export function StageBackdrop({ theme, color, seed }: { theme: string; color: string; seed: string }) {
  const r = rng(seed)
  const style = { '--lv': color } as CSSProperties

  if (theme === 'tutorial') {
    const glyphs = Array.from({ length: 10 }, (_, i) => ({
      g: GLYPHS[Math.floor(r() * GLYPHS.length)],
      left: 4 + r() * 92,
      delay: -r() * 14,
      dur: 11 + r() * 8,
      size: 11 + r() * 9,
      key: i,
    }))
    return (
      <div className="backdrop bd-lab" style={style} aria-hidden="true">
        <div className="bd-glow" style={{ left: `${20 + r() * 60}%` }} />
        <div className="bd-rings" style={{ left: `${r() > 0.5 ? 82 : 18}%` }}><i /><i /><i /></div>
        <div className="bd-floor" />
        <div className="bd-scan" />
        {glyphs.map((s) => (
          <span key={s.key} className="bd-glyph" style={{ left: `${s.left}%`, animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s`, fontSize: s.size }}>{s.g}</span>
        ))}
      </div>
    )
  }

  const planetLeft = r() > 0.5 ? 78 + r() * 10 : 4 + r() * 12
  const planetTop = 8 + r() * 50
  const planetSize = 110 + r() * 80
  const dust = Array.from({ length: 14 }, (_, i) => ({ left: r() * 100, top: r() * 100, delay: -r() * 10, dur: 8 + r() * 10, key: i }))
  return (
    <div className="backdrop bd-space" style={style} aria-hidden="true">
      {theme === 'world2' && <div className="bd-forge" />}
      <div className="bd-nebula" style={{ left: `${10 + r() * 50}%`, top: `${-20 + r() * 40}%` }} />
      <div className="bd-nebula two" style={{ left: `${40 + r() * 50}%`, top: `${40 + r() * 40}%` }} />
      <div className="bd-stars far" />
      <div className="bd-stars near" />
      <div className="bd-world" style={{ left: `${planetLeft}%`, top: `${planetTop}%`, width: planetSize }}><WorldArt id={theme} /></div>
      {theme !== 'world1' && (
        <svg className="bd-station" style={{ left: `${planetLeft > 50 ? 6 + r() * 14 : 70 + r() * 16}%`, top: `${8 + r() * 20}%` }} width="90" height="90" viewBox="0 0 90 90">
          <circle cx="45" cy="45" r="32" fill="none" stroke="rgba(201,195,255,.35)" strokeWidth="6" />
          <circle cx="45" cy="45" r="32" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="1.5" strokeDasharray="4 8" />
          <path d="M45 13v64M13 45h64" stroke="rgba(201,195,255,.3)" strokeWidth="3" />
          <rect x="37" y="37" width="16" height="16" rx="4" fill="rgba(201,195,255,.45)" />
          <circle cx="45" cy="13" r="3" fill="var(--lv)" className="bd-blink" />
        </svg>
      )}
      <span className="bd-shoot" style={{ top: `${10 + r() * 30}%`, animationDelay: `${2 + r() * 6}s` }} />
      {dust.map((d) => (
        <span key={d.key} className="bd-dust" style={{ left: `${d.left}%`, top: `${d.top}%`, animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s` }} />
      ))}
    </div>
  )
}
