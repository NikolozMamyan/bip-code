import { createContext, useContext } from 'react'
import type { User } from '../api/types'

export type AuthStatus = 'loading' | 'anonymous' | 'offline' | 'authenticated'

export interface AuthContextValue {
  status: AuthStatus
  user: User | null
  /** Démarre une partie sans inscription (compte invité). */
  playAsGuest: () => Promise<void>
  /** Retourne le nombre de niveaux de l'invité ajoutés au compte. */
  login: (email: string, password: string) => Promise<number>
  /** Inscrit, ou transforme le compte invité courant en conservant la progression. */
  register: (email: string, password: string, displayName: string, newsOptIn: boolean) => Promise<void>
  updateDisplayName: (displayName: string) => Promise<void>
  updateAvatar: (avatar: string) => Promise<void>
  updateMailOptIn: (choice: { newsOptIn?: boolean; alertsOptIn?: boolean }) => Promise<void>
  /** Relit le compte (adresse confirmée depuis un lien reçu par e-mail…). */
  refreshUser: () => Promise<void>
  logout: () => Promise<void>
  deleteAccount: (password?: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return ctx
}
