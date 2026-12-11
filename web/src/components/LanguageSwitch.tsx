import { useQueryClient } from '@tanstack/react-query'
import { LOCALES, LOCALE_NAMES } from '../i18n/i18n'
import { useTrans } from '../i18n/useTrans'

/** Bascule FR / EN. Le contenu des niveaux est rechargé dans la nouvelle langue. */
export function LanguageSwitch() {
  const { locale, setLocale, t } = useTrans()
  const queryClient = useQueryClient()
  return (
    <div className="lang-switch" role="group" aria-label={t('common.language')}>
      {LOCALES.map((l) => (
        <button
          key={l}
          className={l === locale ? 'on' : ''}
          aria-pressed={l === locale}
          title={LOCALE_NAMES[l]}
          lang={l}
          onClick={() => {
            if (l === locale) return
            setLocale(l)
            queryClient.invalidateQueries({ queryKey: ['levels'] })
          }}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
