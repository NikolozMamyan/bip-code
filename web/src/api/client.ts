import { getLocale, t } from '../i18n/i18n'
import type { Tokens, Violation } from './types'

/**
 * Client HTTP de l'API.
 * - Les jetons sont gardés dans localStorage (session « appareil » comme dans une app mobile).
 * - L'access token est rafraîchi juste avant son expiration, ou après un 401, une seule fois à la fois.
 */

const STORAGE_KEY = 'bipcode.session'
const REFRESH_MARGIN_MS = 30_000

interface StoredSession {
  accessToken: string
  accessExpiresAt: number
  refreshToken: string
}

export class ApiError extends Error {
  status: number
  code: string
  violations: Violation[]

  constructor(status: number, code: string, message: string, violations: Violation[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.violations = violations
  }

  fieldError(field: string): string | undefined {
    return this.violations.find((v) => v.field === field)?.message
  }
}

let session: StoredSession | null = readSession()
let refreshing: Promise<boolean> | null = null
const listeners = new Set<(hasSession: boolean) => void>()

function readSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as StoredSession) : null
  } catch {
    return null
  }
}

export const tokenStore = {
  has: () => session !== null,
  refreshToken: () => session?.refreshToken ?? null,
  save(tokens: Tokens) {
    session = {
      accessToken: tokens.accessToken,
      accessExpiresAt: Date.parse(tokens.accessExpiresAt),
      refreshToken: tokens.refreshToken,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    listeners.forEach((l) => l(true))
  },
  clear() {
    session = null
    localStorage.removeItem(STORAGE_KEY)
    listeners.forEach((l) => l(false))
  },
  subscribe(listener: (hasSession: boolean) => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

export function deviceName(): string {
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return `Web · ${browser}${os ? ` · ${os}` : ''}`
}

async function refreshTokens(): Promise<boolean> {
  if (!refreshing) {
    // Un autre onglet a peut-être déjà renouvelé la session
    const stored = readSession()
    if (stored && session && stored.refreshToken !== session.refreshToken) {
      session = stored
      if (stored.accessExpiresAt - Date.now() > REFRESH_MARGIN_MS) return true
    }
    const refreshToken = session?.refreshToken
    refreshing = (async () => {
      if (!refreshToken) return false
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Language': getLocale() },
          body: JSON.stringify({ refreshToken }),
        })
        if (!res.ok) {
          if (res.status === 401) {
            const latest = readSession()
            if (latest && latest.refreshToken !== refreshToken) {
              session = latest
              return true
            }
            tokenStore.clear()
          }
          return false
        }
        tokenStore.save((await res.json()).tokens as Tokens)
        return true
      } catch {
        return false
      }
    })().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** l'envoi continue même si la page se ferme */
  keepalive?: boolean
}

export async function api<T>(path: string, { method = 'GET', body, keepalive }: RequestOptions = {}): Promise<T> {
  if (session && session.accessExpiresAt - Date.now() < REFRESH_MARGIN_MS) {
    await refreshTokens()
  }

  const send = () => {
    const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': getLocale() }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (session) headers.Authorization = `Bearer ${session.accessToken}`
    return fetch(`/api${path}`, { method, headers, keepalive, body: body === undefined ? undefined : JSON.stringify(body) })
  }

  let res: Response
  try {
    res = await send()
    if (res.status === 401 && session && (await refreshTokens())) {
      res = await send()
    }
  } catch {
    throw new ApiError(0, 'network_error', t('common.networkError'))
  }

  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const err = data?.error
    throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? t('common.genericError'), err?.violations ?? [])
  }
  return data as T
}
