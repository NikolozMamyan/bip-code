import { useEffect, useRef } from 'react'
import { IconButton } from '../hub/ui'
import { goTo } from '../hub/useScreen'
import { useTrans } from '../i18n/useTrans'
import { MissionGrid } from './MissionGrid'
import type { Tutorial } from './useTutorial'

/** Carte des mondes : tous les parcours et leurs niveaux, avec étoiles et verrous. */
export function LevelPicker({ g, onClose }: { g: Tutorial; onClose: () => void }) {
  const { t } = useTrans()
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    d?.querySelector<HTMLElement>('.pick-lvl.on')?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <dialog ref={ref} className="picker" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-labelledby="picker-title">
      <div className="picker-card">
        <div className="picker-head">
          <h2 id="picker-title">{t('picker.title')}</h2>
          <IconButton icon="galaxy" label={t('map.title')} onClick={() => goTo('map')} />
          <IconButton icon="close" label={t('common.close')} onClick={onClose} />
        </div>
        <div className="picker-body">
          {g.worlds.map((w) => {
            const tr = w.id
            const levels = g.allLevels[tr] ?? []
            const got = levels.reduce((n, l) => n + (g.stars[l.slug] ?? 0), 0)
            const open = g.isOpen(tr, 0)
            return (
              <section key={tr} className={`pick-track${open ? '' : ' locked'}`}>
                <div className="pick-track-head">
                  <div>
                    <span className="pick-track-name">{w.name}</span>
                    <span className="pick-track-tag">{open ? w.tag : w.locked}</span>
                  </div>
                  <span className="pick-track-stars">
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" fill="#FFD25E" /></svg>
                    {got}/{levels.length * 3}
                  </span>
                </div>
                <MissionGrid levels={levels} stars={g.stars} isOpen={(i) => g.isOpen(tr, i)} current={tr === g.track ? g.L : -1} onPick={(i) => { g.goLevel(i, tr); onClose() }} />
              </section>
            )
          })}
        </div>
      </div>
    </dialog>
  )
}
