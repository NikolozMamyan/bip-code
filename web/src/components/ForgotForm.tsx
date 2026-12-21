import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../api/client'
import { useTrans } from '../i18n/useTrans'
import { Icon } from '../hub/ui'

/** « Mot de passe oublié » : la réponse est la même, qu'un compte existe ou non avec cette adresse. */
export function ForgotForm({ onBack }: { onBack?: () => void }) {
  const { t } = useTrans()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      await api('/auth/forgot', { method: 'POST', body: { email } })
      setSent(true)
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'unknown', t('common.genericError')))
    } finally {
      setPending(false)
    }
  }

  if (sent) {
    return (
      <div className="forgot">
        <p className="forgot-sent" role="status"><Icon name="mail" size={20} />{t('auth.forgotSent', { email })}</p>
        {onBack && <button type="button" className="hov btn-primary" onClick={onBack}>{t('auth.backToLogin')}</button>}
      </div>
    )
  }
  const field = error?.fieldError('email')
  return (
    <form className="forgot" onSubmit={submit} noValidate>
      <p className="forgot-text">{t('auth.forgotText')}</p>
      <label className="field">
        <span><Icon name="mail" size={16} />{t('auth.email')}</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus aria-invalid={!!field} />
        {field && <small className="field-error">{field}</small>}
      </label>
      {error && !field && <p className="form-error" role="alert">{error.message}</p>}
      <button type="submit" className="hov btn-primary" disabled={pending}>{pending ? t('auth.pending') : t('auth.forgotSend')}</button>
      {onBack && <button type="button" className="link-btn" onClick={onBack}>{t('auth.backToLogin')}</button>}
    </form>
  )
}
