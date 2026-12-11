import { useSyncExternalStore } from 'react'
import { musicOn, setMusicOn, subscribeMusic } from '../game/music'
import { useTrans } from '../i18n/useTrans'

export function MusicToggle({ className = 'icon-btn sound-btn' }: { className?: string }) {
  const { t } = useTrans()
  const on = useSyncExternalStore(subscribeMusic, musicOn)
  const label = on ? t('game.musicOff') : t('game.musicOn')
  return (
    <button className={className} onClick={() => setMusicOn(!on)} aria-pressed={on} aria-label={label} title={label}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={on ? '#FF8FD0' : '#948DCB'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18V5l11-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="17" cy="16" r="3" />
        {!on && <path d="M3 3l18 18" />}
      </svg>
    </button>
  )
}
