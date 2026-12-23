import type { ReactNode } from 'react'
import { useTrans } from '../i18n/useTrans'

/** Briques communes des écrans du menu : une icône d'abord, un mot ensuite. */

const ICONS = {
  daily: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17M9 15l2.2 2.2L15.5 13" /></>,
  infinite: <path d="M12 12c-2-2.7-3.6-4-5.6-4a4 4 0 0 0 0 8c2 0 3.6-1.3 5.6-4s3.6-4 5.6-4a4 4 0 0 1 0 8c-2 0-3.6-1.3-5.6-4z" />,
  arena: <path d="M4 4l11.5 11.5M20 4L8.5 15.5M13 18l5-5M11 18l-5-5M17 17l3 3M7 17l-3 3" />,
  creator: <path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5" />,
  lab: <path d="M9 3h6M10 3v6l-5 8.5A2.3 2.3 0 0 0 7 21h10a2.3 2.3 0 0 0 2-3.5L14 9V3M7.5 15h9" />,
  ship: <><path d="M12 2.5c3.5 2.5 5 6 5 9.5l-1.5 5h-7L7 12c0-3.5 1.5-7 5-9.5z" /><circle cx="12" cy="10" r="1.8" /><path d="M7 12.5L4 16v3l4-2M17 12.5l3 3.5v3l-4-2M12 19.5V22" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  certificates: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M7 9h6M7 12h4" /><circle cx="17" cy="17" r="3" /><path d="M15.5 19.5L15 23l2-1 2 1-.5-3.5" /></>,
  trophy: <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" /></>,
  friends: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M16 5a3.5 3.5 0 0 1 0 6.5M18 15.5c1.8.7 3 2.2 3.5 4.5" /></>,
  class: <path d="M2 9l10-5 10 5-10 5zM6 11.5V16c2 2 10 2 12 0v-4.5M22 9v6" />,
  medal: <><circle cx="12" cy="15" r="5.5" /><path d="M8.5 10.5L5 3h5l2 4 2-4h5l-3.5 7.5" /></>,
  history: <path d="M4 5v5h5M4.5 10a8 8 0 1 1-.5 4M12 8v4.5l3 2" />,
  book: <path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />,
  play: <path d="M7 4.5l12 7.5-12 7.5z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  image: <><rect x="3" y="4.5" width="18" height="15" rx="3" /><circle cx="8.5" cy="10" r="1.8" /><path d="M4 18l5.5-5 3.5 3 3-2.5 4.5 4" /></>,
  repeat: <path d="M4 12a8 8 0 0 1 13.7-5.6L20 9M20 4v5h-5M20 12a8 8 0 0 1-13.7 5.6L4 15M4 20v-5h5" />,
  spark: <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" />,
  short: <><circle cx="6" cy="6" r="2.8" /><circle cx="6" cy="18" r="2.8" /><path d="M8.3 7.7L20 17M8.3 16.3L20 7" /></>,
  bug: <><rect x="7.5" y="8" width="9" height="12" rx="4.5" /><path d="M9 8a3 3 0 0 1 6 0M12 12v8M7.5 12L4 10M7.5 16H3.5M16.5 12l3.5-2M16.5 16h4" /></>,
  maps: <path d="M3 6l6-2.5 6 2.5 6-2.5V18l-6 2.5L9 18l-6 2.5zM9 3.5V18M15 6v14.5" />,
  heart: <path d="M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2C20.5 15 12 20 12 20z" />,
  look: <><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.5.3-2.8 2-2.8H18a3 3 0 0 0 3-3.5C20.5 7 16.7 3 12 3z" /><path d="M7.5 12h.01M10 7.5h.01M15 7.5h.01" /></>,
  flag: <path d="M5 21V4M5 4.5c5-2.5 8 2.5 14 0v9c-6 2.5-9-2.5-14 0" />,
  chart: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  room: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></>,
  maze: <path d="M4 20V4h16v16H8V8h8v8h-4v-4" />,
  vault: <><circle cx="8" cy="12" r="4" /><path d="M12 12h9M18 12v3.5M15 12v2.5" /></>,
  depot: <><rect x="3.5" y="12" width="8" height="8" rx="1" /><rect x="12.5" y="12" width="8" height="8" rx="1" /><rect x="8" y="3.5" width="8" height="8" rx="1" /></>,
  everyone: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  share: <path d="M12 15V3.5M8 7l4-3.5L16 7M5 12v8h14v-8" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />,
  lock: <><rect x="5" y="11" width="14" height="9.5" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M4 7.5l8 6 8-6" /></>,
  eye: <><path d="M2.5 12C5 7.5 8.5 5.5 12 5.5s7 2 9.5 6.5c-2.5 4.5-6 6.5-9.5 6.5S5 16.5 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  link: <path d="M10 14a4.5 4.5 0 0 0 6.5.3l3-3a4.5 4.5 0 0 0-6.4-6.4L12 6M14 10a4.5 4.5 0 0 0-6.5-.3l-3 3a4.5 4.5 0 0 0 6.4 6.4L12 18" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  focus: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  save: <path d="M6 3.5h12V21l-6-4.5L6 21z" />,
  download: <path d="M12 3.5V15M8 11.5l4 3.5 4-3.5M5 16v4h14v-4" />,
  box: <path d="M4 9h16v11H4zM4 9l2-4h12l2 4M10 13h4" />,
  steps: <path d="M5 12h12M12 6.5l6 5.5-6 5.5" />,
  blocks: <><rect x="3.5" y="4" width="11" height="6.5" rx="2" /><rect x="3.5" y="13.5" width="17" height="6.5" rx="2" /></>,
  galaxy: <><circle cx="12" cy="12" r="5" /><path d="M7.3 13.8C4 16 2.2 17.8 2.8 18.9c.9 1.6 5.8 0 11-3s8.6-6.3 7.7-7.9c-.6-1.1-3-.7-6.1.5" /></>,
  dashboard: <><path d="M3.5 18a8.5 8.5 0 1 1 17 0zM12 18l4-6" /><path d="M7 14h.01M9 10.5h.01" /></>,
  solar: <path d="M6 5h12l3 11H3zM12 5v11M4.5 10.5h15M12 16v4M8 20h8" />,
  reactor: <><circle cx="12" cy="12" r="1.5" /><ellipse cx="12" cy="12" rx="9.5" ry="4" /><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(60 12 12)" /><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(120 12 12)" /></>,
  antenna: <path d="M12 12v9M8.5 21h7M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13M12 11.5h.01" />,
  telescope: <path d="M3 14l2.5 4.3L20 10l-3.5-6zM11 15l-3.5 6M12.5 14.5L16 21" />,
  compass: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  crystal: <path d="M12 2.5L20 9l-8 12.5L4 9zM4 9h16M9 9l3 12.5L15 9l-3-6.5z" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5h.01" /></>,
} as const
export type IconName = keyof typeof ICONS

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

