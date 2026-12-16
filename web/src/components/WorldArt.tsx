import { useId, type ReactNode } from 'react'

/** Les mondes de Bip, dessinés en code. Teinte : variable CSS --c. */
const ART: Record<string, (clip: string) => ReactNode> = {
  // Planète-école : ses continents sont des blocs emboîtés
  tutorial: (clip) => (
    <>
      <path className="wa-pole" d="M70 26V5" />
      <path className="wa-flag" d="M70 5h20l-5 6 5 6H70z" />
      <Ball clip={clip}>
        <g className="wa-d"><rect x="18" y="40" width="42" height="12" rx="5" /><rect x="30" y="55" width="30" height="12" rx="5" /><rect x="30" y="70" width="40" height="12" rx="5" /></g>
        <g className="wa-l"><rect x="70" y="34" width="34" height="11" rx="5" /><rect x="76" y="50" width="30" height="11" rx="5" /></g>
      </Ball>
      <g className="wa-a wa-turn"><path className="wa-pole" d="M9 46v28" /><g className="wa-l"><rect x="4" y="43" width="10" height="9" rx="2" /><rect x="4" y="68" width="10" height="9" rx="2" /></g><rect x="3" y="54" width="12" height="12" rx="4" className="wa-w" /></g>
    </>
  ),
  // Station en anneau, hublots allumés
  world1: () => (
    <>
      <g className="wa-d"><rect x="50" y="2" width="20" height="13" rx="3" /><rect x="50" y="105" width="20" height="13" rx="3" /></g>
      <path className="wa-line" d="M60 2v13M60 105v13M50 8.5h20M50 111.5h20" />
      <circle className="wa-hole" cx="60" cy="60" r="40" />
      <g className="wa-a wa-turn">
        <path className="wa-spoke" d="M60 22v76M22 60h76" />
        <circle className="wa-ring" cx="60" cy="60" r="40" />
        <circle className="wa-ring-dark" cx="60" cy="60" r="45" />
        <circle className="wa-ports" cx="60" cy="60" r="39" />
      </g>
      <circle className="wa-c" cx="60" cy="60" r="17" />
      <path className="wa-shade" d="M60 43a17 17 0 0 1 0 34 24 24 0 0 0 0-34z" />
      <circle className="wa-x" cx="57" cy="60" r="8" />
      <circle className="wa-w wa-a wa-blink" cx="57" cy="60" r="4" />
    </>
  ),
  // Fonderie : croûte sombre, lave, cheminées et engrenage
  world2: (clip) => (
    <>
      <g className="wa-smoke"><circle className="wa-a wa-puff" cx="43" cy="12" r="6" /><circle className="wa-a wa-puff b" cx="61" cy="8" r="7" /></g>
      <g className="wa-d"><rect x="37" y="16" width="12" height="26" rx="2" /><rect x="54" y="11" width="14" height="26" rx="2" /></g>
      <path className="wa-stripe" d="M37 21h12M54 17h14" />
      <g className="wa-a wa-turn wa-gear"><circle cx="92" cy="38" r="13" /><circle className="wa-cog" cx="92" cy="38" r="16" /><circle className="wa-x" cx="92" cy="38" r="5" /></g>
      <Ball clip={clip} base="wa-x">
        <path className="wa-lava" d="M18 58l16 6 8-9 14 12 12-5 8 10 26-7M34 64l4 18 12 6M68 62l2 22-8 14M56 67l-6-24M78 72l14 12" />
        <path className="wa-c" d="M46 44q8-5 14 1 4 7-5 8-11 0-9-9z" />
      </Ball>
    </>
  ),
  // Lune Écho : cratères, antenne, ondes
  echo: (clip) => (
    <>
      <g className="wa-waves"><path className="wa-a wa-blink" d="M92 20a12 12 0 0 1 8 8" /><path className="wa-a wa-blink b" d="M95 10a22 22 0 0 1 15 15" /><path className="wa-a wa-blink c" d="M98 0a32 32 0 0 1 22 22" /></g>
      <Ball clip={clip}>
        <g className="wa-d"><circle cx="42" cy="52" r="10" /><circle cx="66" cy="76" r="12" /><circle cx="38" cy="77" r="6" /><circle cx="74" cy="50" r="5" /></g>
        <g className="wa-l"><path d="M32 54a10 10 0 0 0 19 3 12 12 0 0 1-19-3zM54 78a12 12 0 0 0 23 3 14 14 0 0 1-23-3z" /></g>
      </Ball>
      <path className="wa-pole" d="M76 34l6-7" />
      <path className="wa-w" d="M73 20a12 12 0 0 0 17 16z" />
      <circle className="wa-flag" cx="87" cy="23" r="3.4" />
    </>
  ),
  // Comète : une traînée et des caisses accrochées à la roche
  cargo: () => (
    <>
      <g className="wa-a wa-trail"><path className="wa-tail" d="M30 52Q70 30 117 3 92 50 70 90z" /><path className="wa-tail in" d="M40 56Q74 38 104 18 84 54 64 82z" /></g>
      <path className="wa-c" d="M24 54l17-9 19 4 14 15 1 19-13 17-20 5-18-9-9-19z" />
      <path className="wa-l" d="M24 54l17-9 6 12-14 11-18 9z" />
      <path className="wa-shade" d="M74 64l1 19-13 17-20 5-18-9 30-3z" />
      <g className="wa-crate"><rect x="46" y="60" width="20" height="18" rx="3" /><rect x="29" y="72" width="16" height="15" rx="3" /><rect x="51" y="42" width="15" height="14" rx="3" /></g>
      <path className="wa-line" d="M46 69h20M56 60v18M29 79h16M51 49h15" />
    </>
  ),
  // Observatoire : coupole ouverte, faisceau, cercle gradué
  zenith: (clip) => (
    <>
      <path className="wa-beam wa-a wa-sweep" d="M62 26L74-6l30 12z" />
      <path className="wa-d" d="M41 34a19 19 0 0 1 38 0v8H41z" />
      <path className="wa-l" d="M41 34a19 19 0 0 1 13-18v26H41z" />
      <path className="wa-x" d="M60 15a19 19 0 0 1 9 2v25h-9z" />
      <Ball clip={clip}><path className="wa-d" d="M14 74q24 8 46 2t46 4v30H14z" /><path className="wa-l" d="M18 56q20-7 38 0t26-2q-4 9-24 9t-40-7z" /></Ball>
      <g transform="rotate(-14 60 66)"><path className="wa-orbit" d="M8 66a52 13 0 0 0 104 0" /><path className="wa-ticks" d="M8 66a52 13 0 0 0 104 0" /></g>
    </>
  ),
  // Nébuleuse : un labyrinthe de lumière
  dedale: () => (
    <>
      <g className="wa-cloud"><circle cx="40" cy="44" r="32" /><circle cx="80" cy="48" r="30" /><circle cx="58" cy="80" r="33" /></g>
      <circle className="wa-hole" cx="60" cy="60" r="42" />
      <g className="wa-maze">
        <g className="wa-a wa-turn"><circle cx="60" cy="60" r="42" strokeDasharray="190 22 40 12" /><path d="M60 18v11" /></g>
        <g className="wa-a wa-turn back"><circle cx="60" cy="60" r="31" strokeDasharray="70 16 92 17" /><path d="M91 60H80" /></g>
        <g className="wa-a wa-turn"><circle cx="60" cy="60" r="20" strokeDasharray="88 18 8 12" /></g>
      </g>
      <path className="wa-w wa-a wa-blink" d="M60 48l3.4 8.6L72 60l-8.6 3.4L60 72l-3.4-8.6L48 60l8.6-3.4z" />
    </>
  ),
}

