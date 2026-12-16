import type { CSSProperties } from 'react'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from '../hub/avatars'
import { BipAvatar } from '../hub/BipAvatar'

/** Attente plein écran : Bip flotte dans un anneau qui tourne. */
export function BipLoader({ avatar = 'lime' }: { avatar?: string }) {
  const { t } = useTrans()
  return (
    <div className="hub bip-loader" style={{ '--av': avatarColor(avatar) } as CSSProperties} role="status" aria-label={t('common.loading')}>
      <span className="bl-ring" aria-hidden="true" />
      <span className="bl-bip" aria-hidden="true"><BipAvatar avatar={avatar} size={96} /></span>
      <span className="bl-dots" aria-hidden="true"><i /><i /><i /></span>
    </div>
  )
}
