import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { Badge } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Star } from '../components/Icons'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { badgeLook } from './badges'
import { certificateCode, runnableCertificate, tokenize } from './certificate'
import { HubTop } from './HubTop'
import { downloadText } from './lab'
import { ShareButton } from './ShareButton'
import { useLevelNames, useProfile } from './useProfile'

export function CertificatesScreen() {
  const { t } = useTrans()
  const { data } = useProfile()
  const skills = data?.badges.filter((b) => b.kind === 'skill') ?? []
  const earned = skills.filter((b) => b.earned)
  const locked = skills.filter((b) => !b.earned)

  return (
    <div className="hub certs">
      <HubTop title={t('hub.certificates')} />
      <div className="hub-scroll">
        <p className="certs-intro">{t('hub.certsIntro')}</p>
        {data && !earned.length && <p className="certs-empty">{t('hub.certsEmpty')}</p>}
        {earned.map((b) => <Certificate key={b.id} badge={b} />)}
        {locked.length > 0 && <h3 className="certs-locked-title">{t('hub.certsLocked')}</h3>}
        <div className="certs-locked">
          {locked.map((b) => (
            <div key={b.id} className="cert-locked">
              <BadgeMedal id={b.id} earned={false} size={44} />
              <div>
                <b>{t(`badges.${b.id}.name`)}</b>
                <span>{t(`badges.${b.id}.desc`)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Certificate({ badge }: { badge: Badge }) {
  const { t, locale } = useTrans()
  const { user } = useAuth()
  const names = useLevelNames()
  const [copied, setCopied] = useState(false)
  const date = badge.earnedAt ? new Date(badge.earnedAt).toISOString().slice(0, 10) : ''
  const code = certificateCode(t, { badge, userId: user?.id ?? '', player: user?.displayName ?? '', date, names })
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
  }

  return (
    <article className="cert" style={{ '--c': color } as CSSProperties}>
      <header className="cert-head">
        <BadgeMedal id={badge.id} earned size={54} />
        <div className="cert-title">
          <span className="cert-kicker">{t('hub.certKicker')}</span>
          <b>{t(`badges.${badge.id}.name`)}</b>
          {badge.certificate && (
            <span className="cert-stars"><Star on size={13} /> {badge.certificate.stars}/{badge.certificate.maxStars}</span>
          )}
        </div>
        <span className="cert-seal" aria-hidden="true">✔</span>
      </header>
      <div className="cert-file">
        <span className="cert-tab"><i /><i /><i /> bipcode_{badge.id}.py</span>
        <pre className="cert-code"><code>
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
        <button className="hov tap btn-next" onClick={download}>{t('hub.download')}</button>
      </div>
      <PublicLink badge={badge.id} />
    </article>
  )
}

/** Lien public du certificat : rien n'est visible avant que le joueur le décide, et il peut revenir en arrière. */
function PublicLink({ badge }: { badge: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const shared = useQuery({ queryKey: ['certificates', user?.id], queryFn: () => api<{ shared: Record<string, string> }>('/me/certificates').then((r) => r.shared) })
  const change = useMutation({
    mutationFn: (on: boolean) => api(`/me/certificates/${badge}`, { method: on ? 'PUT' : 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['certificates'] }),
  })
  if (!shared.data) return null
  const code = shared.data[badge]
  const link = `${window.location.origin}/#certificate/${code}`
  return (
    <div className="cert-public">
      {code ? (
        <>
          <a className="link-btn" href={link}>{t('cert.see')}</a>
          <ShareButton className="link-btn" text={t('cert.shareText', { name: t(`badges.${badge}.name`) })} url={link} label={t('cert.share')} />
          <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate(false)}>{t('cert.withdraw')}</button>
        </>
      ) : (
        <>
          <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate(true)}>{t('cert.publish')}</button>
          <small>{t('cert.publishHint', { name: user?.displayName ?? '' })}</small>
        </>
      )}
      {change.isError && <p className="form-error" role="alert">{change.error.message}</p>}
    </div>
  )
}
