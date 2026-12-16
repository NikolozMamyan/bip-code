import type { BlockKind } from './types'

export type Category = 'move' | 'action' | 'variable' | 'loop' | 'cond' | 'func'

export const CAT_COLOR: Record<Category, string> = {
  move: '#5FD3FF',
  action: '#B6F36B',
  variable: '#FFD25E',
  loop: '#B9A6FF',
  cond: '#FF9A7E',
  func: '#FF8FD0',
}

const IC_LOOP = 'M4.5 11a7.5 7.5 0 0 1 13.4-4.6M19 3v4h-4M19.5 13a7.5 7.5 0 0 1-13.4 4.6M5 21v-4h4'

/** Libellés et descriptions : clés blocks.<type>.label / .desc dans i18n/locales/*.json */
export interface BlockDef {
  cat: Category
  /** tracé en trait (stroke) */
  ics: string
  /** tracé plein (fill) */
  icf: string
}

export const BLOCKS: Record<BlockKind, BlockDef> = {
  move: { cat: 'move', ics: '', icf: 'M5 12a3 4 0 1 0 6 0a3 4 0 1 0 -6 0zM6.2 18.6a1.8 1.5 0 1 0 3.6 0a1.8 1.5 0 1 0 -3.6 0zM13 6a3 4 0 1 0 6 0a3 4 0 1 0 -6 0zM14.2 12.6a1.8 1.5 0 1 0 3.6 0a1.8 1.5 0 1 0 -3.6 0z' },
  left: { cat: 'move', ics: 'M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8M3 3v5h5', icf: 'M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0z' },
  right: { cat: 'move', ics: 'M21 12a9 9 0 1 1-9-9 9.7 9.7 0 0 1 6.7 2.7L21 8M21 3v5h-5', icf: 'M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0z' },
  jump: { cat: 'move', ics: 'M3 19h4M17 19h4M5 16C6 6 18 6 19 16M16 13.5l3 2.5 2-3.5', icf: '' },
  open: { cat: 'action', ics: 'M4 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M10.8 12.2L20 3M16.5 6.5l2.5 2.5M14 9l2 2', icf: '' },
  setvar: { cat: 'variable', ics: 'M4 9h16v11H4zM4 9l2-4h12l2 4M10 13h4', icf: '' },
  repeat: { cat: 'loop', ics: IC_LOOP, icf: '' },
  loopwhile: { cat: 'loop', ics: IC_LOOP, icf: 'M10.3 12a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0z' },
  read: { cat: 'variable', ics: 'M3 4h18v12H3zM8 20h8M12 16v4M7 9l2 2-2 2M11 13h4', icf: '' },
  activate: { cat: 'action', ics: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1', icf: '' },
  wait: { cat: 'move', ics: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18', icf: '' },
  zap: { cat: 'action', ics: '', icf: 'M13 2L4 14h6l-1 8 9-12h-6z' },
  func: { cat: 'func', ics: 'M8 4C5.5 4 7 11 4 12c3 1 1.500 8 4 8M16 4c2.500 0 1 7 4 8-3 1-1.500 8-4 8M10 12h4', icf: '' },
  call: { cat: 'func', ics: 'M5 12h12M12 6l6 6-6 6M4 5v14', icf: '' },
  cond: { cat: 'cond', ics: 'M12 21v-8M12 13L6 7M12 13l6-6M6 7h4M6 7v4M18 7h-4M18 7v4', icf: '' },
}

/** Vitesses d'animation (ms par étape) : lent, normal, rapide. */
export const SPEEDS = [720, 430, 210] as const
export const SPEED_KEYS = ['slow', 'normal', 'fast'] as const
