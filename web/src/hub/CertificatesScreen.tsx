import { useState, type CSSProperties } from 'react'
import type { Badge } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Star } from '../components/Icons'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { badgeLook } from './badges'
import { certificateCode, tokenize } from './certificate'
import { HubTop } from './HubTop'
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
    const url = URL.createObjectURL(new Blob([code + '\n'], { type: 'text/x-python;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `bipcode_${badge.id}_${locale}.py`
    a.click()
    URL.revokeObjectURL(url)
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
    </article>
  )
}
