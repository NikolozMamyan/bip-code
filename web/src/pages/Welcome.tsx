import { useState } from 'react'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { AuthDialog } from '../components/AuthDialog'
import { Sky } from '../components/Sky'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { pendingInvite } from '../hub/invite'
import { useTrans } from '../i18n/useTrans'

/** Écran d'accueil : on joue tout de suite, le compte est facultatif. */
export function Welcome() {
  const { playAsGuest } = useAuth()
  const { t } = useTrans()
  const [dialog, setDialog] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function play() {
    setPending(true)
    setError('')
    try {
      await playAsGuest()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('welcome.startError'))
      setPending(false)
    }
  }

  const invited = !!pendingInvite()
  // Arrivé par le lien d'un duel, d'une création ou d'une collection : on joue sans compte, l'adresse ouvre ensuite la bonne mission
  const shared = /^#(duel|versus|puzzle|collection)\/\w+/.exec(window.location.hash)?.[1]
  return (
    <main className="welcome">
      <Sky horizon />
      <div className="welcome-lang"><LanguageSwitch large /></div>
      <div className="welcome-card pop">
        <div className="welcome-bip bob">
          <svg width="120" height="120" viewBox="0 0 60 60" role="img" aria-label={t('game.robot')}>
            <line x1="30" y1="4" x2="30" y2="13" stroke="#C9C3FF" strokeWidth="3" strokeLinecap="round" />
            <circle cx="30" cy="5" r="4.5" fill="#FF7E67" />
            <rect x="17" y="38" width="26" height="13" rx="5" fill="#C9C3FF" />
            <circle cx="30" cy="44.5" r="2.6" fill="#5FD3FF" />
            <rect x="12" y="49" width="11" height="6" rx="3" fill="#3B3296" />
            <rect x="37" y="49" width="11" height="6" rx="3" fill="#3B3296" />
            <rect x="10" y="12" width="40" height="28" rx="11" fill="#F6F5FF" />
            <rect x="15" y="17" width="30" height="17" rx="8" fill="#1B1840" />
            <circle cx="24" cy="25.5" r="3.4" fill="#B6F36B" />
            <circle cx="36" cy="25.5" r="3.4" fill="#B6F36B" />
          </svg>
        </div>
        <h1 className="welcome-title">Bip·Code</h1>
        <p className="welcome-tag">{t('welcome.tagline')}</p>
        {shared && <p className="welcome-invite pop">{t(shared === 'versus' ? 'versus.welcome' : shared === 'duel' ? 'arena.welcome' : shared === 'collection' ? 'collection.welcome' : 'creator.welcome')}</p>}
        {invited && !shared && <p className="welcome-invite pop">{t('invite.welcome')}</p>}

        <button className="hov btn-run welcome-play" onClick={play} disabled={pending}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z" fill="#14240A" /></svg>
          {pending ? t('welcome.preparing') : t('welcome.play')}
        </button>
        <button className="hov btn-sec welcome-login" onClick={() => setDialog(true)}>{t('welcome.haveAccount')}</button>
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="welcome-note">{t('welcome.note')}</p>
      </div>
      {dialog && <AuthDialog mode="login" onClose={() => setDialog(false)} />}
    </main>
  )
}
