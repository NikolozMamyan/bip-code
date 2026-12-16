import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { PublicCertificate as Data } from '../api/types'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { BadgeMedal } from '../hub/BadgeMedal'
import { useTrans } from '../i18n/useTrans'

/** Page publique d'un certificat (#certificate/CODE) : lisible sans compte, imprimable ou enregistrable en PDF. */
export function PublicCertificate({ code }: { code: string }) {
  const { t, locale } = useTrans()
  const { data, isError, error } = useQuery({ queryKey: ['certificate', code], queryFn: () => api<Data>(`/certificates/${encodeURIComponent(code)}`), retry: false })
  const date = data?.earnedAt ? new Date(data.earnedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  return (
    <div className="pubcert">
      <div className="pubcert-tools"><LanguageSwitch /></div>
      {isError && <p className="form-error" role="alert">{error.message}</p>}
      {!data && !isError && <span className="loader" aria-label={t('common.loading')} />}
      {data && (
        <article className="pubcert-card">
          <span className="pubcert-brand">Bip·Code</span>
          <BadgeMedal id={data.badge} earned size={96} />
          <p>{t('hub.certKicker')}</p>
          <h1>{t(`badges.${data.badge}.name`)}</h1>
          <p className="pubcert-player">{data.player}</p>
          <p>{t(`badges.${data.badge}.desc`)}</p>
          <p>{date} · {data.stars}/{data.maxStars} ★</p>
          <p className="pubcert-code">{t('cert.verified', { code: data.code })}<br />{window.location.origin}/#certificate/{data.code}</p>
        </article>
      )}
      <div className="pubcert-tools">
        {data && <button className="hov btn-primary" onClick={() => window.print()}>{t('cert.print')}</button>}
        <a className="hov btn-sec" href="/">{t('cert.discover')}</a>
      </div>
    </div>
  )
}
