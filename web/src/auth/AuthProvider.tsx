import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, deviceName, tokenStore } from '../api/client'
import type { AuthResponse, User } from '../api/types'
import { clearInvite, pendingInvite } from '../hub/invite'
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>(tokenStore.has() ? 'loading' : 'anonymous')
  const [user, setUser] = useState<User | null>(null)

  // Reprise de session au lancement (comme une app : on reste connecté sur cet appareil)
  useEffect(() => {
    if (!tokenStore.has()) return
    api<{ user: User }>('/me')
      .then(({ user }) => {
        setUser(user)
        setStatus('authenticated')
      })
      // Le client a déjà effacé la session si le serveur l'a refusée. Une panne passagère ne doit pas faire perdre un compte invité.
      .catch(() => {
        if (tokenStore.has()) setStatus('offline')
      })
  }, [])

  // Session perdue (refresh token expiré ou révoqué) → retour à l'accueil
  useEffect(
    () =>
      tokenStore.subscribe((hasSession) => {
        if (!hasSession) {
          setUser(null)
          setStatus('anonymous')
          queryClient.removeQueries({ queryKey: ['progress'] })
        }
      }),
    [queryClient],
  )

  const applyAuth = useCallback(
    (res: AuthResponse) => {
      if (res.tokens) tokenStore.save(res.tokens)
      setUser(res.user)
      setStatus('authenticated')
      queryClient.invalidateQueries({ queryKey: ['progress'] })
    },
    [queryClient],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      async playAsGuest() {
        applyAuth(await api<AuthResponse>('/auth/guest', { method: 'POST', body: { deviceName: deviceName(), inviteCode: pendingInvite() } }))
        clearInvite()
      },
      async login(email, password) {
        const res = await api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password, deviceName: deviceName() } })
        applyAuth(res)
        return res.mergedLevels ?? 0
      },
      async register(email, password, displayName, newsOptIn) {
        applyAuth(await api<AuthResponse>('/auth/register', { method: 'POST', body: { email, password, displayName, newsOptIn, deviceName: deviceName(), inviteCode: pendingInvite() } }))
        clearInvite()
      },
      async updateDisplayName(displayName) {
        const res = await api<{ user: User }>('/me', { method: 'PATCH', body: { displayName } })
        setUser(res.user)
      },
      async updateAvatar(avatar) {
        const res = await api<{ user: User }>('/me', { method: 'PATCH', body: { avatar } })
        setUser(res.user)
      },
      async updateNewsOptIn(newsOptIn) {
        const res = await api<{ user: User }>('/me', { method: 'PATCH', body: { newsOptIn } })
        setUser(res.user)
      },
      async refreshUser() {
        if (!tokenStore.has()) return
        setUser((await api<{ user: User }>('/me')).user)
      },
      async logout() {
        const refreshToken = tokenStore.refreshToken()
        if (refreshToken) await api('/auth/logout', { method: 'POST', body: { refreshToken } }).catch(() => undefined)
        tokenStore.clear()
      },
      async deleteAccount(password) {
        await api('/me', { method: 'DELETE', body: { password } })
        tokenStore.clear()
      },
    }),
    [status, user, applyAuth],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
