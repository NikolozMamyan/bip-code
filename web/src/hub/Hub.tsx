import { useCallback, useEffect, useState } from 'react'
import { AuthDialog, type AuthMode } from '../components/AuthDialog'
import { TutorialGame } from '../game/TutorialGame'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { AdminScreen } from './AdminScreen'
import { CertificatesScreen } from './CertificatesScreen'
import { CommunityScreen } from './CommunityScreen'
import { DailyScreen } from './DailyScreen'
import { InfiniteScreen } from './InfiniteScreen'
import { PuzzleScreen } from './PuzzleScreen'
import { Home } from './Home'
import { ProfileScreen } from './ProfileScreen'
import { useScreen } from './useScreen'
import { LoadingScreen } from './LoadingScreen'
import { setMusicTrack } from '../game/music'

/** Navigation entre le menu principal, le jeu et les écrans du joueur. */
export function Hub() {
  const { screen, param } = useScreen()
  const { t } = useTrans()
  const { user } = useAuth()
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [toast, setToast] = useState('')

  // Écran de chargement à chaque entrée dans le jeu (ajusté pendant le rendu, sans effet)
  const [prevScreen, setPrevScreen] = useState(screen)
  const [loading, setLoading] = useState(screen === 'play')
  if (screen !== prevScreen) {
    setPrevScreen(screen)
    setLoading(screen === 'play')
  }
  const endLoading = useCallback(() => setLoading(false), [])
  useEffect(() => setMusicTrack(screen === 'play' || screen === 'puzzle' ? 'game' : 'menu'), [screen])

  if (screen === 'play') {
    return (
      <>
        <TutorialGame />
        {loading && <LoadingScreen onDone={endLoading} />}
      </>
    )
  }
  if (screen === 'puzzle') return <PuzzleScreen key={param} code={param} />
  return (
    <>
      {screen === 'infinite' && <InfiniteScreen />}
      {screen === 'daily' && <DailyScreen />}
      {screen === 'home' && <Home onAuth={setAuthMode} />}
      {screen === 'profile' && <ProfileScreen />}
      {screen === 'certificates' && <CertificatesScreen />}
      {screen === 'community' && <CommunityScreen />}
      {screen === 'admin' && user?.admin && <AdminScreen />}
      {authMode && (
        <AuthDialog
          mode={authMode}
          onClose={() => setAuthMode(null)}
          onMerged={(n) => {
            setToast(t('game.merged', { count: n }))
            setTimeout(() => setToast(''), 5000)
          }}
        />
      )}
      {toast && <div className="toast pop" role="status">{toast}</div>}
    </>
  )
}
