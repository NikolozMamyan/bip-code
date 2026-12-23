import type { Sfx } from '../game/sfx'

export type Glyph = 'spark' | 'star' | 'note' | 'smoke' | 'bubble' | 'petal' | 'confetti' | 'flame' | 'coin' | 'bolt' | 'paw' | 'heart'
/** Trajet des particules : éclat tout autour, montée, pluie, souffle vers la droite. */
export type Flow = 'burst' | 'rise' | 'rain' | 'breath'
/** `act` : geste (keyframes `do-…` de hub.css), au toucher et en danse de victoire. `trail` : traces laissées sur le plateau. */
export interface SkinMove { act: string; glyph: Glyph; flow: Flow; sound: Sfx; trail: Glyph; ring?: boolean; slash?: boolean }

const MOVES: Record<string, SkinMove> = {
  cat: { act: 'pounce', glyph: 'paw', flow: 'burst', sound: 'jump', trail: 'paw' },
  astro: { act: 'float', glyph: 'star', flow: 'rise', sound: 'think', trail: 'star' },
  dj: { act: 'beat', glyph: 'note', flow: 'rise', sound: 'win', trail: 'note', ring: true },
  ninja: { act: 'vanish', glyph: 'smoke', flow: 'burst', sound: 'whoosh', trail: 'smoke' },
  wizard: { act: 'cast', glyph: 'star', flow: 'burst', sound: 'crystal', trail: 'spark', ring: true },
  pirate: { act: 'sway', glyph: 'coin', flow: 'rain', sound: 'star', trail: 'coin' },
  king: { act: 'bow', glyph: 'coin', flow: 'burst', sound: 'badge', trail: 'spark' },
  golden: { act: 'spin', glyph: 'spark', flow: 'burst', sound: 'star', trail: 'spark', ring: true },
  party: { act: 'jump', glyph: 'confetti', flow: 'burst', sound: 'win', trail: 'confetti' },
  neon: { act: 'glitch', glyph: 'bolt', flow: 'burst', sound: 'zap', trail: 'bolt', ring: true },
  hero: { act: 'fly', glyph: 'bolt', flow: 'burst', sound: 'jump', trail: 'bolt' },
  comet: { act: 'fly', glyph: 'star', flow: 'rain', sound: 'comet', trail: 'star', ring: true },
  dragon: { act: 'roar', glyph: 'flame', flow: 'breath', sound: 'comet', trail: 'flame' },
  samurai: { act: 'dash', glyph: 'petal', flow: 'rain', sound: 'whoosh', trail: 'petal', slash: true },
  diver: { act: 'swim', glyph: 'bubble', flow: 'rise', sound: 'think', trail: 'bubble' },
  knight: { act: 'guard', glyph: 'spark', flow: 'burst', sound: 'shield', trail: 'spark', ring: true },
  ghost: { act: 'phase', glyph: 'smoke', flow: 'rise', sound: 'think', trail: 'smoke' },
  mecha: { act: 'boost', glyph: 'flame', flow: 'burst', sound: 'land', trail: 'bolt', ring: true },
  rainbow: { act: '', glyph: 'confetti', flow: 'burst', sound: 'select', trail: 'confetti' },
}
const PLAIN: SkinMove = { act: '', glyph: 'spark', flow: 'burst', sound: 'select', trail: 'spark' }

export const moveOf = (skin: string) => MOVES[skin] ?? PLAIN

/** Dessins des particules, centrés sur 0,0 et larges d'environ 10. */
export const GLYPHS: Record<Glyph, string> = {
  spark: 'M0-6Q1-1 6 0Q1 1 0 6Q-1 1-6 0Q-1-1 0-6z',
  star: 'M0-5.5L1.6-1.8 5.4-1.6 2.4.8 3.4 4.6 0 2.5-3.4 4.6-2.4.8-5.4-1.6-1.6-1.8z',
  note: 'M-1-5.5L4.5-7V1.6a2.3 1.9 0 1 1-1.5-1.8V-4L.5-3.3V3.6a2.3 1.9 0 1 1-1.5-1.8z',
  smoke: 'M-6 1a3.5 3.5 0 0 1 3-4 4 4 0 0 1 7 1 3 3 0 0 1 0 6h-7a3 3 0 0 1-3-3z',
  bubble: 'M-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0zM-3.2 0a3.2 3.2 0 0 1 3.2-3.2v1.2a2 2 0 0 0-2 2z',
  petal: 'M0-5C4-3 4 2 0 5-4 2-4-3 0-5z',
  heart: 'M0 5.5C-7 1-6-5-2.8-5-1.2-5 0-3.5 0-2.5 0-3.5 1.2-5 2.8-5 6-5 7 1 0 5.5z',
  confetti: 'M-2-3.5h4v7h-4z',
  flame: 'M0-7C1-3 5-2 4.5 2A4.5 4.5 0 0 1-4.5 2C-4.5-.5-2-1.5-2-4-1-3.5-.3-2.5 0-1.5.8-3 .8-5 0-7z',
  coin: 'M-4 0a4 4.5 0 1 0 8 0a4 4.5 0 1 0-8 0zM-1-2.5h2v5h-2z',
  bolt: 'M1.5-7L-4 1h3.5L-1.5 7 4-1.5H.5z',
  paw: 'M-3 2.5C-3 .5-1.5-.5 0-.5s3 1 3 3-1.5 2-3 2-3 0-3-2zM-5.2-1a1.3 1.7 0 1 0 2.6 0a1.3 1.7 0 1 0-2.6 0zM-2.6-3.5a1.2 1.7 0 1 0 2.4 0a1.2 1.7 0 1 0-2.4 0zM.2-3.5a1.2 1.7 0 1 0 2.4 0a1.2 1.7 0 1 0-2.4 0zM2.6-1a1.3 1.7 0 1 0 2.6 0a1.3 1.7 0 1 0-2.6 0z',
}

/** Couleurs propres à certaines particules ; les autres prennent celles du costume. */
export const GLYPH_COLORS: Partial<Record<Glyph, string[]>> = {
  flame: ['#FFD25E', '#FF9142', '#FF5D73'],
  coin: ['#FFD25E', '#FFE9A3', '#F2B92C'],
  petal: ['#FFC2E4', '#FF8FD0', '#FFE3F1'],
  bubble: ['#9BE7FF', '#CFF4FF'],
  confetti: ['#FF8FD0', '#FFD25E', '#5FD3FF', '#B6F36B'],
}