/** Sphère ombrée, avec son relief dessiné dedans. */
function Ball({ clip, base = 'wa-c', children }: { clip: string; base?: string; children?: ReactNode }) {
  return (
    <>
      <clipPath id={clip}><circle cx="60" cy="60" r="38" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect className={base} width="120" height="120" />
        {children}
        <path className="wa-shade" fillRule="evenodd" d="M0 0h120v120H0zM48 10a41 41 0 1 0 0 82 41 41 0 0 0 0-82z" />
        <ellipse className="wa-shine" cx="44" cy="34" rx="13" ry="6" transform="rotate(-38 44 34)" />
      </g>
    </>
  )
}

/**
 * Le dessin d'un monde. Un monde inconnu (ajouté par l'API) reçoit une planète à anneau.
 * @param live joue les animations en continu ; sinon seulement au survol de son bouton
 */
export function WorldArt({ id, size, live = false }: { id: string; size?: number; live?: boolean }) {
  const clip = `wa${useId().replace(/\W/g, '')}`
  return (
    <svg className={`world-art${live ? ' live' : ''}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      {ART[id]?.(clip) ?? (
        <>
          <path className="wa-orbit" d="M8 60a52 13 0 0 1 104 0" transform="rotate(-16 60 60)" />
          <Ball clip={clip}><path className="wa-d" d="M14 50q46 12 92-4v12q-46 14-92 4zM14 76q46 12 92-4v8q-46 14-92 4z" /></Ball>
          <path className="wa-orbit" d="M8 60a52 13 0 0 0 104 0" transform="rotate(-16 60 60)" />
        </>
      )}
    </svg>
  )
}
