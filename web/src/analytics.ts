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

/** Envoie la visite (une fois par compte connu) ; le serveur rattache le compte courant au visiteur. */
export function trackVisit(userId: string | null) {
  const key = userId ?? '-'
  const id = visitorId()
  if (!id || key === lastSent) return
  lastSent = key
  const device = /iPad|Tablet/i.test(navigator.userAgent) ? 'tablet' : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop'
  api('/track', { method: 'POST', body: { visitorId: id, ...attribution, device, lang: getLocale(), newSession } }).catch(() => {})
  newSession = false
}
