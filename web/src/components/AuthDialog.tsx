import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { LegalLinks } from './LegalLinks'
import { useTrans } from '../i18n/useTrans'
import { ForgotForm } from './ForgotForm'
import { useReturnFocus } from './focus'
import { BipAvatar } from '../hub/BipAvatar'
import { Icon, IconButton, Info, Tabs } from '../hub/ui'

export type AuthMode = 'login' | 'register'

interface Props {
  mode: AuthMode
  onClose: () => void
  /** Appelé après une connexion qui a importé la progression d'invité. */
  onMerged?: (levels: number) => void
}

export function AuthDialog({ mode: initialMode, onClose, onMerged }: Props) {
  const { user, login, register } = useAuth()
  const { t } = useTrans()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState(user?.guest ? '' : user?.displayName ?? '')
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  const [clear, setClear] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [news, setNews] = useState(true)
  const dialogRef = useRef<HTMLDialogElement>(null)
  useReturnFocus()
  const isGuest = !!user?.guest

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      if (mode === 'login') {
        const merged = await login(email, password)
        if (merged > 0) onMerged?.(merged)
      } else {
        await register(email, password, displayName, news)
      }
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'unknown', t('common.genericError')))
    } finally {
      setPending(false)
    }
  }

  const field = (name: string) => error?.fieldError(name)
  const generalError = error && error.violations.length === 0 ? error.message : null

  const head = (title: string, info: boolean) => (
    <div className="auth-head">
      <BipAvatar avatar={user?.avatar ?? 'lime'} size={48} className="auth-bip" />
      <h2 id="auth-title">{title}</h2>
      {info && <Info text={t(mode === 'register' ? 'auth.infoRegisterGuest' : 'auth.infoLoginGuest')} />}
      <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C9C4EE" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )

  return (
    <dialog ref={dialogRef} className="auth-dialog" onClose={onClose} aria-labelledby="auth-title">
      {forgot ? (
        <div className="auth-card">
          {head(t('auth.forgotTitle'), false)}
          <ForgotForm onBack={() => setForgot(false)} />
        </div>
      ) : (
      <form className="auth-card" onSubmit={submit} noValidate>
        {head(mode === 'login' ? t('auth.titleLogin') : isGuest ? t('auth.titleSave') : t('auth.titleRegister'), isGuest)}

        <Tabs value={mode} onChange={(m) => { setMode(m); setError(null) }} tabs={[
          { id: 'register', icon: 'spark', label: t('auth.tabRegister') },
          { id: 'login', icon: 'profile', label: t('auth.tabLogin') },
        ]} />

        {mode === 'register' && (
          <label className="field">
            <span><Icon name="profile" size={16} />{t('auth.displayName')}</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={24} autoComplete="nickname" required aria-invalid={!!field('displayName')} />
            {field('displayName') && <small className="field-error">{field('displayName')}</small>}
          </label>
        )}
        <label className="field">
          <span><Icon name="mail" size={16} />{t('auth.email')}</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required aria-invalid={!!field('email')} />
          {field('email') && <small className="field-error">{field('email')}</small>}
        </label>
        <label className="field">
          <span><Icon name="lock" size={16} />{t('auth.password')}</span>
          <span className="field-pass">
            <input type={clear ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : undefined} aria-invalid={!!field('password')} />
            <IconButton icon="eye" label={t(clear ? 'auth.hidePassword' : 'auth.showPassword')} onClick={() => setClear(!clear)} />
          </span>
          {mode === 'register' && !field('password') && <small className="field-hint">{t('auth.passwordHint')}</small>}
          {field('password') && <small className="field-error">{field('password')}</small>}
        </label>
        {mode === 'register' && (
          <label className="check-row">
            <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} />
            <span>{t('auth.newsOptIn')}</span>
          </label>
        )}
        {mode === 'register' && <div className="auth-legal"><p>{t('auth.legal')}</p><LegalLinks /></div>}
        {mode === 'login' && <button type="button" className="link-btn auth-forgot" onClick={() => { setForgot(true); setError(null) }}>{t('auth.forgot')}</button>}

        {generalError && <p className="form-error" role="alert">{generalError}</p>}

        <button type="submit" className="hov btn-primary" disabled={pending}>
          {pending ? t('auth.pending') : mode === 'login' ? t('auth.submitLogin') : isGuest ? t('auth.submitSave') : t('auth.submitRegister')}
        </button>
      </form>
      )}
    </dialog>
  )
}
