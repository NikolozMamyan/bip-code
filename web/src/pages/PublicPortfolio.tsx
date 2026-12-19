import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { PublicPortfolio as Data } from '../api/types'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { QrCode } from '../components/QrCode'
import { BadgeMedal } from '../hub/BadgeMedal'
import { BipAvatar } from '../hub/BipAvatar'
import { useTrans } from '../i18n/useTrans'

/** Portfolio public d'un joueur (#portfolio/CODE) : lisible sans compte, imprimable. */
export function PublicPortfolio({ code }: { code: string }) {
  const { t } = useTrans()
  const { data: p, isError, error } = useQuery({ queryKey: ['portfolio', code], queryFn: () => api<Data>(`/portfolios/${encodeURIComponent(code)}`), retry: false })
  const records = p ? (['streak', 'infinite', 'survival'] as const).filter((k) => p.records[k] > 0) : []
  return (
    <main className="pubcert pubfolio">
      <div className="pubcert-tools"><LanguageSwitch /></div>
      {!p && <h1 className="sr-only">Bip·Code</h1>}
      {isError && <p className="form-error" role="alert">{error.message}</p>}
      {!p && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
      {p && (
        <article className="pubcert-card">
          <span className="pubcert-brand">Bip·Code</span>
          <BipAvatar avatar={p.avatar} size={96} />
          <h1 className="pubcert-player">{p.player}</h1>
          <p>{t('hub.level', { n: p.level })} · {p.missions}/{p.missionsTotal} {t('hub.statMissions')} · {p.stars}/{p.maxStars} ★</p>
          {p.certificates.length > 0 && (
            <section>
              <h2>{t('portfolio.skills')}</h2>
              <ul className="folio-skills">
                {p.certificates.map((c) => (
                  <li key={c.badge}>
                    <BadgeMedal id={c.badge} earned size={52} />
                    <b>{c.code ? <a href={`#certificate/${c.code}`}>{t(`badges.${c.badge}.name`)}</a> : t(`badges.${c.badge}.name`)}</b>
                    <small>{c.stars}/{c.maxStars} ★</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {p.creations.length > 0 && (
            <section>
              <h2>{t('portfolio.creations')}</h2>
              <ul className="folio-list">
                {p.creations.map((c) => <li key={c.code}><a href={`#puzzle/${c.code}`}>{c.name}</a>{c.players > 0 && <small> {t('daily.players', { count: c.players })}</small>}</li>)}
              </ul>
            </section>
          )}
          {records.length > 0 && (
            <section>
              <h2>{t('portfolio.records')}</h2>
              <ul className="folio-list">{records.map((k) => <li key={k}>{t(`portfolio.record.${k}`, { count: p.records[k] })}</li>)}</ul>
            </section>
          )}
          <QrCode url={`${window.location.origin}/#portfolio/${code}`} label={t('cert.qr')} size={112} />
          <p className="pubcert-code">{t('cert.note')}</p>
        </article>
      )}
      <div className="pubcert-tools">
        {p && <button className="hov btn-primary" onClick={() => window.print()}>{t('cert.print')}</button>}
        <a className="hov btn-sec" href="/">{t('cert.discover')}</a>
      </div>
    </main>
  )
}
