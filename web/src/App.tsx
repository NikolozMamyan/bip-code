import { useEffect } from 'react'
import { trackVisit } from './analytics'
import { useAuth } from './auth/AuthContext'
import { useTrans } from './i18n/useTrans'
import { Hub } from './hub/Hub'
import { Welcome } from './pages/Welcome'

export default function App() {
  const { status, user } = useAuth()
  const { t } = useTrans()
  const userId = user?.id ?? null
  useEffect(() => {
    if (status !== 'loading') trackVisit(userId)
  }, [status, userId])
  if (status === 'loading') return <div className="screen-center"><span className="loader" aria-label={t('common.loading')} /></div>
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
