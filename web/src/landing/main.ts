import './landing.css'

// Le texte de la page n'attend rien : la mesure d'audience et le mini-jeu se chargent à part
const root = document.querySelector<HTMLElement>('[data-game]')

void import('../analytics').then(({ captureAttribution, trackVisit }) => {
  captureAttribution(`page-${root?.dataset.game ?? ''}`)
  trackVisit(null)
})
if (root) void import('./game').then(({ mountGame }) => mountGame(root))

// « Jouer » lance la partie directement, sans repasser par l'écran d'accueil (voir Welcome.tsx)
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('a[data-play]')) return
  try {
    sessionStorage.setItem('bipcode.play', '1')
  } catch {
    // stockage indisponible : l'écran d'accueil s'affiche
  }
})

document.querySelector('[data-print]')?.addEventListener('click', () => window.print())
