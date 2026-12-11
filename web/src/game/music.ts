/**
 * Musique de fond « chiptune » générée en direct avec Web Audio (aucun fichier) :
 * basse triangle, arpèges carrés, mélodie, batterie 8 bits et petits bips de robot.
 * Elle démarre au premier geste du joueur (règle des navigateurs) si elle est activée.
 */
import { audioContext } from './sfx'

const KEY = 'bipcode.music'
/** Deux ambiances : « menu » (chiptune entraînant) et « game » (calme et logique, pour réfléchir). */
export type MusicTrack = 'menu' | 'game'
const TRACKS: Record<MusicTrack, { bpm: number; volume: number }> = {
  menu: { bpm: 112, volume: 0.1 },
  game: { bpm: 92, volume: 0.085 },
}
let track: MusicTrack = 'menu'
const stepLen = () => 60 / TRACKS[track].bpm / 4 // une double croche

let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
})()
const listeners = new Set<() => void>()
let master: GainNode | null = null
let timer: ReturnType<typeof setInterval> | undefined
let nextTime = 0
let step = 0
let noiseBuf: AudioBuffer | null = null
let echo: DelayNode | null = null

export const musicOn = () => enabled
export function subscribeMusic(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export function setMusicOn(on: boolean) {
  enabled = on
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // ignoré
  }
  if (on) start()
  else stop()
  listeners.forEach((l) => l())
}

const midi = (m: number) => 440 * 2 ** ((m - 69) / 12)

// Grille : la mineur – fa – do – sol (4 mesures de 16 pas)
const ROOTS = [45, 41, 48, 43]
const CHORDS = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]]
const BASS = [0, null, null, 0, null, null, 12, null, 0, null, 12, null, 0, null, 7, null]
// Mélodie (null = silence), 64 pas
const LEAD = [
  76, null, null, 72, null, 74, null, 76, null, null, 79, null, 76, null, 74, null,
  72, null, null, 69, null, 72, null, 74, null, null, 72, null, 69, null, null, null,
  67, null, null, 72, null, 76, null, 79, null, null, 76, null, 79, null, 81, null,
  79, null, null, 76, null, 74, null, 71, null, null, 74, null, 76, null, null, null,
]

