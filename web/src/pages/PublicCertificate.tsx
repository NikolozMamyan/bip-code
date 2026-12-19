import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { PublicCertificate as Data } from '../api/types'
import { logEvent } from '../events'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { QrCode } from '../components/QrCode'
import { BadgeMedal } from '../hub/BadgeMedal'
import { certificatePng } from '../hub/certificateImage'
import { downloadBlob } from '../hub/download'
import { useTrans } from '../i18n/useTrans'

/** Page publique d'un certificat (#certificate/CODE) : lisible sans compte, imprimable ou enregistrable en PDF. */
export function PublicCertificate({ code }: { code: string }) {
  const { t, locale } = useTrans()
  const { data, isError, error } = useQuery({ queryKey: ['certificate', code], queryFn: () => api<Data>(`/certificates/${encodeURIComponent(code)}`), retry: false })
  const date = data?.earnedAt ? new Date(data.earnedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  const url = `${window.location.origin}/#certificate/${code}`
  const kicker = t(data?.badge === 'graduate' ? 'cert.finalKicker' : 'hub.certKicker')
  async function image(c: Data) {
    const title = t(`badges.${c.badge}.name`)
    downloadBlob(`bipcode-${c.badge}.png`, await certificatePng({ badge: c.badge, kicker, title, player: c.player, facts: `${date} · ${c.stars}/${c.maxStars} ★`, note: t('cert.note'), url }))
    logEvent('certificate_downloaded', { mode: 'hub', ref: c.badge, detail: 'png' })
  }
  return (
    <main className="pubcert">
      <div className="pubcert-tools"><LanguageSwitch /></div>
      {!data && <h1 className="sr-only">Bip·Code</h1>}
      {isError && <p className="form-error" role="alert">{error.message}</p>}
      {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
      {data && (
        <article className="pubcert-card">
          <span className="pubcert-brand">Bip·Code</span>
          <BadgeMedal id={data.badge} earned size={96} />
          <p>{kicker}</p>
          <h1>{t(`badges.${data.badge}.name`)}</h1>
          <p className="pubcert-player">{data.player}</p>
          <p>{t(`badges.${data.badge}.desc`)}</p>
          <p>{date} · {data.stars}/{data.maxStars} ★</p>
          <p className="pubcert-code">{t('cert.verified', { code: data.code })}<br />{url}<br />{t('cert.note')}</p>
          <QrCode url={url} label={t('cert.qr')} size={112} />
        </article>
      )}
      <div className="pubcert-tools">
        {data && <button className="hov btn-primary" onClick={() => window.print()}>{t('cert.print')}</button>}
        {data && <button className="hov btn-sec" onClick={() => image(data)}>{t('cert.image')}</button>}
        <a className="hov btn-sec" href="/">{t('cert.discover')}</a>
      </div>
    </main>
  )
}
