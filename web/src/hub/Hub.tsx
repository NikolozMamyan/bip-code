import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { AuthDialog, type AuthMode } from '../components/AuthDialog'
import { Sky } from '../components/Sky'
import { TutorialGame } from '../game/TutorialGame'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { CommunityScreen } from './CommunityScreen'
import { PuzzleScreen } from './PuzzleScreen'
import { Home } from './Home'
import { ProfileScreen } from './ProfileScreen'
import { useScreen, type Screen } from './useScreen'
import { LoadingScreen } from './LoadingScreen'
import { setMusicTrack } from '../game/music'

// Écrans ouverts moins souvent : chargés à la demande
const AdminScreen = lazy(() => import('./AdminScreen').then((m) => ({ default: m.AdminScreen })))
const CertificatesScreen = lazy(() => import('./CertificatesScreen').then((m) => ({ default: m.CertificatesScreen })))
const DailyScreen = lazy(() => import('./DailyScreen').then((m) => ({ default: m.DailyScreen })))
const InfiniteScreen = lazy(() => import('./InfiniteScreen').then((m) => ({ default: m.InfiniteScreen })))
const ArenaScreen = lazy(() => import('./ArenaScreen').then((m) => ({ default: m.ArenaScreen })))
const DuelScreen = lazy(() => import('./DuelScreen').then((m) => ({ default: m.DuelScreen })))
const CreatorScreen = lazy(() => import('./CreatorScreen').then((m) => ({ default: m.CreatorScreen })))
const CollectionScreen = lazy(() => import('./CollectionScreen').then((m) => ({ default: m.CollectionScreen })))
const LabScreen = lazy(() => import('./LabScreen').then((m) => ({ default: m.LabScreen })))
const ShipScreen = lazy(() => import('./ShipScreen').then((m) => ({ default: m.ShipScreen })))
const OffersScreen = lazy(() => import('./OffersScreen').then((m) => ({ default: m.OffersScreen })))
const MapScreen = lazy(() => import('./MapScreen').then((m) => ({ default: m.MapScreen })))
const ReviewScreen = lazy(() => import('./ReviewScreen').then((m) => ({ default: m.ReviewScreen })))
const ClassScreen = lazy(() => import('./ClassScreen').then((m) => ({ default: m.ClassScreen })))

/** Teinte du ciel, celle de l'icône de l'écran à l'accueil. */
const TINTS: Partial<Record<Screen, string>> = {
  daily: '#FFD25E', arena: '#FF8A73', duel: '#FF8A73', creator: '#FF8FD0', collection: '#FF8FD0', lab: '#B6F36B', ship: '#5FD3FF', review: '#3FD9C0',
  profile: '#5FD3FF', certificates: '#FFD25E', community: '#FF8FD0', infinite: '#B9A6FF',
}

/** Navigation entre le menu principal, le jeu et les écrans du joueur. */
export function Hub() {
  const { screen, param, from } = useScreen()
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
  useEffect(() => setMusicTrack(screen === 'play' || screen === 'puzzle' || (screen === 'lab' && param) ? 'game' : 'menu'), [screen, param])

  if (screen === 'play') {
    return (
      <>
        <TutorialGame startAt={param ? { slug: param, review: from === 'review' } : undefined} />
        {loading && <LoadingScreen onDone={endLoading} />}
      </>
    )
  }
  if (screen === 'puzzle') return <PuzzleScreen key={param} code={param} from={from} />
  return (
    <>
      {screen !== 'admin' && <Sky tint={TINTS[screen]} horizon={screen === 'home'} />}
      <main className="hub-main">
      <Suspense fallback={<div className="screen-center"><span className="loader" role="img" aria-label={t('common.loading')} /></div>}>
      {screen === 'arena' && <ArenaScreen />}
      {screen === 'duel' && <DuelScreen key={param} code={param} />}
      {screen === 'creator' && <CreatorScreen param={param} />}
      {screen === 'collection' && <CollectionScreen key={param} code={param} />}
      {screen === 'lab' && <LabScreen code={param} />}
      {screen === 'ship' && <ShipScreen />}
      {screen === 'offers' && <OffersScreen />}
      {screen === 'class' && <ClassScreen key={param} code={param} />}
      {screen === 'map' && <MapScreen param={param} />}
      {screen === 'review' && <ReviewScreen />}
      {screen === 'infinite' && <InfiniteScreen />}
      {screen === 'daily' && <DailyScreen />}
      {screen === 'home' && <Home onAuth={setAuthMode} />}
      {screen === 'profile' && <ProfileScreen />}
      {screen === 'certificates' && <CertificatesScreen />}
      {screen === 'community' && <CommunityScreen />}
      {screen === 'admin' && user?.admin && <AdminScreen />}
      </Suspense>
      </main>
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
