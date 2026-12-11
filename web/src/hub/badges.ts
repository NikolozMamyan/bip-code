/** Apparence des badges (le catalogue et les règles sont côté API, dans BadgeService). */
export const BADGE_LOOK: Record<string, { glyph: string; color: string }> = {
  first_win: { glyph: '★', color: '#FFD25E' },
  sequence: { glyph: '1·2·3', color: '#5FD3FF' },
  variables: { glyph: 'x=', color: '#FFD25E' },
  conditions: { glyph: 'if', color: '#57E389' },
  loops: { glyph: '↻', color: '#B9A6FF' },
  algorithms: { glyph: '</>', color: '#FF7E67' },
  tutorial: { glyph: '✓', color: '#B6F36B' },
  input: { glyph: '>_', color: '#5FD3FF' },
  nested_loops: { glyph: '↻↻', color: '#B9A6FF' },
  mazes: { glyph: '◆', color: '#57E389' },
  nested_conditions: { glyph: 'if²', color: '#57E389' },
  station: { glyph: '♛', color: '#FFD25E' },
  sensors: { glyph: '◉', color: '#5FD3FF' },
  timing: { glyph: '⏱', color: '#FF7E67' },
  foundry: { glyph: '⚙', color: '#FFB547' },
  perfect_tutorial: { glyph: '✦', color: '#FFD25E' },
  perfect_station: { glyph: '✦✦', color: '#FF8FD0' },
  stars_15: { glyph: '15', color: '#FFD25E' },
  stars_30: { glyph: '30', color: '#FFD25E' },
  stars_all: { glyph: 'MAX', color: '#FF8FD0' },
  saved: { glyph: '♥', color: '#FF8FD0' },
  ambassador: { glyph: '+1', color: '#FF8FD0' },
  recruiter: { glyph: '+3', color: '#B9A6FF' },
}

export const badgeLook = (id: string) => BADGE_LOOK[id] ?? { glyph: '?', color: '#B9A6FF' }
