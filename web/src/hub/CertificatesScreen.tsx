import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { Badge } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { LockIcon, Star } from '../components/Icons'
import { logEvent } from '../events'
import { play } from '../game/sfx'
import { useConfig } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { badgeLook } from './badges'
import { certificateCode, runnableCertificate, tokenize } from './certificate'
import { certificatePng } from './certificateImage'
import { downloadBlob } from './download'
import { HubTop } from './HubTop'
import { downloadText } from './lab'
import { ShareButton } from './ShareButton'
import { Empty } from './ui'
import { useLevelNames, useProfile } from './useProfile'

export function CertificatesScreen() {
  const { t } = useTrans()
  const { data } = useProfile()
  // Le certificat final passe devant les autres
  const certificates = (data?.badges.filter((b) => b.certificate) ?? []).sort((a, b) => Number(b.kind === 'final') - Number(a.kind === 'final'))
  const earned = certificates.filter((b) => b.earned)
  const locked = certificates.filter((b) => !b.earned)

  return (
    <div className="hub certs">
      <HubTop title={t('hub.certificates')} info={t('hub.certsIntro')} />
      <div className="hub-scroll">
        {data && !earned.length && <Empty icon="certificates" text={t('hub.certsEmpty')} />}
        {earned.length > 0 && <PortfolioLink />}
        {earned.map((b) => <Certificate key={b.id} badge={b} />)}
        {locked.length > 0 && <h3 className="certs-locked-title"><LockIcon size={14} /> {t('hub.certsLocked')}</h3>}
        <ul className="ship-trophies">
          {locked.map((b) => <li key={b.id} title={t(`badges.${b.id}.desc`)}><BadgeMedal id={b.id} earned={false} size={56} /><span>{t(`badges.${b.id}.name`)}</span></li>)}
        </ul>
      </div>
    </div>
  )
}

/** Codes des certificats rendus publics, par badge. */
function useShared() {
  const { user } = useAuth()
  return useQuery({ queryKey: ['certificates', user?.id], queryFn: () => api<{ shared: Record<string, string> }>('/me/certificates').then((r) => r.shared) })
}

const certificateLink = (code: string) => `${window.location.origin}/#certificate/${code}`

function Certificate({ badge }: { badge: Badge }) {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const names = useLevelNames()
  const worlds = useConfig().data?.worlds ?? []
  const shared = useShared().data?.[badge.id]
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const date = badge.earnedAt ? new Date(badge.earnedAt).toISOString().slice(0, 10) : ''
  const title = t(`badges.${badge.id}.name`)
  // Mondes dans l'ordre de l'aventure
  const rank = (id: string) => worlds.findIndex((w) => w.id === id)
  const certificate = badge.certificate && { ...badge.certificate, worlds: badge.certificate.worlds && [...badge.certificate.worlds].sort((a, b) => rank(a.id) - rank(b.id)) }
  const code = certificateCode(t, { badge: { ...badge, certificate }, userId: user?.id ?? '', player: user?.displayName ?? '', date, names: { ...names, ...Object.fromEntries(worlds.map((w) => [w.id, w.name])) } })
  const { color } = badgeLook(badge.id)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      play('select')
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // presse-papiers refusé : le bouton Télécharger reste disponible
    }
  }
  function download() {
    play('stamp')
    downloadText(`bipcode_${badge.id}_${locale}.py`, runnableCertificate(code, t(`badges.${badge.id}.py`)))
    logEvent('certificate_downloaded', { mode: 'hub', ref: badge.id, detail: 'py' })
  }
  async function image() {
    play('stamp')
    try {
      const day = badge.earnedAt ? new Date(badge.earnedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) : ''
      downloadBlob(`bipcode-${badge.id}.png`, await certificatePng({
        badge: badge.id, title, player: user?.displayName ?? '', kicker: t(badge.kind === 'final' ? 'cert.finalKicker' : 'hub.certKicker'),
        facts: `${day} · ${badge.certificate?.stars}/${badge.certificate?.maxStars} ★`, note: t('cert.note'), url: shared && certificateLink(shared),
      }))
      setFailed(false)
      logEvent('certificate_downloaded', { mode: 'hub', ref: badge.id, detail: 'png' })
    } catch {
      setFailed(true)
    }
  }

  return (
    <details className="cert" style={{ '--c': color } as CSSProperties}>
      <summary className="cert-head">
        <BadgeMedal id={badge.id} earned size={54} />
        <div className="cert-title">
          <b>{title}</b>
          {badge.certificate && (
            <span className="cert-stars"><Star on size={13} /> {badge.certificate.stars}/{badge.certificate.maxStars}</span>
          )}
        </div>
        <svg className="home-week-chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <div className="cert-file">
        <span className="cert-tab"><i /><i /><i /> bipcode_{badge.id}.py</span>
        <pre className="cert-code" tabIndex={0} role="region" aria-label={`bipcode_${badge.id}.py`}><code>
          {code.split('\n').map((line, i) => (
            <span key={i} className="py-line">
              <span className="py-ln">{i + 1}</span>
              {tokenize(line).map((tok, j) => <span key={j} className={tok.cls}>{tok.text}</span>)}
            </span>
          ))}
        </code></pre>
      </div>
      <div className="cert-actions">
        <button className="hov tap btn-replay" onClick={copy}>{copied ? t('hub.copied') : t('hub.copy')}</button>
        <button className="hov tap btn-replay" onClick={image}>{t('cert.image')}</button>
        <button className="hov tap btn-next" onClick={download}>{t('hub.download')}</button>
      </div>
      {failed && <p className="form-error" role="alert">{t('common.genericError')}</p>}
      <PublicLink badge={badge.id} />
    </details>
  )
}

