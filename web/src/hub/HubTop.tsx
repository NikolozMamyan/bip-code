import { useEffect, type ReactNode } from 'react'
import { focusBack } from '../components/focus'
import { useTrans } from '../i18n/useTrans'
import { Info } from './ui'
import { goTo } from './useScreen'

/** Barre du haut des écrans du menu : retour, titre et aide « ⓘ » repliée. */
export function HubTop({ title, info, children }: { title: string; info?: string; children?: ReactNode }) {
  const { t } = useTrans()
  // Nouvel écran : le clavier et le lecteur d'écran partent du titre
  useEffect(() => focusBack(null), [])
  return (
    <header className="hub-top">
      <button className="tap hub-back" onClick={() => goTo('home')} aria-label={t('hub.back')}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h1 tabIndex={-1} data-start>{title}</h1>
      {children}
      {info && <Info text={info} />}
    </header>
  )
}
