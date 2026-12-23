/** Teinte d'un costume : couleurs du robot (eye, head, face, body, feet) et de ses accessoires (a, b, c). */
export type Tint = { eye: string; head: string; face: string; body: string; feet: string; a: string; b: string; c: string }

const WHITE = { head: '#F3F1FF', face: '#17143A', body: '#C9C3FF', feet: '#4A3FB0' }
const plain = (eye: string): Tint => ({ ...WHITE, eye, a: eye, b: eye, c: eye })

export const COLORS: Record<string, Tint> = {
  lime: { ...plain('#B6F36B'), a: '#FF7E67' },
  sky: plain('#5FD3FF'),
  coral: plain('#FF7E67'),
  violet: plain('#B9A6FF'),
  gold: plain('#FFD25E'),
  mint: plain('#57E389'),
  pink: plain('#FF8FD0'),
  silver: plain('#DCE1EE'),
  rainbow: { ...plain('#B6F36B'), a: '#FF7E67' },
}

/** Costumes et teintes (mêmes identifiants que BadgeService::AVATARS et TINTS) : la première teinte est celle d'origine (identifiant sans suffixe), les autres s'écrivent « ninja-blue ». */
export const COSTUMES: Record<string, Record<string, Tint>> = {
  cat: {
    '': { eye: '#FF8FD0', head: '#FFF6EC', face: '#2A1B3D', body: '#F4DFD0', feet: '#E9BFA6', a: '#FF8FD0', b: '#F0C9AE', c: '#FFD25E' },
    tabby: { eye: '#B6F36B', head: '#FFB45E', face: '#33190F', body: '#F59A3C', feet: '#FFF1DC', a: '#FFD9C2', b: '#D9701E', c: '#5FD3FF' },
    night: { eye: '#FFD25E', head: '#403A66', face: '#0C0A20', body: '#332E57', feet: '#F3F1FF', a: '#B9A6FF', b: '#2A2549', c: '#FF5D73' },
  },
  astro: {
    '': { eye: '#5FD3FF', head: '#F3F1FF', face: '#12183F', body: '#E9EDFA', feet: '#7F8BB5', a: '#3F8CFF', b: '#C3CCE6', c: '#FF7E67' },
    orange: { eye: '#FFD25E', head: '#FFF4E6', face: '#33190F', body: '#FF9142', feet: '#A84B12', a: '#FFFFFF', b: '#E0701F', c: '#5FD3FF' },
    comet: { eye: '#FF8FD0', head: '#F6EEFF', face: '#1E1140', body: '#6B4FD8', feet: '#38248A', a: '#FF8FD0', b: '#4A35B8', c: '#B6F36B' },
  },
  dj: {
    '': { eye: '#FF5D73', head: '#F3F1FF', face: '#1E0F2B', body: '#2E2857', feet: '#FF5D73', a: '#FF5D73', b: '#A82740', c: '#FFD25E' },
    laser: { eye: '#5FD3FF', head: '#E8F8FF', face: '#081B33', body: '#1C3157', feet: '#2BB3E6', a: '#2BB3E6', b: '#0F6A94', c: '#FF8FD0' },
    acid: { eye: '#B6F36B', head: '#F4FFE6', face: '#13230F', body: '#26381E', feet: '#8FD63C', a: '#8FD63C', b: '#4C8018', c: '#B9A6FF' },
  },
  ninja: {
    '': { eye: '#FFFFFF', head: '#3A3380', face: '#0B0924', body: '#2D2768', feet: '#1B1748', a: '#E8483E', b: '#A32722', c: '#D5DAEA' },
    blue: { eye: '#9BE7FF', head: '#1F4E8C', face: '#06152B', body: '#183E72', feet: '#0E2748', a: '#F3F1FF', b: '#A9B8D6', c: '#FFD25E' },
    shadow: { eye: '#FF5D73', head: '#34343F', face: '#08080D', body: '#282831', feet: '#16161C', a: '#8B5CF6', b: '#5730B0', c: '#A7A9B8' },
  },
  wizard: {
    '': { eye: '#FFD25E', head: '#F3F1FF', face: '#1B1445', body: '#6B4FD8', feet: '#3A2796', a: '#6B4FD8', b: '#432FA8', c: '#FFD25E' },
    forest: { eye: '#B6F36B', head: '#F5FFF0', face: '#0F2A1C', body: '#2E9E63', feet: '#6B4424', a: '#2E9E63', b: '#1B6B41', c: '#FFE08A' },
    ember: { eye: '#FFB547', head: '#FFF3EA', face: '#33110F', body: '#D9423A', feet: '#7A1B1F', a: '#D9423A', b: '#96242A', c: '#FFB547' },
  },
  pirate: {
    '': { eye: '#FFD25E', head: '#F3F1FF', face: '#1D1535', body: '#E8483E', feet: '#4A2C1A', a: '#33244A', b: '#FFD25E', c: '#E8483E' },
    navy: { eye: '#5FD3FF', head: '#EAF6FF', face: '#0B1C38', body: '#2F6FC4', feet: '#23324F', a: '#1D3F7A', b: '#E3E8F5', c: '#2F6FC4' },
    ghostship: { eye: '#57E389', head: '#D8F5E6', face: '#07231B', body: '#2C8A6C', feet: '#1B3B35', a: '#1C5548', b: '#9CF2C4', c: '#2C8A6C' },
  },
  king: {
    '': { eye: '#FFD25E', head: '#FFF9EC', face: '#2B1540', body: '#8E5BE0', feet: '#D9A52B', a: '#FFD25E', b: '#C8323F', c: '#5FD3FF' },
    ice: { eye: '#5FD3FF', head: '#EFFAFF', face: '#0C2145', body: '#5AA6E8', feet: '#A9BDD8', a: '#DCEBFA', b: '#2D62C4', c: '#FF8FD0' },
    rose: { eye: '#FF8FD0', head: '#FFF1F8', face: '#36123A', body: '#F48BC2', feet: '#C98563', a: '#FFC2A3', b: '#A83A8E', c: '#B6F36B' },
  },
  golden: {
    '': { eye: '#FFF6C9', head: '#FFD25E', face: '#4A2D05', body: '#F2B92C', feet: '#B57C12', a: '#FFE9A3', b: '#C48A17', c: '#FFFFFF' },
    rosegold: { eye: '#FFE3DA', head: '#F7B5A0', face: '#48201C', body: '#E8957F', feet: '#A85A4A', a: '#FFDCD0', b: '#BE6D5B', c: '#FFFFFF' },
    platinum: { eye: '#E6FBFF', head: '#D3DCEB', face: '#1A2740', body: '#AEBBD2', feet: '#6E7C99', a: '#F4F8FF', b: '#8391AE', c: '#FFFFFF' },
  },
  party: {
    '': { eye: '#FF8FD0', head: '#FFF3FA', face: '#2B1540', body: '#FFB8E0', feet: '#8A5BE0', a: '#FF6FC0', b: '#FFD25E', c: '#5FD3FF' },
    ocean: { eye: '#5FD3FF', head: '#EFFAFF', face: '#0C2145', body: '#9FDFFF', feet: '#2F6FC4', a: '#2F9FE8', b: '#FFFFFF', c: '#FF8FD0' },
    fiesta: { eye: '#B6F36B', head: '#FBFFEF', face: '#1F2A12', body: '#D6F59E', feet: '#FF7E67', a: '#7CCB3A', b: '#FF7E67', c: '#FFD25E' },
  },
  neon: {
    '': { eye: '#5FD3FF', head: '#1D1945', face: '#04031A', body: '#1A1640', feet: '#0E0B2B', a: '#5FD3FF', b: '#FF5DC8', c: '#5FD3FF' },
    magenta: { eye: '#FF7BE0', head: '#2E1040', face: '#12031A', body: '#270D38', feet: '#17061F', a: '#FF5DDA', b: '#FFD25E', c: '#FF5DDA' },
    matrix: { eye: '#7CFF9B', head: '#0C2A1C', face: '#010F08', body: '#0A2417', feet: '#04140C', a: '#4CFF83', b: '#C9FF5E', c: '#4CFF83' },
  },
  hero: {
    '': { eye: '#FFFFFF', head: '#F6F5FF', face: '#1B1840', body: '#3F6BE8', feet: '#D93A4F', a: '#E8384F', b: '#A81F38', c: '#FFD25E' },
    jade: { eye: '#FFFFFF', head: '#F2FFF7', face: '#102B24', body: '#7A4BD6', feet: '#1F9E68', a: '#23B878', b: '#127A4C', c: '#FFD25E' },
    midnight: { eye: '#FFE08A', head: '#4A4A5C', face: '#0A0A12', body: '#33333F', feet: '#1A1A22', a: '#23232D', b: '#101016', c: '#FFC93C' },
  },
  comet: {
    '': { eye: '#FFE08A', head: '#F6EEFF', face: '#1E1140', body: '#7A4BD6', feet: '#4A2A96', a: '#FF7BD0', b: '#8B5CF6', c: '#FFD25E' },
    ice: { eye: '#9BE7FF', head: '#EFFAFF', face: '#0B2242', body: '#3F8CFF', feet: '#1D4FA8', a: '#5FD3FF', b: '#2F6FC4', c: '#FFFFFF' },
    solar: { eye: '#FFD25E', head: '#FFF4E6', face: '#33110F', body: '#F0702E', feet: '#9C3412', a: '#FFB547', b: '#E8483E', c: '#FFE9A3' },
  },
  dragon: {
    '': { eye: '#FFD25E', head: '#5CC96B', face: '#0E2A1B', body: '#46B058', feet: '#2B7F42', a: '#FFE3A3', b: '#2F8F49', c: '#FF9142' },
    lava: { eye: '#FFE08A', head: '#E8503E', face: '#2E0B10', body: '#CF3B31', feet: '#8A1F22', a: '#FFCB7A', b: '#9C2326', c: '#FFB547' },
    frost: { eye: '#FFFFFF', head: '#7CC8F5', face: '#0B2242', body: '#5FAFE6', feet: '#2F72B8', a: '#F3FBFF', b: '#3E86CC', c: '#CFF4FF' },
  },
  samurai: {
    '': { eye: '#FFD25E', head: '#F3F1FF', face: '#24101A', body: '#C7343C', feet: '#5A1820', a: '#C7343C', b: '#7D1C27', c: '#FFD25E' },
    indigo: { eye: '#9BE7FF', head: '#F0F6FF', face: '#0D1638', body: '#3B4FB8', feet: '#1E2866', a: '#3B4FB8', b: '#232F7A', c: '#E3E8F5' },
    jade: { eye: '#B6F36B', head: '#F3FFF6', face: '#0B261F', body: '#1F8A70', feet: '#0F4A3D', a: '#1F8A70', b: '#125443', c: '#FFC98A' },
  },
  diver: {
    '': { eye: '#9BE7FF', head: '#F3F1FF', face: '#0A2A4A', body: '#23395E', feet: '#FFC93C', a: '#FFC93C', b: '#D99A12', c: '#FF7E67' },
    coral: { eye: '#FFE08A', head: '#FFF3EE', face: '#123048', body: '#2B4A66', feet: '#FF7E67', a: '#FF7E67', b: '#CC4F3B', c: '#5FD3FF' },
    lagoon: { eye: '#B6F36B', head: '#EFFFFB', face: '#063238', body: '#17555E', feet: '#3FD9C0', a: '#3FD9C0', b: '#1C9E8B', c: '#FF8FD0' },
  },
  knight: {
    '': { eye: '#5FD3FF', head: '#C5CEDF', face: '#10162E', body: '#A9B4CB', feet: '#77839E', a: '#E8384F', b: '#8794B0', c: '#FFD25E' },
    royal: { eye: '#FFE08A', head: '#F2C64E', face: '#2E1D07', body: '#DDAA2F', feet: '#A67816', a: '#3F6BE8', b: '#B98718', c: '#F3F1FF' },
    dark: { eye: '#FF5D73', head: '#4A4766', face: '#0A0814', body: '#3A3754', feet: '#26243A', a: '#8B5CF6', b: '#2A2840', c: '#FF5D73' },
  },
  ghost: {
    '': { eye: '#B9E9FF', head: '#F7F8FF', face: '#23204D', body: '#F7F8FF', feet: '#D5D9F5', a: '#D5D9F5', b: '#B9BFE8', c: '#FFFFFF' },
    slime: { eye: '#E6FFB8', head: '#A6F0C0', face: '#0D3325', body: '#A6F0C0', feet: '#74D69A', a: '#74D69A', b: '#4DB87A', c: '#E9FFF2' },
    dusk: { eye: '#FFC2EA', head: '#C3AEFF', face: '#24123F', body: '#C3AEFF', feet: '#9C82EB', a: '#9C82EB', b: '#7A5FD0', c: '#F1EAFF' },
  },
  mecha: {
    '': { eye: '#7CFFC4', head: '#F3F5FF', face: '#0D1433', body: '#3F6BE8', feet: '#D93A4F', a: '#D93A4F', b: '#2A48A8', c: '#FFD25E' },
    crimson: { eye: '#FFD25E', head: '#D93A4F', face: '#22070F', body: '#A82740', feet: '#3A3A4A', a: '#3A3A4A', b: '#6E1528', c: '#FFD25E' },
    stealth: { eye: '#FF7E67', head: '#4C5670', face: '#080B16', body: '#39425A', feet: '#222838', a: '#FF7E67', b: '#262D40', c: '#5FD3FF' },
  },
}

export function lookOf(id = 'lime'): { skin: string; tint: Tint } {
  const [skin, t = ''] = id.split('-')
  const c = COSTUMES[skin]
  return c ? { skin, tint: c[t] ?? c[''] } : { skin, tint: COLORS[skin] ?? COLORS.lime }
}

/** Identifiant d'une teinte : « ninja » pour celle d'origine, « ninja-blue » pour les autres. */
export const lookId = (skin: string, tint: string) => (tint ? `${skin}-${tint}` : skin)
export const avatarColor = (id: string | undefined) => lookOf(id).tint.eye
