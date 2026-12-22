/** Couleur de chaque agent de l'escorte : Nova (cyan), Zoé (rose) */
const AGENT_COLORS = ['#5FD3FF', '#FF8FD0']

/** Agent de l'escorte dans un repère 60×60 : robot volant à visière, propulseur ; rot = direction du canon (degrés). Éteint : posé, yeux fermés. */
export function AgentFigure({ index, rot, on, ko, moveMs }: { index: number; rot: number; on: boolean; ko: boolean; moveMs: number }) {
  const c = AGENT_COLORS[index] ?? AGENT_COLORS[0]
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
      <ellipse className="agent-shadow" cx="30" cy="54" rx="11" ry="3" fill="rgba(0,0,0,.35)" />
      <g className="agent-body">
        {on && !ko && <path className="agent-flame" d="M25 44q5 12 10 0z" fill="#FFD25E" />}
        <g style={{ transformOrigin: '30px 30px', transform: `rotate(${rot}deg)`, transition: `transform ${moveMs}ms ease` }}>
          <rect x="40" y="27" width="10" height="6" rx="3" fill="#3B3296" stroke={c} strokeWidth="1.5" />
        </g>
        <line x1="30" y1="9" x2="30" y2="16" stroke="#C9C3FF" strokeWidth="2.5" strokeLinecap="round" />
        {index === 0
          ? <path d="M30 2.5l1.6 3.2 3.5.5-2.5 2.4.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.4 3.5-.5z" fill={c} />
          : <path d="M30 8.5c-1.4-2.7-5-1.8-5 .8 0 2 5 4.5 5 4.5s5-2.5 5-4.5c0-2.6-3.6-3.5-5-.8z" fill={c} />}
        <rect x="14" y="15" width="32" height="29" rx="13" fill="#F6F5FF" stroke={c} strokeWidth="2.5" />
        <rect x="18" y="21" width="24" height="12" rx="6" fill="#1B1840" />
        {ko
          ? <path d="M21 24l5 5M26 24l-5 5M34 24l5 5M39 24l-5 5" stroke="#9A93C9" strokeWidth="2" strokeLinecap="round" />
          : !on
          ? <path d="M21.5 27.5h6M32.5 27.5h6" stroke="#6E67A8" strokeWidth="2.2" strokeLinecap="round" />
          : <><circle className="agent-eye" cx="24.5" cy="27" r="2.8" fill={c} /><circle className="agent-eye" cx="35.5" cy="27" r="2.8" fill={c} /></>}
        <path d="M22 38h16" stroke={c} strokeWidth="2" strokeLinecap="round" opacity=".7" />
      </g>
    </svg>
  )
}

/** Petit badge au-dessus d'un agent : éteint (bouton marche) ou activé (viseur) */
export function PowerBadge({ on }: { on: boolean }) {
  return (
    <span className={`order-badge ${on ? 'order-on' : 'order-off'}`} aria-hidden="true">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1B1840" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {on ? <path d="M12 3v5M12 16v5M3 12h5M16 12h5M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8" /> : <path d="M12 3v8M7 6.5a8 8 0 1 0 10 0" />}
      </svg>
    </span>
  )
}

/** Blindé (2 tirs) : robot à chenilles, jauge de vie ; fissuré après le premier tir */
export function TankFigure({ hurt }: { hurt: boolean }) {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
      <ellipse cx="30" cy="54" rx="18" ry="3.5" fill="rgba(0,0,0,.35)" />
      <rect x="20" y="3" width="9" height="4" rx="2" fill="#FF5D73" />
      <rect x="31" y="3" width="9" height="4" rx="2" fill={hurt ? '#4A4380' : '#FF5D73'} />
      <g className="tank-body">
        <rect x="9" y="41" width="42" height="11" rx="5.5" fill="#1D1856" />
        <g className="tank-wheels" fill="#6156D6">
          <circle cx="16" cy="46.5" r="3" /><circle cx="25" cy="46.5" r="3" /><circle cx="35" cy="46.5" r="3" /><circle cx="44" cy="46.5" r="3" />
        </g>
        <rect x="11" y="22" width="38" height="21" rx="6" fill="#3B3296" stroke="#FF9A3C" strokeWidth="2.5" />
        <path d="M17 28h8M17 34h8M35 28h8M35 34h8" stroke="#6156D6" strokeWidth="2" strokeLinecap="round" />
        <rect x="18" y="10" width="24" height="14" rx="5" fill="#2A2466" stroke="#FF9A3C" strokeWidth="2.5" />
        <rect className="tank-eye" x="22" y="15" width="16" height="4.5" rx="2.2" fill="#FF5D73" />
        {hurt && <path d="M31 22l-4 7 5 3-3 7" stroke="#FFD25E" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {hurt && <g className="tank-sparks" fill="#FFD25E"><circle cx="40" cy="20" r="1.5" /><circle cx="44" cy="15" r="1.2" /><circle cx="37" cy="13" r="1" /></g>}
      </g>
    </svg>
  )
}

/** Sentinelle : tourelle sur trépied, l'œil tourné vers la ligne qu'elle surveille */
export function SentryFigure({ dir }: { dir: number }) {
  return (
    <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
      <ellipse cx="30" cy="54" rx="15" ry="3.5" fill="rgba(0,0,0,.35)" />
      <path d="M30 36L16 52M30 36L44 52M30 36v18" stroke="#6156D6" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="30" cy="27" r="14" fill="#2A2466" stroke="#FF5D73" strokeWidth="2.5" />
      <g style={{ transformOrigin: '30px 27px', transform: `rotate(${dir * 90}deg)` }}>
        <rect x="38" y="23.5" width="13" height="7" rx="3" fill="#3B3296" stroke="#FF5D73" strokeWidth="1.5" />
        <circle className="sentry-eye" cx="35" cy="27" r="5" fill="#FF5D73" />
        <circle cx="36" cy="27" r="1.8" fill="#FFE1E6" />
      </g>
    </svg>
  )
}