/** Page publique : rien n'est visible avant que le joueur le décide, et il peut revenir en arrière. */
function Sharing({ link, shareText, labels, change, onShare }: {
  link: string | null
  shareText: string
  labels: { publish: string; hint: string }
  change: { mutate: (on: boolean) => void; isPending: boolean; isError: boolean; error: Error | null }
  onShare?: () => void
}) {
  const { t } = useTrans()
  return (
    <div className="cert-public">
      {link ? (
        <>
          <a className="link-btn" href={link}>{t('cert.see')}</a>
          <ShareButton className="link-btn" text={shareText} url={link} label={t('cert.share')} onShare={onShare} />
          <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate(false)}>{t('cert.withdraw')}</button>
        </>
      ) : (
        <>
          <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate(true)}>{labels.publish}</button>
          <small>{labels.hint}</small>
        </>
      )}
      {change.isError && <p className="form-error" role="alert">{change.error?.message}</p>}
    </div>
  )
}

function PublicLink({ badge }: { badge: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const shared = useShared()
  const change = useMutation({
    mutationFn: (on: boolean) => api(`/me/certificates/${badge}`, { method: on ? 'PUT' : 'DELETE' }),
    onSuccess: (_, on) => {
      client.invalidateQueries({ queryKey: ['certificates'] })
      if (on) logEvent('certificate_generated', { mode: 'hub', ref: badge })
    },
  })
  // Pendant l'attente, le bouton garde sa place : rien ne se décale à l'arrivée de la réponse
  if (shared.isError) return null
  const code = shared.data?.[badge]
  return (
    <Sharing
      link={code ? certificateLink(code) : null} change={{ ...change, isPending: change.isPending || !shared.data }} onShare={() => logEvent('certificate_shared', { mode: 'hub', ref: badge })}
      shareText={t('cert.shareText', { name: t(`badges.${badge}.name`) })} labels={{ publish: t('cert.publish'), hint: t('cert.publishHint', { name: user?.displayName ?? '' }) }}
    />
  )
}

/** Portfolio : compétences, créations validées et records réunis sur une page. */
function PortfolioLink() {
  const { t } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const mine = useQuery({ queryKey: ['my-portfolio', user?.id], queryFn: () => api<{ code: string | null }>('/me/portfolio') })
  const change = useMutation({
    mutationFn: (on: boolean) => api('/me/portfolio', { method: on ? 'PUT' : 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['my-portfolio'] }),
  })
  if (mine.isError) return null
  return (
    <section className="v2-panel folio-link">
      <h2>{t('portfolio.title')}</h2>
      <Sharing
        link={mine.data?.code ? `${window.location.origin}/#portfolio/${mine.data.code}` : null} change={{ ...change, isPending: change.isPending || !mine.data }}
        shareText={t('portfolio.shareText')} labels={{ publish: t('portfolio.publish'), hint: t('portfolio.hint', { name: user?.displayName ?? '' }) }}
      />
    </section>
  )
}
