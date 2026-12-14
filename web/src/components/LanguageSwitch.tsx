import { useQueryClient } from '@tanstack/react-query'
import { LOCALES, LOCALE_NAMES, type Locale } from '../i18n/i18n'
import { useTrans } from '../i18n/useTrans'

/** Drapeaux en SVG (les émojis drapeaux ne s'affichent pas sous Windows). */
function Flag({ locale }: { locale: Locale }) {
  return (
    <svg className="flag" viewBox="0 0 60 40" aria-hidden="true">
      {locale === 'fr' ? (
        <>
          <rect width="20" height="40" fill="#0055A4" />
          <rect x="20" width="20" height="40" fill="#fff" />
          <rect x="40" width="20" height="40" fill="#EF4135" />
        </>
      ) : (
        <>
          <rect width="60" height="40" fill="#012169" />
          <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
          <path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3" />
          <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="12" />
          <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="7" />
        </>
      )}
    </svg>
  )
}

/** Bascule FR / EN. Le contenu des niveaux est rechargé dans la nouvelle langue. large : version accueil, avec le nom de la langue. */
export function LanguageSwitch({ large = false }: { large?: boolean }) {
  const { locale, setLocale, t } = useTrans()
  const queryClient = useQueryClient()
  return (
    <div className={`lang-switch${large ? ' large' : ''}`} role="group" aria-label={t('common.language')}>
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
          <Flag locale={l} />
          {large ? LOCALE_NAMES[l] : l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
