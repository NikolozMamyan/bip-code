import { useEffect, useRef } from 'react'
import { useTrans } from '../i18n/useTrans'
import { describeChange } from './program'
import type { Tutorial } from './useTutorial'

/**
 * Ce que le lecteur d'écran annonce pendant la partie : chaque changement du programme, puis chaque pas de Bip
 * en « pas à pas », à un point d'arrêt ou après un échec. Une exécution continue reste silencieuse jusqu'à son résultat.
 */
export function GameVoice({ g }: { g: Tutorial }) {
  const { t, tm } = useTrans()
  const ref = useRef<HTMLDivElement>(null)
  const seen = useRef({ slug: g.slug, prog: g.prog })
  const { frame, run, slug, prog } = g

  useEffect(() => {
    const old = seen.current
    seen.current = { slug, prog }
    const at = document.activeElement
    // En Python, le texte tapé est déjà lu par le champ
    if (old.slug !== slug || old.prog === prog || at instanceof HTMLTextAreaElement) return
    const change = describeChange(old.prog, prog, at?.closest<HTMLElement>('[data-id]')?.dataset.id)
    if (change && ref.current) ref.current.textContent = tm(change)
  }, [slug, prog, tm])

  const bip = frame && t('board.bipAt', { x: frame.x + 1, y: frame.y + 1, dir: t(`board.dir.${frame.dir}`) })
  const heard = !bip || run.running || run.outcome === 'win' ? '' : run.outcome ? bip : `${tm(g.say)}. ${bip}`
  useEffect(() => {
    if (heard && ref.current) ref.current.textContent = heard
  }, [heard, run.fi])

  return <div className="sr-only" role="status" ref={ref} />
}

/** Premier arrêt du clavier dans le jeu : saute l'en-tête et la mission pour aller aux blocs. */
export function SkipToBlocks() {
  const { t } = useTrans()
  return <button className="skip-link" onClick={() => document.querySelector<HTMLElement>('[data-block], .m-tab.on')?.focus()}>{t('ui.skipToBlocks')}</button>
}
