import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import type { AuthMode } from './AuthDialog'
import { goTo } from '../hub/useScreen'
import { LanguageSwitch } from './LanguageSwitch'

type Panel = 'menu' | 'rename' | 'logout' | 'delete'

/** compact : avatar seul (en-tête mobile) ; le menu contient alors aussi le choix de la langue. */
export function AccountMenu({ onAuth, compact = false }: { onAuth: (mode: AuthMode) => void; compact?: boolean }) {
  const { t } = useTrans()
  const { user, logout, deleteAccount, updateDisplayName, updateMailOptIn } = useAuth()
  const [open, setOpen] = useState(false)
  const [panel, setPanel] = useState<Panel>('menu')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [verify, setVerify] = useState<'idle' | 'sent' | string>('idle')
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!user) return null

  const toggle = () => {
    setOpen((o) => !o)
    setPanel('menu')
    setError('')
    setPassword('')
  }
  const go = (p: Panel) => {
    setPanel(p)
    setError('')
    if (p === 'rename') setName(user.displayName)
  }
  const fail = (e: unknown) => setError(e instanceof ApiError ? (e.violations[0]?.message ?? e.message) : t('common.genericError'))

  async function rename(e: FormEvent) {
    e.preventDefault()
    try {
      await updateDisplayName(name)
      setPanel('menu')
    } catch (err) {
      fail(err)
    }
  }
  async function remove(e: FormEvent) {
    e.preventDefault()
    try {
      await deleteAccount(user!.guest ? undefined : password)
    } catch (err) {
      fail(err)
    }
  }

  return (
    <div className="account" ref={rootRef}>
      <button className="hov account-chip" onClick={toggle} aria-expanded={open} aria-label={compact ? user.displayName : undefined}>
        <span className="avatar" aria-hidden="true">{user.displayName.charAt(0).toUpperCase()}</span>
        {!compact && <span className="account-name">{user.displayName}</span>}
        {!compact && user.guest && <span className="guest-badge">{t('account.guest')}</span>}
      </button>

      {open && (
        <div className="account-panel pop">
          {panel === 'menu' && (
            <>
              <div className="account-id">
                <strong>{user.displayName}</strong>
                <span>{user.guest ? t('account.guestSubtitle') : user.email}</span>
              </div>
              {!user.guest && user.emailVerified === false && (
                <p className="account-verify">
                  {verify === 'idle' ? t('account.verifyNotice') : verify === 'sent' ? t('account.verifySent') : verify}{' '}
                  {verify === 'idle' && (
                    <button className="link-btn" onClick={() => api('/me/verify-email', { method: 'POST' }).then(() => setVerify('sent'), (e) => setVerify(e instanceof ApiError ? e.message : t('common.genericError')))}>
                      {t('account.verifyResend')}
                    </button>
                  )}
                </p>
              )}
              {user.guest && (
                <>
                  <button className="hov btn-primary small" onClick={() => { setOpen(false); onAuth('register') }}>
                    {t('account.saveProgress')}
                  </button>
                  <button className="menu-item" onClick={() => { setOpen(false); onAuth('login') }}>{t('account.haveAccount')}</button>
                </>
              )}
              {!user.guest && (
                <label className="menu-item check-row">
                  <input type="checkbox" checked={!!(user.newsOptIn || user.alertsOptIn)} onChange={(e) => updateMailOptIn({ newsOptIn: e.target.checked, alertsOptIn: e.target.checked }).catch(fail)} />
                  <span>{t('account.mailOptIn')}</span>
                </label>
              )}
              {error && <p className="form-error">{error}</p>}
              {user.admin && <button className="menu-item" onClick={() => { setOpen(false); goTo('admin') }}>{t('admin.title')}</button>}
              <button className="menu-item" onClick={() => go('rename')}>{t('account.rename')}</button>
              {user.guest
                ? <button className="menu-item" onClick={() => go('logout')}>{t('account.quitGuest')}</button>
                : <button className="menu-item" onClick={() => logout()}>{t('account.logout')}</button>}
              <button className="menu-item danger" onClick={() => go('delete')}>{user.guest ? t('account.deleteGame') : t('account.deleteAccount')}</button>
              {compact && <div className="menu-lang"><span>{t('common.language')}</span><LanguageSwitch /></div>}
            </>
          )}

          {panel === 'rename' && (
            <form onSubmit={rename} className="menu-form">
              <label className="field">
                <span>{t('auth.displayName')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoFocus />
              </label>
              {error && <p className="form-error">{error}</p>}
              <div className="menu-actions">
                <button type="button" className="menu-item" onClick={() => go('menu')}>{t('common.cancel')}</button>
                <button type="submit" className="hov btn-primary small">{t('common.save')}</button>
              </div>
            </form>
          )}

          {panel === 'logout' && (
            <div className="menu-form">
              <p className="menu-warn">{t('account.quitWarning')}</p>
              <div className="menu-actions">
                <button className="menu-item" onClick={() => go('menu')}>{t('common.cancel')}</button>
                <button className="hov btn-danger small" onClick={() => logout()}>{t('account.quitAnyway')}</button>
              </div>
            </div>
          )}

          {panel === 'delete' && (
            <form onSubmit={remove} className="menu-form">
              <p className="menu-warn">{user.guest ? t('account.deleteGameWarning') : t('account.deleteAccountWarning')}</p>
              {!user.guest && (
                <label className="field">
                  <span>{t('auth.password')}</span>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
                </label>
              )}
              {error && <p className="form-error">{error}</p>}
              <div className="menu-actions">
                <button type="button" className="menu-item" onClick={() => go('menu')}>{t('common.cancel')}</button>
                <button type="submit" className="hov btn-danger small">{t('account.delete')}</button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
