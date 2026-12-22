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
  shield: { cat: 'action', ics: 'M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6zM9 12l2 2 4-4', icf: '' },
  func: { cat: 'func', ics: 'M8 4C5.5 4 7 11 4 12c3 1 1.500 8 4 8M16 4c2.500 0 1 7 4 8-3 1-1.500 8-4 8M10 12h4', icf: '' },
  call: { cat: 'func', ics: 'M5 12h12M12 6l6 6-6 6M4 5v14', icf: '' },
  nova: { cat: 'func', ics: 'M8 9h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3zM12 9V5M9 14h.01M15 14h.01M12 2.5l.8 1.6 1.7.3-1.2 1.2.3 1.7-1.6-.8-1.6.8.3-1.7-1.2-1.2 1.7-.3z', icf: '' },
  zoe: { cat: 'func', ics: 'M8 9h8a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3zM12 9V5M9 14h.01M15 14h.01M12 5.5c-1-1.8-3.500-1.200-3.500.6 0 1.500 3.500 3 3.500 3s3.500-1.500 3.500-3c0-1.800-2.500-2.400-3.500-.6z', icf: '' },
  funcx: { cat: 'func', ics: 'M7 4C4.500 4 6 11 3 12c3 1 1.500 8 4 8M17 4c2.500 0 1 7 4 8-3 1-1.500 8-4 8M9.500 9.500l5 5M14.500 9.500l-5 5', icf: '' },
  callx: { cat: 'func', ics: 'M4 5v14M8 12h6M11 9l3 3-3 3M17 9.500l4 5M21 9.500l-4 5', icf: '' },
  ret: { cat: 'func', ics: 'M9 6l-5 5 5 5M4 11h10a6 6 0 0 1 6 6v2', icf: '' },
  getr: { cat: 'func', ics: 'M10 5h10v14H10zM17 12H4M7 9l-3 3 3 3', icf: '' },
  list: { cat: 'variable', ics: 'M3 7h18v10H3zM9 7v10M15 7v10', icf: '' },
  readlist: { cat: 'variable', ics: 'M3 4h18v10H3zM9 4v10M15 4v10M12 14v6M9 17l3 3 3-3', icf: '' },
  append: { cat: 'variable', ics: 'M2 7h12v10H2zM8 7v10M20 9v6M17 12h6', icf: '' },
  reverse: { cat: 'variable', ics: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', icf: '' },
  item: { cat: 'variable', ics: 'M3 11h18v9H3zM9 11v9M15 11v9M12 2v6M9.5 5.5L12 8l2.500-2.500', icf: '' },
  foreach: { cat: 'loop', ics: 'M3 4h18v6H3zM9 4v6M15 4v6M5 15a7 5 0 0 0 13 2M18 13v4h-4', icf: '' },
  movex: { cat: 'move', ics: 'M3 12h11M10 8l4 4-4 4M17 10l4 5M21 10l-4 5', icf: '' },
  openx: { cat: 'action', ics: 'M3 15a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M9.8 12.2L18 4M14.500 7.500l2.500 2.500M17 15l4 5M21 15l-4 5', icf: '' },
  scan: { cat: 'variable', ics: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4', icf: '' },
  calc: { cat: 'variable', ics: 'M4 8h6M7 5v6M14 8h6M5 15l4 4M9 15l-4 4M14 17h6M17 14.5h.01M17 19.5h.01', icf: '' },
  setr: { cat: 'variable', ics: 'M5 4h14v16H5zM9 9h6M9 13h6', icf: '' },
  addr: { cat: 'variable', ics: 'M5 4h14v16H5zM12 8.5v7M8.5 12h7', icf: '' },
  inc: { cat: 'variable', ics: 'M5 4v16M9.5 4v16M14 4v16M18.5 4v16M3 17L21 7', icf: '' },
  keep: { cat: 'variable', ics: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4', icf: '' },
  mover: { cat: 'move', ics: 'M3 12h11M10 8l4 4-4 4M18 5h3v14h-3', icf: '' },
  cond: { cat: 'cond', ics: 'M12 21v-8M12 13L6 7M12 13l6-6M6 7h4M6 7v4M18 7h-4M18 7v4', icf: '' },
}

/** Vitesses d'animation (ms par étape) : lent, normal, rapide. */
export const SPEEDS = [720, 430, 210] as const
export const SPEED_KEYS = ['slow', 'normal', 'fast'] as const
