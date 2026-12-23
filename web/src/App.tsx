import { lazy, Suspense, useEffect } from 'react'
import { trackVisit } from './analytics'
import { useAuth } from './auth/AuthContext'
import { BipLoader } from './components/BipLoader'
import { useTrans } from './i18n/useTrans'
import { Hub } from './hub/Hub'
import { useScreen } from './hub/useScreen'
import { Welcome } from './pages/Welcome'

const PublicCertificate = lazy(() => import('./pages/PublicCertificate').then((m) => ({ default: m.PublicCertificate })))
const AccountLink = lazy(() => import('./pages/AccountLink').then((m) => ({ default: m.AccountLink })))
const PublicPortfolio = lazy(() => import('./pages/PublicPortfolio').then((m) => ({ default: m.PublicPortfolio })))

export default function App() {
  const { status, user } = useAuth()
  const { t } = useTrans()
  const userId = user?.id ?? null
  const { screen, param } = useScreen()
  useEffect(() => {
    if (status !== 'loading') trackVisit(userId)
  }, [status, userId])
  if (screen === 'certificate' && param) return <Suspense fallback={null}><PublicCertificate key={param} code={param} /></Suspense>
  if (screen === 'portfolio' && param) return <Suspense fallback={null}><PublicPortfolio key={param} code={param} /></Suspense>
  // Liens reçus par e-mail : utilisables connecté ou non
  if ((screen === 'verify' || screen === 'reset' || screen === 'unsubscribe' || screen === 'nudge') && param) return <Suspense fallback={null}><AccountLink kind={screen} token={param} /></Suspense>
  if (screen === 'forgot') return <Suspense fallback={null}><AccountLink kind="forgot" token="" /></Suspense>
  if (status === 'loading') return <BipLoader />
  if (status === 'offline') {
    return (
      <div className="screen-center ui-empty">
        <p role="alert">{t('common.networkError')}</p>
        <button className="hov btn-primary" onClick={() => window.location.reload()}>{t('common.retry')}</button>
      </div>
    )
  }
  return status === 'authenticated' ? <Hub /> : <Welcome />
}
