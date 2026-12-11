import type { BlockDef } from '../game/blocks'

const STAR_PATH = 'M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z'

export function Star({ size = 12, on }: { size?: number; on: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR_PATH} fill={on ? '#FFD25E' : '#3A3577'} />
    </svg>
  )
}

export function Stars({ count, size = 12 }: { count: number; size?: number }) {
  return (
    <>
      {[1, 2, 3].map((k) => (
        <Star key={k} size={size} on={k <= count} />
      ))}
    </>
  )
}

export function BipLogo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden="true">
      <line x1="30" y1="5" x2="30" y2="14" stroke="#14240A" strokeWidth="3" strokeLinecap="round" />
      <circle cx="30" cy="6" r="4" fill="#FF7E67" />
      <rect x="10" y="14" width="40" height="32" rx="12" fill="#14240A" />
      <circle cx="23" cy="30" r="4.5" fill="#B6F36B" />
      <circle cx="37" cy="30" r="4.5" fill="#B6F36B" />
    </svg>
  )
}

export function BlockIcon({ def, size, strokeWidth }: { def: BlockDef; size: number; strokeWidth: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {def.icf && <path d={def.icf} fill="#16123A" />}
      {def.ics && <path d={def.ics} fill="none" stroke="#16123A" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  )
}

export function LockIcon({ size = 14, color = '#948DCB' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}
