import { useEffect } from 'react'
import { useAuth } from '../auth/AuthContext'
import { Star } from '../components/Icons'
import { Modal } from '../components/Modal'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import type { Ask } from './useSaveAsk'

/** Bip propose de garder la partie : créer un compte, ou plus tard. */
export function SaveAsk({ ask, onClose, onRegister }: { ask: NonNullable<Ask['ask']>; onClose: () => void; onRegister: () => void }) {
  const { t } = useTrans()
  const { user } = useAuth()
  useEffect(() => play('badge'), [])
  const later = () => { play('tap'); onClose() }
  return (
    <Modal className="intro-backdrop" aria-labelledby="save-ask-title" aria-describedby="save-ask-text" onKeyDownCapture={(e) => { if (e.key === 'Escape') later() }}>
      <div className="intro-card save-ask pop">
        <BipAvatar avatar={user?.avatar ?? 'lime'} size={104} mood="happy" />
        {ask.stars > 0 && <span className="save-ask-stars"><Star on size={20} />{t('saveAsk.stars', { count: ask.stars })}</span>}
        <h2 id="save-ask-title" className="intro-title">{t('saveAsk.title')}</h2>
        <p id="save-ask-text" className="intro-text">{t('saveAsk.text')}</p>
        <button className="tap store-buy" autoFocus onClick={() => { play('tap'); onClose(); onRegister() }}>{t('account.saveProgress')}</button>
        <button className="link-btn" onClick={later}>{t('saveAsk.later')}</button>
      </div>
    </Modal>
  )
}
