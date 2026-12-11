import { useSyncExternalStore } from 'react'
import { useTrans } from '../i18n/useTrans'
import { setSoundOn, soundOn, subscribeSound } from '../game/sfx'

export function SoundToggle({ className = 'icon-btn sound-btn' }: { className?: string }) {
  const { t } = useTrans()
  const on = useSyncExternalStore(subscribeSound, soundOn)
  return (
    <button className={className} onClick={() => setSoundOn(!on)} aria-pressed={on} aria-label={on ? t('game.soundOff') : t('game.soundOn')} title={on ? t('game.soundOff') : t('game.soundOn')}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={on ? '#5FD3FF' : '#948DCB'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9z" />
        {on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
      </svg>
    </button>
  )
}
