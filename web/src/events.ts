import { api } from './api/client'

/**
 * Événements de jeu vus par le client (missions ouvertes, échecs, indices…), envoyés par petits paquets.
 * Jamais le programme du joueur ni une donnée personnelle ; un envoi perdu ne gêne pas le jeu.
 */

type EventName = 'session_started' | 'session_ended' | 'tutorial_started' | 'level_started' | 'level_abandoned' | 'program_executed'
  | 'program_failed' | 'hint_used' | 'python_view_opened' | 'python_program_executed' | 'daily_challenge_started' | 'certificate_generated'
  | 'certificate_downloaded' | 'certificate_shared' | 'arena_challenge_shared' | 'creator_level_played' | 'premium_interest_viewed'

interface Extra {
  mode?: string | null
  ref?: string
  detail?: string
  value?: number
}

const sessionId = crypto.randomUUID()
const startedAt = Date.now()
let queue: ({ id: string; name: EventName } & Extra)[] = []
let timer: ReturnType<typeof setTimeout> | undefined
let ended = false

function flush(keepalive = false) {
  clearTimeout(timer)
  timer = undefined
  while (queue.length) {
    const events = queue.slice(0, 30)
    queue = queue.slice(30)
    api('/events', { method: 'POST', body: { sessionId, events }, keepalive }).catch(() => {})
  }
}

export function logEvent(name: EventName, extra: Extra = {}) {
  queue.push({ id: crypto.randomUUID(), name, ...extra })
  timer ??= setTimeout(flush, 5000)
}

/** À appeler une fois au chargement. */
export function initEvents() {
  logEvent('session_started', { mode: 'hub' })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return
    if (!ended) {
      ended = true
      logEvent('session_ended', { mode: 'hub', value: Math.min(1_000_000, Math.round((Date.now() - startedAt) / 1000)) })
    }
    flush(true)
  })
}
