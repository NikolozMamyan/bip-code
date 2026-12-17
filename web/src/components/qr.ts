/**
 * QR code d'un lien, sans dépendance : mode octet, correction M, versions 1 à 10 (213 octets au plus).
 * Retourne la grille (vrai = noir), sans la marge blanche de 4 cases que l'affichage doit ajouter.
 */

const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]

/** Multiplication dans le corps GF(2^8) du QR code. */
function mul(x: number, y: number) {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

/** Octets de correction de Reed-Solomon d'un bloc. */
function correction(data: number[], size: number) {
  const divisor = [...Array<number>(size - 1).fill(0), 1]
  let root = 1
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) divisor[j] = mul(divisor[j], root) ^ (divisor[j + 1] ?? 0)
    root = mul(root, 2)
  }
  const rest = Array<number>(size).fill(0)
  for (const b of data) {
    const factor = b ^ rest.shift()!
    rest.push(0)
    divisor.forEach((d, i) => { rest[i] ^= mul(d, factor) })
  }
  return rest
}

/** Nombre d'octets (données et correction) d'une version. */
function capacity(v: number) {
  let bits = (16 * v + 128) * v + 64
  if (v >= 2) {
    const n = Math.floor(v / 7) + 2
    bits -= (25 * n - 10) * n - 55
    if (v >= 7) bits -= 36
  }
  return bits >>> 3
}

function codewords(text: string): { version: number; bytes: number[] } {
  const raw = [...new TextEncoder().encode(text)]
  const head = (v: number) => (v < 10 ? 12 : 20)
  let v = 1
  while (v <= 10 && (capacity(v) - ECC[v - 1] * BLOCKS[v - 1]) * 8 < head(v) + raw.length * 8) v++
  if (v > 10) throw new Error('Lien trop long pour un QR code')

  const size = capacity(v) - ECC[v - 1] * BLOCKS[v - 1]
  const bits = `0100${raw.length.toString(2).padStart(head(v) - 4, '0')}${raw.map((b) => b.toString(2).padStart(8, '0')).join('')}0000`.slice(0, size * 8)
  const data = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0').match(/.{8}/g)!.map((b) => parseInt(b, 2))
  for (let pad = 0xec; data.length < size; pad ^= 0xec ^ 0x11) data.push(pad)

  // Blocs de tailles presque égales : les premiers ont un octet de moins. On les entrelace ensuite.
  const count = BLOCKS[v - 1]
  const short = Math.floor(size / count)
  const firstLong = count - (size % count)
  const blocks: number[][] = []
  for (let i = 0, at = 0; i < count; i++) {
    const n = short + (i >= firstLong ? 1 : 0)
    blocks.push(data.slice(at, at + n))
    at += n
  }
  const checks = blocks.map((b) => correction(b, ECC[v - 1]))
  const weave = (lists: number[][]) => Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => (i < l.length ? [l[i]] : []))).flat()
  return { version: v, bytes: [...weave(blocks), ...weave(checks)] }
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

export function qrCode(text: string): boolean[][] {
  const { version, bytes } = codewords(text)
  const n = version * 4 + 17
  const grid = Array.from({ length: n }, () => Array<boolean>(n).fill(false))
  const fixed = Array.from({ length: n }, () => Array<boolean>(n).fill(false))
  const set = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return
    grid[y][x] = on
    fixed[y][x] = true
  }

  // Repères : lignes pointillées, trois grands carrés, petits carrés d'alignement
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy))
      set(cx + dx, cy + dy, d !== 2 && d !== 4)
    }
  }
  const marks: number[] = []
  if (version > 1) {
    const count = Math.floor(version / 7) + 2
    const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2
    for (let i = 0; i < count - 1; i++) marks.unshift(n - 7 - i * step)
    marks.unshift(6)
  }
  const last = marks.length - 1
  marks.forEach((cx, i) => marks.forEach((cy, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }))

  const format = (mask: number) => {
    let rem = mask // correction M : bits 00
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((mask << 10) | rem) ^ 0x5412
    const bit = (i: number) => ((bits >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6))
    set(8, 8, bit(7))
    set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i))
    set(8, n - 8, true)
  }
  format(0)
  if (version >= 7) {
    let rem = version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1
      const a = n - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, on)
      set(b, a, on)
    }
  }

  // Données en zigzag, deux colonnes à la fois, en remontant puis en descendant
  let k = 0
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const x = right - j
      const y = ((right + 1) & 2) === 0 ? n - 1 - i : i
      if (!fixed[y][x] && k < bytes.length * 8) {
        grid[y][x] = ((bytes[k >>> 3] >>> (7 - (k & 7))) & 1) === 1
        k++
      }
    }
  }

  // Le masque qui évite le mieux les grandes zones unies et les faux repères
  const flip = (mask: number) => grid.forEach((row, y) => row.forEach((v, x) => { if (!fixed[y][x] && MASKS[mask](x, y)) row[x] = !v }))
  let best = 0
  let low = Infinity
  for (let mask = 0; mask < 8; mask++) {
    flip(mask)
    format(mask)
    const p = penalty(grid)
    if (p < low) [best, low] = [mask, p]
    flip(mask)
  }
  flip(best)
  format(best)
  return grid
}

function penalty(grid: boolean[][]) {
  const n = grid.length
  let score = 0
  let dark = 0
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))].map((l) => l.map((v) => (v ? '1' : '0')).join(''))
  for (const line of lines) {
    for (const run of line.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2
    for (const p of ['10111010000', '00001011101']) for (let at = line.indexOf(p); at >= 0; at = line.indexOf(p, at + 1)) score += 40
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (grid[y][x]) dark++
    if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) score += 3
  }
  return score + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10
}
