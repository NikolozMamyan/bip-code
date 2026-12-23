import { useTrans } from '../i18n/useTrans'

/** Textes légaux : des pages à part (web/<adresse>/index.html), ouvertes à côté pour ne pas couper la partie. */
export function LegalLinks() {
  const { t } = useTrans()
  return (
    <nav className="legal-links" aria-label={t('legal.title')}>
      {(['mentions-legales', 'conditions', 'confidentialite'] as const).map((page) => (
        <a key={page} href={`/${page}/`} target="_blank" rel="noopener" hrefLang="fr">{t(`legal.${page}`)}</a>
      ))}
    </nav>
  )
}