/** Onglets d'un écran : une seule chose à la fois, au lieu d'une longue page. */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; icon: IconName; label: string; count?: number }[]; value: T; onChange: (id: T) => void }) {
  const { t } = useTrans()
  return (
    <div className="ui-tabs" role="group" aria-label={t('ui.tabs')}>
      {tabs.map((tab) => (
        <button type="button" key={tab.id} className={`tap ui-tab${value === tab.id ? ' on' : ''}`} aria-pressed={value === tab.id} onClick={() => onChange(tab.id)}>
          <Icon name={tab.icon} size={20} /><span>{tab.label}</span>
          {!!tab.count && <i className="mode-dot">{tab.count}</i>}
        </button>
      ))}
    </div>
  )
}

/** Rien à montrer : une grande icône et une phrase, avec l'action utile dessous. */
export function Empty({ icon, text, children }: { icon: IconName; text: string; children?: ReactNode }) {
  return (
    <div className="ui-empty">
      <Icon name={icon} size={44} />
      <p>{text}</p>
      {children}
    </div>
  )
}

/** Aide « ⓘ » repliée : l'explication n'apparaît que si on la demande. Le parent doit être en position relative. */
export function Info({ text }: { text: string }) {
  const { t } = useTrans()
  return (
    <details className="hub-info" onBlur={(e) => { e.currentTarget.open = false }}>
      <summary aria-label={t('ui.help')} title={t('ui.help')}><Icon name="info" /></summary>
      <p>{text}</p>
    </details>
  )
}

/** Bouton réduit à son icône ; le mot reste lu par les lecteurs d'écran et au survol. */
export function IconButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" className="tap ui-icon-btn" aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon name={icon} /></button>
}