function note(a: AudioContext, freq: number, t: number, dur: number, type: OscillatorType, vol: number, slide?: number, wet = false) {
  if (!master) return
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  if (wet && echo) g.connect(echo)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function hit(a: AudioContext, t: number, dur: number, freq: number, type: BiquadFilterType, vol: number) {
  if (!master) return
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 0.3, a.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = a.createBufferSource()
  src.buffer = noiseBuf
  const f = a.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  const g = a.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(master)
  src.start(t)
  src.stop(t + dur + 0.02)
}

/** Menu : joue le pas `s` (sur un cycle de 128 : partie A avec mélodie, partie B arpèges + bips). */
function menuStep(a: AudioContext, s: number, t: number) {
  const STEP = stepLen()
  const pos = s % 64
  const bar = Math.floor(pos / 16)
  const i = pos % 16
  const partB = s % 128 >= 64
  const root = ROOTS[bar]
  const chord = CHORDS[bar]

  const b = BASS[i]
  if (b !== null) note(a, midi(root + b), t, STEP * 1.6, 'triangle', 0.5)
  note(a, midi(root + 24 + chord[i % 3] + (i % 6 === 5 ? 12 : 0)), t, STEP * 0.8, 'square', partB ? 0.09 : 0.06)
  if (!partB) {
    const m = LEAD[pos]
    if (m !== null) note(a, midi(m), t, STEP * 1.8, 'square', 0.12)
  } else if (i === 6 || i === 13) {
    // bips de robot
    note(a, midi(root + 48 + chord[(i + bar) % 3]), t, STEP * 0.5, 'sine', 0.12, midi(root + 55))
  }
  if (i === 0 || i === 8 || (bar === 3 && i === 14)) note(a, 150, t, 0.12, 'sine', 0.9, 45)
  if (i === 4 || i === 12) hit(a, t, 0.12, 1800, 'bandpass', 0.5)
  if (i % 2 === 0) hit(a, t, 0.03, 7000, 'highpass', 0.12)
}

// Jeu : ré dorien, accords longs, arpège « algorithmique » qui se décale à chaque mesure
const G_ROOTS = [50, 46, 53, 48] // ré, si bémol, fa, do
const G_TONES = [[0, 3, 7, 10, 14], [0, 4, 7, 11, 14], [0, 4, 7, 11, 14], [0, 4, 7, 9, 14]]

function gameStep(a: AudioContext, s: number, t: number) {
  const STEP = stepLen()
  const pos = s % 128
  const bar = Math.floor(pos / 16) % 4
  const i = pos % 16
  const second = pos >= 64
  const root = G_ROOTS[bar]
  const tones = G_TONES[bar]

  // nappe : l'accord tenu toute la mesure
  if (i === 0) tones.slice(0, 4).forEach((n) => note(a, midi(root + 12 + n), t, STEP * 15, 'triangle', 0.07))
  // basse douce
  if (i === 0 || i === 10) note(a, midi(root - 12), t, STEP * 5, 'sine', 0.45)
  // arpège : le motif avance de 3 notes à chaque pas et de 1 à chaque mesure (comme une boucle qui compte)
  if (i % 2 === 0 || second) {
    const k = (i * 3 + Math.floor(s / 16)) % tones.length
    note(a, midi(root + 24 + tones[k]), t, STEP * 1.4, 'sine', second && i % 2 ? 0.05 : 0.1, undefined, true)
  }
  // petit « tic » d'horloge et pulsation discrète
  if (i === 4 || i === 12) hit(a, t, 0.025, 6000, 'highpass', 0.05)
  if (i === 0 || i === 8) note(a, 110, t, 0.1, 'sine', 0.35, 50)
  // bip de calcul de temps en temps
  if (second && i === 14 && bar % 2 === 1) note(a, midi(root + 43), t, STEP * 0.6, 'square', 0.025, undefined, true)
}

function playStep(a: AudioContext, s: number, t: number) {
  if (track === 'game') gameStep(a, s, t)
  else menuStep(a, s, t)
}

function schedule() {
  const a = audioContext()
  if (!a) return
  while (nextTime < a.currentTime + 0.15) {
    playStep(a, step, nextTime)
    nextTime += stepLen()
    step++
  }
}

function start() {
  if (timer || !enabled || document.hidden) return
  const a = audioContext()
  if (!a) return
  master = a.createGain()
  master.gain.setValueAtTime(0.0001, a.currentTime)
  master.gain.exponentialRampToValueAtTime(TRACKS[track].volume, a.currentTime + 1.5)
  master.connect(a.destination)
  // écho léger (utilisé par l'arpège du jeu)
  echo = a.createDelay(1)
  echo.delayTime.value = stepLen() * 3
  const feedback = a.createGain()
  feedback.gain.value = 0.35
  const wet = a.createGain()
  wet.gain.value = 0.5
  echo.connect(feedback).connect(echo)
  echo.connect(wet).connect(master)
  nextTime = a.currentTime + 0.1
  timer = setInterval(schedule, 30)
}

function stop() {
  clearInterval(timer)
  timer = undefined
  const a = audioContext()
  const m = master
  const e = echo
  master = null
  echo = null
  if (a && m) {
    m.gain.setTargetAtTime(0.0001, a.currentTime, 0.15)
    setTimeout(() => {
      m.disconnect()
      e?.disconnect()
    }, 800)
  }
}

/** Change d'ambiance (fondu de la musique en cours, puis reprise au début du nouveau morceau). */
export function setMusicTrack(next: MusicTrack) {
  if (next === track) return
  const playing = !!timer
  if (playing) stop()
  track = next
  step = 0
  if (playing) setTimeout(start, 350)
}

/** À appeler une fois au démarrage : lance la musique au premier geste, la coupe quand l'onglet est caché. */
export function initMusic() {
  const first = () => {
    window.removeEventListener('pointerdown', first)
    window.removeEventListener('keydown', first)
    start()
  }
  window.addEventListener('pointerdown', first)
  window.addEventListener('keydown', first)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    else if (enabled && audioContext()?.state === 'running') start()
  })
}
