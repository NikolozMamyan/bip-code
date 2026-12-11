import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getLocale, setCurrentLocale, translate, type Locale, type Msg, type Params } from './i18n'
import { I18nContext } from './useTrans'

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getLocale)

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = useCallback((l: Locale) => {
    setCurrentLocale(l)
    setLocaleState(l)
  }, [])

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: (key: string, params?: Params) => translate(locale, key, params),
      tm: (m: Msg) => translate(locale, m.key, m.params),
    }),
    [locale, setLocale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
