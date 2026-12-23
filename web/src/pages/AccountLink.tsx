import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { ForgotForm } from '../components/ForgotForm'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { BipAvatar } from '../hub/BipAvatar'
import { Icon, IconButton } from '../hub/ui'
import { useTrans } from '../i18n/useTrans'

type Kind = 'verify' | 'reset' | 'forgot' | 'unsubscribe' | 'nudge'

/** Pages ouvertes depuis un e-mail (#verify/JETON, #reset/JETON, #forgot, #unsubscribe/JETON, #nudge/JETON) : connecté ou non, sur n'importe quel appareil. */
export function AccountLink({ kind, token }: { kind: Kind; token: string }) {
  const { t } = useTrans()
  const title = { verify: 'mailLink.verifyTitle', reset: 'mailLink.resetTitle', forgot: 'auth.forgotTitle', unsubscribe: 'mailLink.unsubscribeTitle', nudge: 'mailLink.nudgeTitle' }[kind]
  return (
    <main className="pubcert mail-link">
      <div className="pubcert-tools"><LanguageSwitch /></div>
      <article className="pubcert-card">
        <span className="pubcert-brand">Bip·Code</span>
        <BipAvatar avatar="lime" size={64} />
        <h1>{t(title)}</h1>
        {kind === 'verify' && <Verify token={token} />}
        {kind === 'reset' && <Reset token={token} />}
        {kind === 'forgot' && <ForgotForm />}
        {kind === 'unsubscribe' && <Unsubscribe token={token} />}
        {kind === 'nudge' && <Nudge token={token} />}
      </article>
    </main>
  )
}

/** Retour au jeu, en remplaçant l'adresse : le jeton ne reste pas dans l'historique. */
const home = () => window.location.replace('#home')

function Verify({ token }: { token: string }) {
  const { t } = useTrans()
  const { refreshUser } = useAuth()
  const [state, setState] = useState<'pending' | 'ok' | 'bad'>('pending')
  const sent = useRef(false)
  useEffect(() => {
    // Un seul envoi, même si React monte deux fois l'écran : le lien ne sert qu'une fois
    if (sent.current) return
    sent.current = true
    api('/auth/verify', { method: 'POST', body: { token } })
      .then(() => { setState('ok'); refreshUser().catch(() => undefined) })
      .catch(() => setState('bad'))
  }, [token, refreshUser])

  if (state === 'pending') return <span className="loader" role="img" aria-label={t('common.loading')} />
  return (
    <>
      <p role="status" className={state === 'ok' ? 'mail-ok' : 'form-error'}>
        {state === 'ok' && <Icon name="check" size={20} />}
        {t(state === 'ok' ? 'mailLink.verifyOk' : 'mailLink.expired')}
      </p>
      <button className="hov btn-primary" onClick={home}><Icon name="play" size={20} />{t('mailLink.play')}</button>
    </>
  )
}

function Reset({ token }: { token: string }) {
  const { t } = useTrans()
  const [password, setPassword] = useState('')
  const [clear, setClear] = useState(false)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      await api('/auth/reset', { method: 'POST', body: { token, password } })
      setDone(true)
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, 'unknown', t('common.genericError')))
    } finally {
      setPending(false)
    }
  }

  if (done) {
    return (
      <>
        <p role="status" className="mail-ok"><Icon name="check" size={20} />{t('mailLink.resetOk')}</p>
        <button className="hov btn-primary" onClick={home}><Icon name="play" size={20} />{t('mailLink.play')}</button>
      </>
    )
  }
  const field = error?.fieldError('password')
  const expired = error?.code === 'invalid_mail_token'
  return (
    <form className="forgot" onSubmit={submit} noValidate>
      <label className="field">
        <span><Icon name="lock" size={16} />{t('mailLink.newPassword')}</span>
        <span className="field-pass">
          <input type={clear ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} autoFocus aria-invalid={!!field} />
          <IconButton icon="eye" label={t(clear ? 'auth.hidePassword' : 'auth.showPassword')} onClick={() => setClear(!clear)} />
        </span>
        {field ? <small className="field-error">{field}</small> : <small className="field-hint">{t('auth.passwordHint')}</small>}
      </label>
      {error && !field && <p className="form-error" role="alert">{expired ? t('mailLink.expired') : error.message}</p>}
      {expired
        ? <button type="button" className="hov btn-primary" onClick={() => window.location.replace('#forgot')}>{t('auth.forgotSend')}</button>
        : <button type="submit" className="hov btn-primary" disabled={pending}>{pending ? t('auth.pending') : t('mailLink.resetSubmit')}</button>}
    </form>
  )
}

/** Alerte reçue par l'admin : ouvrir le lien suffit, le message part vers le jeu de l'invité (une fois par jour au plus). */
function Nudge({ token }: { token: string }) {
  const { t } = useTrans()
  const [result, setResult] = useState<{ status: 'sent' | 'already' | 'registered' | 'gone' | 'bad'; name: string | null } | null>(null)
  const sent = useRef(false)
  useEffect(() => {
    if (sent.current) return
    sent.current = true
    api<NonNullable<typeof result>>('/mail/nudge', { method: 'POST', body: { token } })
      .then(setResult)
      .catch((e) => setResult({ status: 'bad', name: e instanceof ApiError && e.status === 400 ? null : t('common.genericError') }))
  }, [token, t])

  if (!result) return <span className="loader" role="img" aria-label={t('common.loading')} />
  const ok = result.status === 'sent' || result.status === 'registered'
  return (
    <p role="status" className={ok ? 'mail-ok' : result.status === 'bad' ? 'form-error' : 'forgot-text'}>
      {ok && <Icon name="check" size={20} />}
      {result.status === 'bad' ? result.name ?? t('mailLink.nudge.bad') : t(`mailLink.nudge.${result.status}`, { name: result.name ?? '' })}
    </p>
  )
}

/** Un bouton à toucher, pas un envoi automatique : les messageries qui ouvrent les liens à l'avance ne désinscrivent personne. */
function Unsubscribe({ token }: { token: string }) {
  const { t } = useTrans()
  const { refreshUser } = useAuth()
  const [state, setState] = useState<'idle' | 'pending' | 'ok' | 'bad'>('idle')

  function confirm() {
    setState('pending')
    api('/mail/unsubscribe', { method: 'POST', body: { token } })
      .then(() => { setState('ok'); refreshUser().catch(() => undefined) })
      .catch(() => setState('bad'))
  }

  if (state === 'ok' || state === 'bad') {
    return (
      <>
        <p role="status" className={state === 'ok' ? 'mail-ok' : 'form-error'}>
          {state === 'ok' && <Icon name="check" size={20} />}
          {t(state === 'ok' ? 'mailLink.unsubscribeOk' : 'mailLink.expired')}
        </p>
        <button className="hov btn-primary" onClick={home}><Icon name="play" size={20} />{t('mailLink.play')}</button>
      </>
    )
  }
  return (
    <>
      <p className="forgot-text">{t('mailLink.unsubscribeText')}</p>
      <button className="hov btn-primary" onClick={confirm} disabled={state === 'pending'}>{state === 'pending' ? t('auth.pending') : t('mailLink.unsubscribeSubmit')}</button>
    </>
  )
}
