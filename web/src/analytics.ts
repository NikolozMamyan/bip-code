import { api } from './api/client'
import { getLocale } from './i18n/i18n'

/**
 * Mesure d'audience maison : d'où vient le visiteur (lien ?utm_source=… ou site précédent),
 * puis rattachement à son compte dès qu'il joue. Aucune donnée personnelle, aucun service externe.
 */

const VISITOR_KEY = 'bipcode.visitor'
const SESSION_KEY = 'bipcode.visit'
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'ref', 'fbclid', 'gclid', 'ttclid']

/** Sites connus → nom de source lisible. */
const SITES: [RegExp, string][] = [
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)snapchat\.com$/, 'snapchat'],
  [/(^|\.)(discord\.com|discord\.gg)$/, 'discord'],
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
]

/** Liens partagés par les joueurs : #duel/CODE, #certificate/CODE… */
const SHARED = /^#(duel|puzzle|collection|certificate|portfolio)\/\w/

interface Attribution {
  source: string
  medium?: string
  campaign?: string
  referrer?: string
}

let attribution: Attribution = { source: 'direct' }
let newSession = false
let lastSent: string | null = null

const clip = (v: string | null, n: number) => (v ? v.trim().toLowerCase().slice(0, n) : undefined)

/**
 * À appeler au chargement, avant toute modification de l'adresse : lit la source puis nettoie l'URL.
 * @param page page de contenu d'arrivée, notée comme campagne si le lien n'en donne pas
 */
export function captureAttribution(page?: string) {
  const url = new URL(window.location.href)
  const p = url.searchParams
  let host = ''
  try {
    host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''
  } catch {
    host = ''
  }
  if (host === url.hostname.replace(/^www\./, '')) host = ''
  const site = SITES.find(([re]) => re.test(host))?.[1]
  const shared = SHARED.exec(url.hash)?.[1]
  const tagged = p.get('utm_source') ?? p.get('src') ?? p.get('ref')
  attribution = {
    source: clip(tagged, 40) ?? (p.has('invite') ? 'invitation' : site ?? (host ? host.slice(0, 40) : p.has('fbclid') ? 'facebook' : p.has('ttclid') ? 'tiktok' : shared ? `lien-${shared}` : 'direct')),
    medium: clip(p.get('utm_medium'), 40),
    campaign: clip(p.get('utm_campaign'), 80) ?? page,
    referrer: host ? host.slice(0, 120) : undefined,
  }
  try {
    newSession = !sessionStorage.getItem(SESSION_KEY)
    // Source gardée pour la session : un rechargement (adresse déjà nettoyée) ne la perd pas
    const saved = sessionStorage.getItem(SESSION_KEY)
    if (attribution.source === 'direct' && saved && saved !== '1') attribution = JSON.parse(saved) as Attribution
    sessionStorage.setItem(SESSION_KEY, attribution.source === 'direct' ? (saved ?? '1') : JSON.stringify(attribution))
  } catch {
    newSession = true
  }
  if (UTM.some((k) => p.has(k))) {
    UTM.forEach((k) => p.delete(k))
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }
}

function visitorId(): string | null {
  try {
    let id = localStorage.getItem(VISITOR_KEY)
    if (!id) {
      id = crypto.randomUUID()
      localStorage.setItem(VISITOR_KEY, id)
    }
    return id
  } catch {
    return null
  }
}

/** Refus de la mesure d'audience (page Confidentialité), gardé dans ce navigateur. */
const OFF_KEY = 'bipcode.nomeasure'

export function isMeasured(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === null
  } catch {
    return false
  }
}

/** @return false si le navigateur refuse d'enregistrer le choix */
export function setMeasured(on: boolean): boolean {
  try {
    if (on) {
      localStorage.removeItem(OFF_KEY)
    } else {
      localStorage.setItem(OFF_KEY, '1')
      localStorage.removeItem(VISITOR_KEY)
    }
    return true
  } catch {
    return false
  }
}

const GESTURES = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'] as const
const PING_MS = 60_000
let human = false
let watching = false
let tracked: Promise<unknown> = Promise.resolve()

/** Signal de présence, sans jeton : il ne doit jamais renouveler ni fermer la session du joueur. */
function ping(id: string) {
  if (document.visibilityState !== 'visible' || !isMeasured()) return
  tracked.then(() => fetch('/api/track/ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitorId: id, human }) })).catch(() => {})
}

/** « En ligne » tant que la page est visible ; le premier geste distingue une personne d'un robot. */
function watchPresence(id: string) {
  if (watching) return
  watching = true
  const onGesture = (e: Event) => {
    if (!e.isTrusted) return
    GESTURES.forEach((g) => window.removeEventListener(g, onGesture, true))
    human = true
    ping(id)
  }
  GESTURES.forEach((g) => window.addEventListener(g, onGesture, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', () => ping(id))
  setInterval(() => ping(id), PING_MS)
}

/** Envoie la visite (une fois par compte connu) ; le serveur rattache le compte courant au visiteur. */
export function trackVisit(userId: string | null) {
  if (navigator.webdriver || !isMeasured()) return
  const key = userId ?? '-'
  const id = visitorId()
  if (!id || key === lastSent) return
  lastSent = key
  const device = /iPad|Tablet/i.test(navigator.userAgent) ? 'tablet' : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop'
  tracked = api('/track', { method: 'POST', body: { visitorId: id, ...attribution, device, lang: getLocale(), newSession, human } }).catch(() => {})
  newSession = false
  watchPresence(id)
}
