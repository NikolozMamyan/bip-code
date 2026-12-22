import { useState, type CSSProperties } from 'react'
import type { Badge, Profile } from '../api/types'
import { LockIcon } from '../components/Icons'
import { play } from '../game/sfx'
import { useTrans } from '../i18n/useTrans'
import { avatarColor, COSTUMES, lookId, lookOf } from './avatars'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { HomeBip } from './HomeBip'
import { moveOf } from './skinMoves'

/** Cabine d'essayage : Bip en grand, tout s'essaie ; ce qui est débloqué est porté aussitôt. */
export function FittingRoom({ profile, worn, onWear, onBadge }: { profile?: Profile; worn: string; onWear: (id: string) => void; onBadge: (b: Badge) => void }) {
  const { t } = useTrans()
  // Costume verrouillé à l'essai ; sinon on montre celui qui est porté
  const [trying, setTrying] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const shown = trying ?? worn
  const { skin } = lookOf(shown)
  const tints = Object.keys(COSTUMES[skin] ?? {})
  const list = profile?.avatars ?? []
  const item = list.find((a) => a.id === skin)
  const badge = trying ? profile?.badges.find((b) => b.id === item?.badge) : undefined

  function pick(id: string) {
    const base = lookOf(id).skin
    const unlocked = list.find((a) => a.id === base)?.unlocked ?? false
    play(moveOf(base).sound)
    setTries((n) => n + 1)
    setTrying(unlocked ? null : id)
    if (unlocked && id !== worn) onWear(id)
  }

  return (
    <>
      <section className="fit-stage" style={{ '--av': avatarColor(shown) } as CSSProperties}>
        <div className="fit-bip">
          <HomeBip key={`${shown}-${tries}`} avatar={shown} size={120} greet={tries > 0} />
          <span className="home-pedestal" aria-hidden="true" />
        </div>
        <div className="fit-info">
          <h3>{t(`colors.${skin}`)}</h3>
          {tints.length > 0 && (
            <div className="fit-tints" role="group" aria-label={t('hub.tint')}>
              {tints.map((tint) => {
                const id = lookId(skin, tint)
                return (
                  <button key={id} className={`tap fit-tint${id === shown ? ' on' : ''}`} style={{ '--c': avatarColor(id) } as CSSProperties} onClick={() => pick(id)} aria-pressed={id === shown}>
                    <BipAvatar avatar={id} size={34} />
                    {t(`tints.${skin}.${tint || 'base'}`)}
                  </button>
                )
              })}
            </div>
          )}
          {badge ? (
            <button className="tap fit-lock" onClick={() => onBadge(badge)}>
              <BadgeMedal id={badge.id} earned={false} size={34} />
              <span>
                {t('hub.fitUnlock', { badge: t(`badges.${badge.id}.name`) })}
                {badge.progress.target > 1 && <small>{badge.progress.current} / {badge.progress.target}</small>}
              </span>
            </button>
          ) : (
            <span className="fit-worn">✓ {t('hub.fitWorn')}</span>
          )}
        </div>
      </section>

      {[
        { title: t('hub.skins'), list: list.filter((a) => a.id in COSTUMES) },
        { title: t('hub.colors'), list: list.filter((a) => !(a.id in COSTUMES)) },
      ].map((group) => (
        <section className="p-section" key={group.title}>
          <h3>{group.title}</h3>
          <div className="swatches">
            {group.list.map((a) => {
              const wearing = a.id === lookOf(worn).skin
              const look = a.id === skin ? shown : wearing ? worn : a.id
              const label = a.unlocked ? t(`colors.${a.id}`) : t('hub.colorLocked', { color: t(`colors.${a.id}`), badge: t(`badges.${a.badge}.name`) })
              return (
                <button
                  key={a.id}
                  className={`tap swatch${wearing ? ' on' : ''}${a.id === skin && trying ? ' trying' : ''}${a.unlocked ? '' : ' locked'}`}
                  style={{ '--c': avatarColor(look) } as CSSProperties}
                  onClick={() => pick(look)}
                  aria-label={label}
                  title={label}
                >
                  <BipAvatar avatar={look} size={44} />
                  {!a.unlocked && <span className="swatch-lock"><LockIcon size={14} color="#F3F1FF" /></span>}
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}
