import { useAuth } from './auth/AuthContext'
import { useTrans } from './i18n/useTrans'
import { Hub } from './hub/Hub'
import { Welcome } from './pages/Welcome'

export default function App() {
  const { status } = useAuth()
  const { t } = useTrans()
  if (status === 'loading') return <div className="screen-center"><span className="loader" aria-label={t('common.loading')} /></div>
  return status === 'authenticated' ? <Hub /> : <Welcome />
}
