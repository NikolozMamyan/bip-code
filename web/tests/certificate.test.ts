import assert from 'node:assert/strict'
import { test } from 'node:test'
import { qrCode } from '../src/components/qr'
import type { Badge } from '../src/api/types'
import { certificateCode } from '../src/hub/certificate'

const t = (key: string) => key.split('.').at(-1)!

test('QR code : taille selon la longueur, repères en place, lien trop long refusé', () => {
  const grid = qrCode('https://playbipcode.com/#certificate/ABCDEFGHJKLM')
  assert.equal(grid.length, 33, 'version 4')
  assert.ok(grid.every((row) => row.length === 33))
  // Les trois grands carrés : bord noir, anneau blanc, centre noir
  for (const [x, y] of [[0, 0], [26, 0], [0, 26]]) {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => grid[y + 3][x + i]), [true, false, true, true, true, false, true])
  }
  assert.equal(grid[25][8], true, 'case toujours noire')
  assert.equal(qrCode('a').length, 21)
  assert.equal(qrCode('a'.repeat(213)).length, 57)
  assert.throws(() => qrCode('a'.repeat(214)))
})

test('QR code : même lien, même grille (celle relue par un lecteur indépendant le 2026-12-17)', () => {
  const bits = qrCode('https://playbipcode.com/#portfolio/ABCDEFGHJKLM').flat().map(Number).join('')
  let h = 2166136261
  for (const c of bits) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  assert.equal((h >>> 0).toString(16), '8fa9967a')
})

test('certificat final : une ligne par monde', () => {
  const badge: Badge = {
    id: 'graduate', kind: 'final', earned: true, earnedAt: null, progress: { current: 2, target: 2 },
    certificate: { levels: [], worlds: [{ id: 'a', stars: 5, maxStars: 6 }, { id: 'b', stars: 3, maxStars: 3 }], stars: 8, maxStars: 9 },
  }
  const code = certificateCode(t, { badge, userId: 'u', player: 'Léa', date: '2026-12-17', names: { a: 'Tutoriel' } })
  assert.match(code, /finalTitle/)
  assert.match(code, /\("Tutoriel", 5\), {2}# 5\/6/)
  assert.match(code, /\("b", +3\), {2}# 3\/3/)
  assert.match(code, /"★ {2}8\/9"/)
})
