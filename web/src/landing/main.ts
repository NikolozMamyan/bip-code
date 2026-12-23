import './landing.css'

// Le texte de la page n'attend rien : la mesure d'audience et le mini-jeu se chargent à part
const root = document.querySelector<HTMLElement>('[data-game]')

void import('../analytics').then(({ captureAttribution, trackVisit }) => {
  captureAttribution(`page-${root?.dataset.game ?? 'legal'}`)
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

// Confidentialité : refuser ou accepter de nouveau la mesure d'audience
const measure = document.querySelector<HTMLButtonElement>('[data-measure]')
if (measure) {
  void import('../analytics').then(({ isMeasured, setMeasured }) => {
    const show = () => { measure.textContent = isMeasured() ? 'Ne plus compter mes visites' : 'Compter de nouveau mes visites' }
    show()
    measure.hidden = false
    measure.addEventListener('click', () => {
      const ok = setMeasured(!isMeasured())
      show()
      document.querySelector('[data-measure-state]')!.textContent = !ok ? 'Ton navigateur bloque ce réglage : rien n\'a changé.'
        : isMeasured() ? 'Tes visites sont de nouveau comptées sur ce navigateur.' : 'C\'est noté : tes visites ne sont plus comptées sur ce navigateur.'
    })
  })
}

document.querySelector('[data-print]')?.addEventListener('click', () => window.print())
