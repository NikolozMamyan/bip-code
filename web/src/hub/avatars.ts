/** Couleurs de Bip (yeux, antenne, socle). Les identifiants viennent de l'API (BadgeService::AVATARS). */
export const AVATAR_COLORS: Record<string, string> = {
  lime: '#B6F36B',
  sky: '#5FD3FF',
  coral: '#FF7E67',
  violet: '#B9A6FF',
  gold: '#FFD25E',
  mint: '#57E389',
  pink: '#FF8FD0',
  silver: '#DCE1EE',
  rainbow: '#B6F36B',
  cat: '#FF8FD0',
  astro: '#5FD3FF',
  dj: '#FF5D73',
  ninja: '#F6F5FF',
  wizard: '#FFD25E',
  pirate: '#FFD25E',
  king: '#FFD25E',
  golden: '#FFF6C9',
  party: '#FF8FD0',
  neon: '#5FD3FF',
  hero: '#FFFFFF',
}

/** Costumes (accessoires dessinés sur Bip), par opposition aux simples couleurs. */
export const SKINS = ['cat', 'astro', 'dj', 'ninja', 'wizard', 'pirate', 'king', 'golden', 'party', 'neon', 'hero']

export const avatarColor = (id: string | undefined) => AVATAR_COLORS[id ?? 'lime'] ?? AVATAR_COLORS.lime
