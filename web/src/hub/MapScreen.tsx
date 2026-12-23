import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { WorldInfo } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Galaxy } from '../components/Galaxy'
import { LockIcon, Star } from '../components/Icons'
import { WorldArt } from '../components/WorldArt'
import { MissionRoute } from '../game/MissionRoute'
import { findsOpen, levelOpen, resumePoint, trackDone, trackOpen } from '../game/tracks'
import { useAdventure } from '../game/useAdventure'
import { WorldHero } from '../game/WorldHero'
import { WorldStory } from '../game/WorldStory'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { Icon, IconButton } from './ui'
import { useMedia } from './useMedia'
import { ShipFigure } from './ShipFigure'
import { useProfile } from './useProfile'
import { useShip } from './useShip'
import { goTo } from './useScreen'

/** Place des mondes : la route serpente, de haut en bas sur téléphone, de gauche à droite sur grand écran (en %). */
const TALL = [50, 76, 50, 24]
const WIDE = [67, 31, 59, 27, 66, 33, 61]
/** Place d'un monde le long de la route (px) : hauteur sur téléphone, largeur minimale sur grand écran. */
const STEP = 196
const STEP_WIDE = 168

interface Place extends WorldInfo {
  open: boolean
  complete: boolean
  done: number
  total: number
  got: number
}

