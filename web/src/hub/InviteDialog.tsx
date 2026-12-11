import { useEffect, useRef, useState } from 'react'
import type { Profile } from '../api/types'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { inviteLink } from './invite'

/** Inviter des amis : lien et code à partager, amis inscrits et récompenses (badges + costumes). */
export function InviteDialog({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const { t } = useTrans()
  const ref = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState(false)
  const { code, invited, active } = profile.invite
  const link = inviteLink(code)
  const rewards = [
    { badge: 'ambassador', skin: 'party', need: 1 },
    { badge: 'recruiter', skin: 'neon', need: 3 },
  ]

  useEffect(() => {
    ref.current?.showModal()
    play('whoosh')
  }, [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      play('select')
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // presse-papiers refusé : le lien reste affiché et sélectionnable
    }
  }
  async function share() {
    try {
      await navigator.share({ title: 'Bip·Code', text: t('invite.shareText'), url: link })
    } catch {
      // partage annulé
    }
  }

  return (
    <dialog ref={ref} className="badge-dialog" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}>
      <div className="badge-dialog-body invite pop">
        <span className="bd-rays" aria-hidden="true" />
        <div className="invite-bips" aria-hidden="true">
          <BipAvatar avatar="party" size={64} className="home-bip" />
          <BipAvatar avatar="neon" size={52} className="home-bip invite-bip2" />
        </div>
        <h2>{t('invite.title')}</h2>
        <p>{t('invite.text')}</p>
        <div className="invite-code" aria-label={t('invite.codeAria')}>
          {code.split('').map((c, i) => <span key={i} style={{ animationDelay: `${i * 0.06}s` }}>{c}</span>)}
        </div>
        <input className="invite-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label={t('invite.linkAria')} />
        <div className="bd-actions">
          <button className="hov tap btn-next" onClick={copy} autoFocus>{copied ? t('hub.copied') : t('invite.copy')}</button>
          {'share' in navigator && <button className="hov tap btn-replay" onClick={share}>{t('invite.share')}</button>}
        </div>
        <div className="invite-stats">
          <span><b>{invited}</b>{t('invite.joined', { count: invited })}</span>
          <span><b>{active}</b>{t('invite.active', { count: active })}</span>
        </div>
        <ul className="invite-rewards">
          {rewards.map((r) => {
            const done = active >= r.need
            return (
              <li key={r.badge} className={done ? 'on' : ''}>
                <BadgeMedal id={r.badge} earned={done} size={40} />
                <span className="ir-text">
                  <b>{t(`badges.${r.badge}.name`)}</b>
                  <span>{t('invite.reward', { count: r.need, skin: t(`colors.${r.skin}`) })}</span>
                  <span className="badge-prog"><i style={{ width: `${Math.min(1, active / r.need) * 100}%` }} /></span>
                </span>
                <BipAvatar avatar={r.skin} size={40} />
              </li>
            )
          })}
        </ul>
        <span className="invite-note">{t('invite.note')}</span>
        <button className="hov tap btn-replay" onClick={() => ref.current?.close()}>{t('common.close')}</button>
      </div>
    </dialog>
  )
}
