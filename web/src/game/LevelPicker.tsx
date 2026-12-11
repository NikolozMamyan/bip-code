import { useEffect, useRef, type CSSProperties } from 'react'
import { LockIcon, Stars } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { TRACKS } from './tracks'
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
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C9C4EE" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="picker-body">
          {TRACKS.map((tr) => {
            const levels = g.allLevels[tr] ?? []
            const got = levels.reduce((n, l) => n + (g.stars[l.slug] ?? 0), 0)
            const open = g.isOpen(tr, 0)
            return (
              <section key={tr} className={`pick-track${open ? '' : ' locked'}`}>
                <div className="pick-track-head">
                  <div>
                    <span className="pick-track-name">{t(`tracks.${tr}.name`)}</span>
                    <span className="pick-track-tag">{open ? t(`tracks.${tr}.tag`) : t(`tracks.${tr}.locked`)}</span>
                  </div>
                  <span className="pick-track-stars">
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" fill="#FFD25E" /></svg>
                    {got}/{levels.length * 3}
                  </span>
                </div>
                <div className="pick-grid">
                  {levels.map((l, i) => {
                    const ok = g.isOpen(tr, i)
                    const on = tr === g.track && i === g.L
                    const s = g.stars[l.slug] ?? 0
                    return (
                      <button
                        key={l.slug}
                        className={`tap pick-lvl${on ? ' on' : ''}${s ? ' done' : ''}`}
                        disabled={!ok}
                        onClick={() => { g.goLevel(i, tr); onClose() }}
                        aria-current={on ? 'step' : undefined}
                        style={{ '--lvl-color': l.content.color } as CSSProperties}
                      >
                        <span className="pick-num">{ok ? Number(l.content.num) : <LockIcon size={16} />}</span>
                        <span className="pick-name">{ok ? l.content.name : t('picker.locked')}</span>
                        <span className="pick-concept">{l.content.concept}</span>
                        <span className="pick-stars"><Stars count={s} size={13} /></span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </dialog>
  )
}
