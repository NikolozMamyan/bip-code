/**
 * Fait apparaître `el` dans son conteneur défilant le plus proche, sans jamais faire défiler la page
 * (scrollIntoView déplace aussi la fenêtre, ce qui faisait « sauter » l'écran pendant l'exécution).
 */
export function revealInScroller(el: Element | null | undefined) {
  if (!el) return
  let p = el.parentElement
  while (p && !(p.scrollHeight > p.clientHeight && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement
  if (!p || p === document.documentElement || p === document.body) return
  const r = el.getBoundingClientRect()
  const pr = p.getBoundingClientRect()
  if (r.top < pr.top) p.scrollBy({ top: r.top - pr.top - 8, behavior: 'smooth' })
  else if (r.bottom > pr.bottom) p.scrollBy({ top: r.bottom - pr.bottom + 8, behavior: 'smooth' })
}
