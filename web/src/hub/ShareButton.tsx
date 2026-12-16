import { useState } from 'react'
import { shareText } from '../components/share'
import { useTrans } from '../i18n/useTrans'

export function ShareButton({ text, url, label, className = 'hov btn-primary', onShare }: { text: string; url: string; label: string; className?: string; onShare?: () => void }) {
  const { t } = useTrans()
  const [copied, setCopied] = useState(false)
  return (
    <button className={className} onClick={async () => {
      const how = await shareText(text, url)
      if (how !== 'none') onShare?.()
      if (how === 'copied') {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    }}>{copied ? t('hub.copied') : label}</button>
  )
}