/** Carte de la galaxie : un monde par planète, sur la route de Bip. `param` : monde ouvert (#map/zenith). */
export function MapScreen({ param }: { param: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const adv = useAdventure()
  const ship = useShip()
  const here = useRef<HTMLLIElement>(null)
  const ready = adv.loaded && !!adv.progress
  const places: Place[] = (ready ? adv.config?.worlds ?? [] : []).map((w) => {
    const levels = adv.allLevels[w.id] ?? []
    return {
      ...w,
      open: trackOpen(adv.allLevels, adv.stars, w.id),
      complete: trackDone(levels, adv.stars),
      done: levels.filter((l) => adv.stars[l.slug]).length,
      total: levels.length,
      got: levels.reduce((n, l) => n + (adv.stars[l.slug] ?? 0), 0),
    }
  })
  const at = resumePoint(adv.tracks, adv.allLevels, adv.stars).track
  const wide = useMedia('(min-width: 900px)')
  const spot = (i: number) => {
    const along = ((i + 0.5) / places.length) * 100
    return wide ? { x: along, y: WIDE[i % WIDE.length] } : { x: TALL[i % TALL.length], y: ((i + 0.42) / places.length) * 100 }
  }
  const shown = places.find((p) => p.id === param)
  const close = useCallback(() => goTo('map', '', true), [])

  // Avant l'affichage : la carte apparaît déjà centrée
  useLayoutEffect(() => { if (ready) here.current?.scrollIntoView({ block: 'center', inline: 'center' }) }, [ready])

  return (
    <div className="hub map">
      <Galaxy />
      <HubTop title={t('map.title')} info={t('map.info')} />
      <div className="hub-scroll">
        {adv.isError && <p className="form-error">{t('game.loadError')} <button className="link-btn" onClick={adv.refetch}>{t('common.retry')}</button></p>}
        {!ready && !adv.isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {ready && (
          <>
            <section className="map-ship" aria-label={t('map.ship')}>
              <b><Icon name="ship" size={20} />{t('map.ship')} <span>{places.filter((p) => p.complete).length}/{places.length}</span></b>
              <ul>
                {places.map((p) => (
                  <li key={p.id} className={p.complete ? 'on' : ''} style={{ '--c': p.color } as CSSProperties} title={p.partName}>
                    <Icon name={p.part} size={20} />
                    <span className="sr-only">{p.partName} : {t(p.complete ? 'map.repaired' : 'map.missing')}</span>
                  </li>
                ))}
              </ul>
              {ship.on && <button className="tap map-ship-go" onClick={() => goTo('ship')} aria-label={t('ship.open', { n: ship.fixed.length, total: places.length })}><Icon name="steps" size={20} /></button>}
            </section>
            <div className="map-road" style={wide ? { minWidth: places.length * STEP_WIDE } : { height: places.length * STEP }}>
              <svg className="map-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {places.slice(1).map((p, k) => {
                  const [a, b] = [spot(k), spot(k + 1)]
                  const bend = wide ? `${(a.x + b.x) / 2} ${a.y} ${(a.x + b.x) / 2} ${b.y}` : `${a.x} ${(a.y + b.y) / 2} ${b.x} ${(a.y + b.y) / 2}`
                  return <path key={p.id} className={p.id === at ? 'on here' : p.open ? 'on' : ''} style={{ '--c': p.color } as CSSProperties} d={`M${a.x} ${a.y} C${bend} ${b.x} ${b.y}`} />
                })}
              </svg>
              <ol>
                {places.map((p, i) => (
                  <li key={p.id} ref={p.id === at ? here : undefined} className="map-stop" style={{ left: `${spot(i).x}%`, top: `${spot(i).y}%`, '--c': p.color, '--i': i } as CSSProperties}>
                    <button className={`tap map-world${p.open ? '' : ' locked'}${p.id === at ? ' here' : ''}`} onClick={() => goTo('map', p.id)}>
                      <span className="map-globe">
                        <WorldArt id={p.id} live={p.id === at} />
                        {!p.open && <span className="map-lock"><LockIcon size={22} color="#E6E2FF" /></span>}
                        {p.complete && <span className="map-fixed"><Icon name={p.part} size={18} /></span>}
                        {p.id === at && (ship.on
                          ? <ShipFigure skin={ship.skin} trail={ship.trail} avatar={user?.avatar} fixed={ship.fixed} live className="map-my-ship" />
                          : <BipAvatar avatar={user?.avatar ?? 'lime'} size={50} className="map-bip" />)}
                      </span>
                      <b>{p.name}</b>
                      <span className="sr-only">. {p.open ? t('map.progress', { done: p.done, total: p.total }) : t('picker.locked')}</span>
                      {p.open && <small aria-hidden="true"><i className="map-bar"><u style={{ width: `${(p.done / Math.max(1, p.total)) * 100}%` }} /></i><Star on size={14} />{p.got}/{p.total * 3}</small>}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </div>
      {shown && <WorldSheet key={shown.id} world={shown} adv={adv} onClose={close} />}
    </div>
  )
}

/** Fiche d'un monde : ce qu'on y apprend, ce qu'on y gagne, et ses missions. */
function WorldSheet({ world: w, adv, onClose }: { world: Place; adv: ReturnType<typeof useAdventure>; onClose: () => void }) {
  const { t } = useTrans()
  const { data: profile } = useProfile()
  const ref = useRef<HTMLDialogElement>(null)
  const [telling, setTelling] = useState(false)
  const levels = adv.allLevels[w.id] ?? []
  const slugs = new Set(levels.map((l) => l.slug))
  const skills = profile?.badges.filter((b) => b.certificate?.levels.some((l) => slugs.has(l.slug))) ?? []
  const todo = Math.max(0, levels.findIndex((l) => !adv.stars[l.slug]))
  const start = (i: number) => goTo('play', levels[i].slug)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    d?.querySelector<HTMLElement>('.btn-primary')?.focus({ preventScroll: true })
  }, [])

  return (
    <dialog ref={ref} className="picker" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-labelledby="map-world" style={{ '--c': w.color } as CSSProperties}>
      <div className="picker-card">
        <div className="picker-body">
          <WorldHero world={w} open={w.open} got={w.got} max={w.total * 3} titleId="map-world">
            {w.open && !!w.story?.length && <IconButton icon="book" label={t('story.replay')} onClick={() => setTelling(true)} />}
            <IconButton icon="close" label={t('common.close')} onClick={onClose} />
          </WorldHero>
          <dl className="map-facts">
            <div><dt>{t('map.missions')}</dt><dd>{w.done}/{w.total}</dd></div>
            <div><dt>{t('map.difficulty')}</dt><dd><span className="ui-dots" role="img" aria-label={`${w.difficulty}/5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= w.difficulty ? 'on' : ''} />)}</span></dd></div>
            <div className={w.complete ? 'ok' : ''}><dt>{t(w.complete ? 'story.repaired' : 'map.reward')}</dt><dd><Icon name={w.part} size={18} />{w.partName}</dd></div>
          </dl>
          {skills.length > 0 && (
            <ul className="map-skills" aria-label={t('map.skills')}>
              {skills.map((b) => <li key={b.id} className={b.earned ? 'on' : ''}><BadgeMedal id={b.id} earned={b.earned} size={34} />{t(`badges.${b.id}.name`)}</li>)}
            </ul>
          )}
          {w.open && <button className="hov btn-primary ui-wide" onClick={() => start(todo)}><Icon name="play" size={20} />{t(!w.done ? 'hub.play' : w.complete ? 'overlay.replay' : 'hub.continue')}</button>}
          {w.open && !!w.finds?.length && (
            <details className="ui-fold map-finds">
              <summary><b>{t('story.finds')}</b><i className="mode-dot">{findsOpen(w.done, w.total)}/{w.finds.length}</i></summary>
              <ol>{w.finds.map((f, k) => <li key={f}>{k < findsOpen(w.done, w.total) ? f : <span>{t('story.findLocked', { count: Math.ceil((w.total * (k + 1)) / 3) - w.done })}</span>}</li>)}</ol>
            </details>
          )}
          <MissionRoute levels={levels} stars={adv.stars} isOpen={(i) => levelOpen(adv.allLevels, adv.stars, w.id, i)} current={w.open && !w.complete ? todo : -1} onPick={start} />
        </div>
      </div>
      {telling && <WorldStory world={w} onClose={() => setTelling(false)} />}
    </dialog>
  )
}
