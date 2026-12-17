import { qrCode } from '../components/qr'
import { badgeLook } from './badges'

export interface CertificateImage {
  badge: string
  kicker: string
  title: string
  player: string
  /** date et étoiles */
  facts: string
  note: string
  /** lien public : ajoute le QR code */
  url?: string
}

const W = 1200
const H = 630

/** Image du certificat (1200 × 630, format des aperçus de réseaux sociaux), dessinée sur l'appareil du joueur. */
export async function certificatePng(o: CertificateImage): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  const family = getComputedStyle(document.body).fontFamily
  const { glyph, color } = badgeLook(o.badge)
  await Promise.all([600, 700].map((w) => document.fonts.load(`${w} 40px ${family}`))).catch(() => {})

  const bg = c.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#2B2374')
  bg.addColorStop(1, '#0D0B24')
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)
  c.strokeStyle = color
  c.lineWidth = 10
  c.beginPath()
  c.roundRect(25, 25, W - 50, H - 50, 44)
  c.stroke()

  // Médaille hexagonale
  const hex = (r: number) => {
    c.beginPath()
    for (let i = 0; i < 6; i++) c.lineTo(215 + r * Math.sin((i * Math.PI) / 3), 250 - r * Math.cos((i * Math.PI) / 3))
    c.closePath()
  }
  hex(118)
  c.fillStyle = color
  c.fill()
  hex(98)
  c.fillStyle = '#15123C'
  c.fill()

  /** Texte réduit jusqu'à tenir dans la largeur : un long nom n'est jamais coupé. */
  const write = (text: string, x: number, y: number, size: number, fill: string, { weight = 700, max = 740, align = 'left' as CanvasTextAlign } = {}) => {
    c.fillStyle = fill
    c.textAlign = align
    c.textBaseline = 'middle'
    for (let s = size; s >= 14; s -= 2) {
      c.font = `${weight} ${s}px ${family}`
      if (c.measureText(text).width <= max) break
    }
    c.fillText(text, x, y)
  }
  write(glyph, 215, 254, 84, color, { max: 140, align: 'center' })
  write('Bip·Code', 215, 420, 44, '#B6F36B', { max: 280, align: 'center' })
  write(window.location.host, 215, 468, 24, '#C9C4EE', { weight: 600, max: 280, align: 'center' })

  write(o.kicker, 385, 130, 30, '#C9C4EE', { weight: 600 })
  write(o.title, 385, 205, 66, '#F3F1FF')
  write(o.player, 385, 300, 56, '#FFD25E')
  write(o.facts, 385, 380, 32, '#F3F1FF', { weight: 600 })
  write(o.note, 385, 545, 22, '#A9A3D9', { weight: 600, max: o.url ? 540 : 740 })

  if (o.url) {
    const grid = qrCode(o.url)
    const cell = Math.floor(184 / (grid.length + 8))
    const size = cell * (grid.length + 8)
    const [x0, y0] = [W - 60 - size, H - 60 - size]
    c.fillStyle = '#fff'
    c.fillRect(x0, y0, size, size)
    c.fillStyle = '#000'
    grid.forEach((row, y) => row.forEach((on, x) => { if (on) c.fillRect(x0 + (x + 4) * cell, y0 + (y + 4) * cell, cell, cell) }))
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image impossible'))), 'image/png'))
}
