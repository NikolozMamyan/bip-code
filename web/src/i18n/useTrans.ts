import { createContext, useContext } from 'react'
import type { Locale, Msg, Params } from './i18n'

export interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  /** Traduit une clé : t('game.run'), t('game.blocks', { count: 3 }) */
  t: (key: string, params?: Params) => string
  /** Traduit un message produit par le moteur de jeu ({ key, params }). */
  tm: (msg: Msg) => string
}

export const I18nContext = createContext<I18nContextValue | null>(null)

export function useTrans(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useTrans doit être utilisé dans <I18nProvider>')
  return ctx
}
