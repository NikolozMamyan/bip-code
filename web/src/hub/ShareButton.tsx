import { useState } from 'react'
import { shareText } from '../components/share'
import { useTrans } from '../i18n/useTrans'
import { Icon } from './ui'

export function ShareButton({ text, url, label, className = 'hov btn-primary', icon, onShare }: { text: string; url: string; label: string; className?: string; icon?: boolean; onShare?: () => void }) {
  const { t } = useTrans()
  const [copied, setCopied] = useState(false)
  return (
    <button className={icon ? 'tap ui-icon-btn' : className} aria-label={icon ? label : undefined} title={icon ? label : undefined} onClick={async () => {
      const how = await shareText(text, url)
      if (how !== 'none') onShare?.()
      if (how === 'copied') {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    }}>{icon ? <><Icon name={copied ? 'check' : 'share'} />{copied && <span className="ui-said" role="status">{t('hub.copied')}</span>}</> : copied ? t('hub.copied') : label}</button>
  )
}
