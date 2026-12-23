import { useState, type CSSProperties } from 'react'
import type { ShipItem, WorldInfo } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { LockIcon } from '../components/Icons'
import { WorldArt } from '../components/WorldArt'
import { play } from '../game/sfx'
import { resumePoint, trackOpen } from '../game/tracks'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'
import { ShipFigure } from './ShipFigure'
import { ShipShop } from './ShipShop'
import { Icon, Tabs } from './ui'
import { useProfile } from './useProfile'
import { goTo } from './useScreen'
import { useDressShip, useShip, type MyShip } from './useShip'
import { useTab } from './useTab'

type TabId = 'repair' | 'skin' | 'trail' | 'shop'

/** Atelier du vaisseau : chaque monde terminé répare une pièce et offre un skin ; tout s'essaie. */
export function ShipScreen() {
  const { t } = useTrans()
  const { user } = useAuth()
  const ship = useShip()
  const dress = useDressShip()
  const [tab, setTab] = useTab<TabId>('ship', 'repair')
  const [picked, setPicked] = useState<string | null>(null)
  // Skin ou traînée verrouillé, à l'essai : montré sur le vaisseau, pas enregistré
  const [trying, setTrying] = useState<ShipItem | null>(null)
  const [stunt, setStunt] = useState(0)
  const { worlds, fixed, adv, query } = ship
  const at = resumePoint(adv.tracks, adv.allLevels, adv.stars)
  // Au départ : la prochaine pièce à réparer
  const world = worlds.find((w) => w.id === picked) ?? worlds.find((w) => w.id === at.track)
  const items = query.data?.items ?? []
  const shown = { skin: ship.skin, trail: ship.trail, ...(trying && { [trying.slot]: trying.id }) }
  const colors = Object.fromEntries(worlds.map((w) => [w.part, w.color]))
  const next = () => goTo('play', adv.allLevels[at.track]?.[at.index]?.slug)

  function choose(i: ShipItem) {
    play(i.unlocked ? 'select' : 'locked')
    setStunt((n) => n + 1)
    setTrying(i.unlocked ? null : i)
    if (i.unlocked && i.id !== ship[i.slot]) dress.mutate({ [i.slot]: i.id })
  }
  function pick(w: WorldInfo | undefined) {
    if (!w) return
    play(fixed.includes(w.part) ? 'star' : 'tap')
    setPicked(w.id)
  }
  function open(id: TabId) {
    setTrying(null)
    setTab(id)
  }

  return (
    <div className="hub ship">
      <HubTop title={t('ship.title')} info={t('ship.info')} />
      <div className="hub-scroll">
        {(query.isError || adv.isError) && <p className="form-error">{query.error?.message ?? t('game.loadError')} <button className="link-btn" onClick={() => { query.refetch(); adv.refetch() }}>{t('common.retry')}</button></p>}
        {!ship.on && !query.isError && !adv.isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {ship.on && (
          <>
            <section className="dock" style={{ '--c': (tab === 'repair' && world?.color) || '#5FD3FF' } as CSSProperties}>
              <i className="dock-stars" /><i className="dock-stars near" />
              <span className="dock-planet" key={world?.id} aria-hidden="true">{world && <WorldArt id={world.id} live />}</span>
              <div className="dock-ship" key={stunt} data-stunt={stunt > 0 || undefined}>
                <ShipFigure {...shown} avatar={user?.avatar} fixed={fixed} ghosts={tab === 'repair'} hot={tab === 'repair' ? world?.part : undefined} colors={colors} live
                  onPart={tab === 'repair' ? (part) => pick(worlds.find((w) => w.part === part)) : undefined} />
              </div>
              <p className="dock-state">{trying ? <><Icon name="eye" size={16} />{t('ship.trying')} : {trying.name}</> : <><Icon name="ship" size={16} />{fixed.length === worlds.length ? t('ship.allFixed') : t('ship.fixed', { n: fixed.length, total: worlds.length })}</>}</p>
            </section>
            <Tabs value={tab} onChange={open} tabs={[{ id: 'repair', icon: 'reactor', label: t('ship.tabs.repair') }, { id: 'skin', icon: 'look', label: t('ship.tabs.skin') }, { id: 'trail', icon: 'spark', label: t('ship.tabs.trail') }, { id: 'shop', icon: 'crystal', label: t('ship.tabs.shop') }]} />
            {tab === 'repair' && world && (
              <>
                <div className="dock-parts" role="group" aria-label={t('ship.parts')}>
                  {worlds.map((w) => (
                    <button key={w.id} className={`tap dock-part${fixed.includes(w.part) ? ' done' : ''}${w.id === world.id ? ' on' : ''}`} style={{ '--c': w.color } as CSSProperties} aria-pressed={w.id === world.id} aria-label={`${w.partName} : ${t(fixed.includes(w.part) ? 'map.repaired' : 'map.missing')}`} title={w.partName} onClick={() => pick(w)}>
                      <Icon name={w.part} size={22} />
                    </button>
                  ))}
                </div>
                <PartCard key={world.id} world={world} ship={ship} gift={items.find((i) => i.unlock?.world === world.id)} avatar={user?.avatar} current={worlds.find((w) => w.id === at.track)} onGo={next} />
              </>
            )}
            {tab === 'shop' && <ShipShop ship={ship} trying={trying} avatar={user?.avatar} onTry={choose} onBought={(i) => { setTrying(null); setStunt((n) => n + 1); dress.mutate({ [i.slot]: i.id }) }} />}
            {(tab === 'skin' || tab === 'trail') && (
              <div className="dock-items">
                {items.filter((i) => i.slot === tab && (i.unlocked || !i.unlock?.crystals)).map((i) => (
                  <button key={i.id} className={`tap dock-item k-${i.slot}${ship[i.slot] === i.id ? ' on' : ''}${i.unlocked ? '' : ' locked'}${trying?.id === i.id ? ' trying' : ''}`} aria-pressed={shown[i.slot] === i.id} onClick={() => choose(i)}>
                    <span className="dock-item-art"><ShipFigure skin={tab === 'skin' ? i.id : ship.skin} trail={tab === 'trail' ? i.id : ship.trail} avatar={tab === 'trail' ? null : user?.avatar} fixed={['reactor']} /></span>
                    <b>{i.name}</b>
                    <Unlock item={i} worn={ship[i.slot] === i.id} worlds={worlds} />
                  </button>
                ))}
              </div>
            )}
            {dress.isError && <p className="form-error" role="alert">{dress.error.message}</p>}
          </>
        )}
      </div>
    </div>
  )
}

/** Sous un skin : équipé, ou ce qu'il faut faire pour l'avoir. */
function Unlock({ item, worn, worlds }: { item: ShipItem; worn: boolean; worlds: WorldInfo[] }) {
  const { t } = useTrans()
  const { data: profile } = useProfile()
  const u = item.unlock
  if (item.unlocked || !u) return worn ? <small className="ok"><Icon name="check" size={14} />{t('ship.worn')}</small> : null
  const goal = u.badge ? profile?.badges.find((b) => b.id === u.badge)?.progress : undefined
  const world = worlds.find((w) => w.id === u.world)
  return (
    <small>
      <LockIcon size={12} />
      {world ? t('ship.byWorld', { world: world.name }) : u.badge ? t('ship.byBadge', { name: t(`badges.${u.badge}.name`) }) : t('ship.byLevel', { n: u.level ?? 1 })}
      {!world && goal && goal.target > 1 && ` ${goal.current}/${goal.target}`}
    </small>
  )
}

/** Une pièce : le monde qui la répare, ce qu'il reste à faire, le skin offert avec, et le bouton pour y aller. */
function PartCard({ world: w, ship, gift, avatar, current, onGo }: { world: WorldInfo; ship: MyShip; gift?: ShipItem; avatar?: string; current?: WorldInfo; onGo: () => void }) {
  const { t } = useTrans()
  const { adv } = ship
  const levels = adv.allLevels[w.id] ?? []
  const done = levels.filter((l) => adv.stars[l.slug]).length
  const fixed = ship.fixed.includes(w.part)
  const open = trackOpen(adv.allLevels, adv.stars, w.id)
  return (
    <section className="part-card" style={{ '--c': w.color } as CSSProperties} aria-live="polite">
      <span className={`part-ico${fixed ? ' done' : ''}`}><Icon name={w.part} size={30} /></span>
      <div className="part-text">
        <h2>{w.partName}</h2>
        <p>{t(fixed ? 'ship.fixedIn' : 'ship.fixIn', { world: w.name })}</p>
      </div>
      {!fixed && <div className="part-bar" role="img" aria-label={t('map.progress', { done, total: levels.length })}><i><u style={{ width: `${(done / Math.max(1, levels.length)) * 100}%` }} /></i><b>{done}/{levels.length}</b></div>}
      {gift && (
        <div className={`part-gift${gift.unlocked ? ' done' : ''}`}>
          <span><ShipFigure skin={gift.id} avatar={avatar} fixed={['reactor']} /></span>
          <p><small>{t('ship.gift')}</small><b>{gift.name}</b></p>
          {gift.unlocked ? <Icon name="check" /> : <LockIcon size={18} />}
        </div>
      )}
      {!fixed && !open && current && <p className="part-wait"><LockIcon size={14} /> {t('ship.after', { world: current.name })}</p>}
      {!fixed && <button className="hov btn-primary ui-wide" onClick={onGo}><Icon name="play" size={20} />{open || !current ? t('ship.go') : t('ship.goWorld', { world: current.name })}</button>}
    </section>
  )
}
