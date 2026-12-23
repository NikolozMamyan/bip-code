import { useEffect, useState, useSyncExternalStore } from 'react'
import { useAuth } from '../auth/AuthContext'
import { AuthDialog, type AuthMode } from '../components/AuthDialog'
import { focusStart } from '../components/focus'
import { SaveAsk } from '../hub/SaveAsk'
import { useSaveAsk } from '../hub/useSaveAsk'
import { useTrans } from '../i18n/useTrans'
import { DesktopGame } from './DesktopGame'
import { MobileGame } from './MobileGame'
import { GameVoice } from './GameVoice'
import { useTutorial, type PuzzleSession, type StartAt } from './useTutorial'
import { BlockIntro } from './BlockIntro'
import { useBlockIntro } from './useBlockIntro'
import { WorldStory } from './WorldStory'
import { useWorldStory } from './useWorldStory'

const MOBILE_QUERY = '(max-width: 820px)'
const mobileMedia = window.matchMedia(MOBILE_QUERY)
const subscribe = (cb: () => void) => {
  mobileMedia.addEventListener('change', cb)
  return () => mobileMedia.removeEventListener('change', cb)
}
const useIsMobile = () => useSyncExternalStore(subscribe, () => mobileMedia.matches)

/** L'écran de jeu : une seule logique (useTutorial), deux mises en page (téléphone / ordinateur). */
export function TutorialGame({ session, startAt }: { session?: PuzzleSession; startAt?: StartAt }) {
  const { user } = useAuth()
  const { t } = useTrans()
  const g = useTutorial(session, startAt)
  const isMobile = useIsMobile()
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const [toast, setToast] = useState('')
  const intro = useBlockIntro(g.def)
  const { story, close: closeStory } = useWorldStory(g.worldInfo, g.status === 'ready' && !session && g.L === 0 && !g.stars[g.slug])
  const [help, setHelp] = useState(false)
  // Mission à écrire : le concept explique la ligne nouvelle, pas la présentation des blocs
  const introItems = g.written ? [] : help ? intro.items : intro.unseen
  // Entre deux missions seulement : jamais pendant qu'il construit son programme
  const save = useSaveAsk()
  const saveAsk = g.status === 'ready' && !story && !authMode && !g.busy && !g.run.outcome && !g.prog.length ? save.ask : null
  const showIntro = !saveAsk && g.status === 'ready' && !story && introItems.length > 0 && (help || (!g.busy && !g.run.outcome))
  const closeIntro = () => {
    intro.markSeen()
    setHelp(false)
  }

  // Nouvelle mission : le clavier et le lecteur d'écran repartent de son titre (sauf si une fenêtre les a déjà pris)
  useEffect(() => {
    if (g.status === 'ready' && !document.activeElement?.closest('dialog, [aria-modal="true"]')) focusStart()
  }, [g.status, g.slug, g.levelVersion])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 5000)
    return () => clearTimeout(id)
  }, [toast])

  if (g.status === 'error') {
    return (
      <div className="screen-center ui-empty">
        <p role="alert">{t('game.loadError')}</p>
        <button className="hov btn-primary" onClick={g.retryLoad}>{t('common.retry')}</button>
      </div>
    )
  }
  if (g.status === 'loading') {
    return <div className="screen-center"><span className="loader" role="img" aria-label={t('common.loading')} /></div>
  }

  const Layout = isMobile ? MobileGame : DesktopGame
  return (
    <>
      <Layout g={g} guest={!!user?.guest} onAuth={setAuthMode} onHelp={() => setHelp(true)} />
      <GameVoice g={g} />
      {story && <WorldStory world={story} onClose={closeStory} />}
      {showIntro && <BlockIntro key={g.slug} items={introItems} onClose={closeIntro} />}
      {saveAsk && <SaveAsk ask={saveAsk} onClose={save.close} onRegister={() => setAuthMode('register')} />}
      {authMode && (
        <AuthDialog mode={authMode} onClose={() => setAuthMode(null)} onMerged={(n) => setToast(t('game.merged', { count: n }))} />
      )}
      {toast && <div className="toast pop" role="status">{toast}</div>}
    </>
  )
}
