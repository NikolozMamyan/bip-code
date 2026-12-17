import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { LockIcon } from '../components/Icons'
import { useReturnFocus } from '../components/focus'
import { WorldArt } from '../components/WorldArt'
import { IconButton } from '../hub/ui'
import { goTo } from '../hub/useScreen'
import { useTrans } from '../i18n/useTrans'
import { MissionRoute } from './MissionRoute'
import { play } from './sfx'
import type { Tutorial } from './useTutorial'
import { WorldHero } from './WorldHero'

/** Carte des missions : on choisit un monde en haut, puis une mission sur sa route. */
export function LevelPicker({ g, onClose }: { g: Tutorial; onClose: () => void }) {
  const { t } = useTrans()
  const ref = useRef<HTMLDialogElement>(null)
  useReturnFocus()
  const [track, setTrack] = useState(g.track)
  const world = g.worlds.find((w) => w.id === track)
  const levels = g.allLevels[track] ?? []

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    d?.querySelector<HTMLElement>('.route-node.on')?.scrollIntoView({ block: 'nearest' })
  }, [])
  useEffect(() => {
    const strip = ref.current?.querySelector<HTMLElement>('.pick-worlds')
    const on = strip?.querySelector<HTMLElement>('.on')
    if (strip && on) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.clientWidth) / 2
  }, [track])

  return (
    <dialog ref={ref} className="picker" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-labelledby="picker-title" style={{ '--c': world?.color } as CSSProperties}>
      <div className="picker-card">
        <div className="picker-head">
          <h2 id="picker-title">{t('picker.title')}</h2>
          <IconButton icon="galaxy" label={t('map.title')} onClick={() => goTo('map')} />
          <IconButton icon="close" label={t('common.close')} onClick={onClose} />
        </div>
        <nav className="pick-worlds" aria-label={t('map.title')}>
          {g.worlds.map((w) => {
            const open = g.isOpen(w.id, 0)
            return (
              <button key={w.id} className={`tap pick-world${w.id === track ? ' on' : ''}${open ? '' : ' locked'}`} style={{ '--c': w.color } as CSSProperties} aria-current={w.id === track} onClick={() => { play('select'); setTrack(w.id) }}>
                <WorldArt id={w.id} size={54} />
                {!open && <span className="pick-lock"><LockIcon size={13} color="#E6E2FF" /></span>}
                <span>{w.name}</span>
              </button>
            )
          })}
        </nav>
        {world && (
          <div className="picker-body" key={track}>
            <WorldHero world={world} open={g.isOpen(track, 0)} got={levels.reduce((n, l) => n + (g.stars[l.slug] ?? 0), 0)} max={levels.length * 3} titleId="picker-world" />
            <MissionRoute levels={levels} stars={g.stars} isOpen={(i) => g.isOpen(track, i)} current={track === g.track ? g.L : -1} onPick={(i) => { g.goLevel(i, track); onClose() }} />
          </div>
        )}
      </div>
    </dialog>
  )
}
