/**
 * Petits sons du jeu, synthétisés avec Web Audio (aucun fichier à charger).
 * Coupables par le joueur ; le choix est mémorisé sur l'appareil.
 */

export type Sfx =
  | 'step' | 'turn' | 'jump' | 'crystal' | 'door' | 'bump' | 'fall' | 'fail' | 'win' | 'star' | 'add' | 'read'
  | 'run' | 'tap' | 'whoosh' | 'badge' | 'stamp' | 'select' | 'locked' | 'blip' | 'think'
  | 'engine' | 'launch' | 'land' | 'zap' | 'laser' | 'caught' | 'shield' | 'comet'

const KEY = 'bipcode.sound'
let ctx: AudioContext | null = null
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
})()
const listeners = new Set<() => void>()

export const soundOn = () => enabled
export function setSoundOn(on: boolean) {
  enabled = on
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // ignoré
  }
  listeners.forEach((l) => l())
}
export function subscribeSound(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Contexte audio partagé (sons et musique), créé au premier besoin. */
export function audioContext(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function audio(): AudioContext | null {
  return enabled ? audioContext() : null
}

/** Une note : fréquence (Hz), départ (s), durée (s), forme, volume, glissando vers `to`. */
function tone(a: AudioContext, freq: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const t0 = a.currentTime + at
  const osc = a.createOscillator()
  const gain = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain).connect(a.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

/** Souffle filtré (porte qui glisse, fenêtre qui s'ouvre) : bruit blanc passé dans un filtre qui balaie de `f0` à `f1`. */
function noise(a: AudioContext, at: number, dur: number, f0: number, f1: number, vol = 0.12) {
  const t0 = a.currentTime + at
  const len = Math.ceil(a.sampleRate * dur)
  const buf = a.createBuffer(1, len, a.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const src = a.createBufferSource()
  src.buffer = buf
  const filter = a.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 1.2
  filter.frequency.setValueAtTime(f0, t0)
  filter.frequency.exponentialRampToValueAtTime(f1, t0 + dur)
  const gain = a.createGain()
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.25)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(filter).connect(gain).connect(a.destination)
  src.start(t0)
  src.stop(t0 + dur + 0.02)
}

/** n : rang de l'étoile (0, 1, 2) pour monter la note. */
export function play(name: Sfx, n = 0) {
  const a = audio()
  if (!a) return
  switch (name) {
    case 'step': tone(a, 220, 0, 0.06, 'triangle', 0.06); break
    case 'turn': tone(a, 330, 0, 0.07, 'triangle', 0.06, 390); break
    case 'add': tone(a, 660, 0, 0.05, 'square', 0.04); break
    case 'read':
      // Le terminal « tape » des données puis confirme
      ;[1568, 1175, 1760, 1319, 1976, 1480].forEach((f, i) => tone(a, f, i * 0.035, 0.03, 'square', 0.035))
      tone(a, 880, 0.24, 0.12, 'sine', 0.1)
      tone(a, 1318, 0.3, 0.16, 'sine', 0.1)
      break
    case 'jump': tone(a, 260, 0, 0.22, 'sine', 0.16, 720); break
    case 'crystal': [1046, 1318, 1568, 2093].forEach((f, i) => tone(a, f, i * 0.05, 0.18, 'sine', 0.12)); break
    case 'door':
      // Déclic du verrou, la porte glisse, petit carillon
      tone(a, 95, 0, 0.08, 'square', 0.12, 60)
      tone(a, 1900, 0.01, 0.03, 'square', 0.05)
      noise(a, 0.07, 0.45, 300, 2400, 0.14)
      ;[523, 659, 784].forEach((f, i) => tone(a, f, 0.32 + i * 0.06, 0.28, 'triangle', 0.1))
      break
    case 'run':
      tone(a, 180, 0, 0.28, 'sawtooth', 0.05, 520)
      tone(a, 360, 0.05, 0.25, 'sine', 0.08, 1040)
      break
    case 'blip': {
      // Syllabe de « blabla » robot : la hauteur dépend de la lettre (n), avec un léger glissando
      const f = 340 + (n % 9) * 38
      tone(a, f, 0, 0.045, 'square', 0.03, f * (n % 2 ? 1.12 : 0.9))
      break
    }
    case 'think': [988, 1319, 1175, 1568].forEach((f, i) => tone(a, f, i * 0.07, 0.04, 'square', 0.025)); break
    case 'engine':
      // Cliquetis de la roue dentée, puis le moteur qui monte en régime
      ;[0, 0.06, 0.12, 0.18, 0.24].forEach((at) => tone(a, 1400, at, 0.025, 'square', 0.04))
      tone(a, 55, 0.25, 0.9, 'sawtooth', 0.09, 110)
      tone(a, 82, 0.3, 0.85, 'square', 0.04, 165)
      noise(a, 0.3, 0.7, 200, 600, 0.06)
      break
    case 'launch':
      tone(a, 70, 0, 1, 'sawtooth', 0.1, 40)
      noise(a, 0, 1.1, 300, 4000, 0.16)
      tone(a, 300, 0.2, 0.8, 'sine', 0.08, 1400)
      break
    case 'land':
      noise(a, 0, 0.45, 3000, 300, 0.12)
      tone(a, 120, 0.35, 0.2, 'square', 0.1, 60)
      ;[784, 988].forEach((f, i) => tone(a, f, 0.5 + i * 0.08, 0.2, 'triangle', 0.08))
      break
    case 'zap':
      tone(a, 1800, 0, 0.18, 'sawtooth', 0.07, 300)
      noise(a, 0, 0.15, 5000, 2000, 0.08)
      // Le drone explose
      noise(a, 0.12, 0.5, 1200, 120, 0.2)
      tone(a, 160, 0.12, 0.35, 'square', 0.1, 45)
      break
    case 'laser': tone(a, 1200, 0, 0.35, 'sawtooth', 0.09, 180); tone(a, 90, 0.05, 0.3, 'square', 0.08, 50); break
    // Bouclier : un « ding » clair ; s'il arrête une comète, le choc s'ajoute
    case 'shield': [880, 1320].forEach((f, i) => tone(a, f, i * 0.05, 0.25, 'sine', 0.07)); break
    case 'comet': noise(a, 0, 0.6, 2500, 150, 0.2); tone(a, 140, 0.04, 0.4, 'square', 0.1, 40); break
    case 'caught': [520, 390, 260].forEach((f, i) => tone(a, f, i * 0.07, 0.12, 'square', 0.08)); noise(a, 0.05, 0.3, 800, 200, 0.1); break
    case 'tap': tone(a, 520, 0, 0.05, 'sine', 0.08, 680); break
    case 'select': [660, 990].forEach((f, i) => tone(a, f, i * 0.05, 0.1, 'triangle', 0.1)); break
    case 'locked': tone(a, 200, 0, 0.12, 'square', 0.06, 150); break
    case 'whoosh': noise(a, 0, 0.3, 500, 3000, 0.06); break
    case 'stamp':
      tone(a, 110, 0, 0.14, 'square', 0.12, 55)
      noise(a, 0, 0.12, 900, 300, 0.12)
      break
    case 'badge':
      ;[523, 659, 784, 1046, 1318].forEach((f, i) => tone(a, f, i * 0.07, 0.4, 'triangle', 0.11))
      ;[2093, 2637, 3136].forEach((f, i) => tone(a, f, 0.4 + i * 0.05, 0.25, 'sine', 0.05))
      break
    case 'bump': tone(a, 140, 0, 0.18, 'square', 0.12, 70); break
    case 'fall': tone(a, 600, 0, 0.6, 'sine', 0.14, 80); break
    case 'fail': [330, 247].forEach((f, i) => tone(a, f, i * 0.16, 0.22, 'triangle', 0.14)); break
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(a, f, i * 0.09, 0.32, 'triangle', 0.14)); break
    case 'star': {
      const base = [784, 988, 1318][n] ?? 1318
      tone(a, base, 0, 0.35, 'sine', 0.16)
      tone(a, base * 1.5, 0.05, 0.3, 'sine', 0.07)
      break
    }
  }
}
