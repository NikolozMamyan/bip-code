import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { WorldInfo } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { LockIcon, Star } from '../components/Icons'
import { MissionGrid } from '../game/MissionGrid'
import { levelOpen, resumePoint, trackDone, trackOpen } from '../game/tracks'
import { useAdventure } from '../game/useAdventure'
import { WorldStory } from '../game/WorldStory'
import { useTrans } from '../i18n/useTrans'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { Icon, IconButton } from './ui'
import { useProfile } from './useProfile'
import { goTo } from './useScreen'

/** Position des mondes sur la carte, en % de la largeur : la route serpente. */
const LANES = [50, 76, 50, 24]
const lane = (i: number) => LANES[i % LANES.length]
/** Hauteur d'une étape et du centre de sa planète (px). */
const STEP = 168
const MIDDLE = 52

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
  const shown = places.find((p) => p.id === param)
  const close = useCallback(() => goTo('map', '', true), [])

  useEffect(() => { if (ready) here.current?.scrollIntoView({ block: 'center' }) }, [ready])

  return (
    <div className="hub map">
      <HubTop title={t('map.title')} info={t('map.info')} />
      <div className="hub-scroll">
        {adv.isError && <p className="form-error">{t('game.loadError')} <button className="link-btn" onClick={adv.refetch}>{t('common.retry')}</button></p>}
        {!ready && !adv.isError && <span className="loader" aria-label={t('common.loading')} />}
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
            </section>
            <div className="map-road" style={{ height: places.length * STEP }}>
              <svg className="map-line" viewBox={`0 0 100 ${places.length * STEP}`} preserveAspectRatio="none" aria-hidden="true">
                {places.slice(1).map((p, k) => {
                  const y = k * STEP + MIDDLE
                  return <path key={p.id} className={p.open ? 'on' : ''} d={`M${lane(k)} ${y} C${lane(k)} ${y + STEP / 2} ${lane(k + 1)} ${y + STEP / 2} ${lane(k + 1)} ${y + STEP}`} />
                })}
              </svg>
              <ol>
                {places.map((p, i) => (
                  <li key={p.id} ref={p.id === at ? here : undefined} className="map-stop" style={{ left: `${lane(i)}%`, top: i * STEP, '--c': p.color, '--p': `${(p.done / Math.max(1, p.total)) * 360}deg` } as CSSProperties}>
                    <button className={`tap map-world${p.open ? '' : ' locked'}`} onClick={() => goTo('map', p.id)} aria-label={`${p.name}. ${p.open ? t('map.progress', { done: p.done, total: p.total }) : t('picker.locked')}`}>
                      <span className="map-ring"><span className={`map-planet k${i % 4}`} style={{ animationDelay: `${i * -1.3}s` }}>{!p.open && <LockIcon size={24} color="#E6E2FF" />}</span></span>
                      {p.id === at && <BipAvatar avatar={user?.avatar ?? 'lime'} size={44} className="map-bip" />}
                      <b>{p.name}</b>
                      <small>{p.open ? <><Star on size={13} /> {p.got}/{p.total * 3}</> : t('picker.locked')}</small>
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
    d?.querySelector<HTMLElement>('.btn-primary')?.focus()
  }, [])

  return (
    <dialog ref={ref} className="picker" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} aria-labelledby="map-world" style={{ '--c': w.color } as CSSProperties}>
      <div className="picker-card">
        <div className="picker-head">
          <span className="map-planet mini" aria-hidden="true" />
          <h2 id="map-world">{w.name}</h2>
          {w.open && !!w.story?.length && <IconButton icon="book" label={t('story.replay')} onClick={() => setTelling(true)} />}
          <IconButton icon="close" label={t('common.close')} onClick={onClose} />
        </div>
        <div className="picker-body">
          <p className="map-tag">{w.open ? w.tag : <><LockIcon size={15} /> {w.locked}</>}</p>
          <dl className="map-facts">
            <div><dt>{t('map.missions')}</dt><dd>{w.done}/{w.total}</dd></div>
            <div><dt>{t('map.stars')}</dt><dd>{w.got}/{w.total * 3}</dd></div>
            <div><dt>{t('map.difficulty')}</dt><dd><span className="ui-dots" role="img" aria-label={`${w.difficulty}/5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= w.difficulty ? 'on' : ''} />)}</span></dd></div>
            <div className={w.complete ? 'ok' : ''}><dt>{t(w.complete ? 'story.repaired' : 'map.reward')}</dt><dd><Icon name={w.part} size={18} />{w.partName}</dd></div>
          </dl>
          {skills.length > 0 && (
            <ul className="map-skills" aria-label={t('map.skills')}>
              {skills.map((b) => <li key={b.id} className={b.earned ? 'on' : ''}><BadgeMedal id={b.id} earned={b.earned} size={34} />{t(`badges.${b.id}.name`)}</li>)}
            </ul>
          )}
          {w.open && <button className="hov btn-primary ui-wide" onClick={() => start(todo)}><Icon name="play" size={20} />{t(!w.done ? 'hub.play' : w.complete ? 'overlay.replay' : 'hub.continue')}</button>}
          <MissionGrid levels={levels} stars={adv.stars} isOpen={(i) => levelOpen(adv.allLevels, adv.stars, w.id, i)} current={w.open && !w.complete ? todo : -1} onPick={start} />
        </div>
      </div>
      {telling && <WorldStory world={w} onClose={() => setTelling(false)} />}
    </dialog>
  )
}
