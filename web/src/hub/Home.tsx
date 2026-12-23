import { AccountMenu } from '../components/AccountMenu'
import type { AuthMode } from '../components/AuthDialog'
import { Star } from '../components/Icons'
import { focusBack } from '../components/focus'
import { BipLoader } from '../components/BipLoader'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { SoundToggle } from '../components/SoundToggle'
import { MusicToggle } from '../components/MusicToggle'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from './avatars'
import { BipAvatar } from './BipAvatar'
import { Icon } from './ui'
import { goTo } from './useScreen'
import { play } from '../game/sfx'
import { useDaily, useProfile, useProgression } from './useProfile'
import { HomeModes, WeekStrip } from './Today'
import { useAdventure } from '../game/useAdventure'
import { resumePoint } from '../game/tracks'
import { InviteDialog } from './InviteDialog'
import { NewsInvite } from './NewsInvite'
import { SaveAsk } from './SaveAsk'
import { useSaveAsk } from './useSaveAsk'
import { HomeAlerts } from './HomeAlerts'
import { HomeBip } from './HomeBip'
import { CrystalGoal } from './CrystalGoal'
import { ShipFigure } from './ShipFigure'
import { HomeShip } from './HomeShip'
import { useShip } from './useShip'
import { useEffect, useState, type CSSProperties } from 'react'

/** Missions réussies avant d'ouvrir les autres modes : un débutant les voit sous cadenas et commence par l'aventure. */
const MODES_AFTER = 2
/** Attente maximale avant d'afficher l'accueil, même incomplet (ms). */
const MAX_WAIT = 6000

/** Menu principal, façon jeu mobile : Bip au centre, gros bouton Jouer, accès au profil, certificats et communauté. */
export function Home({ onAuth }: { onAuth: (m: AuthMode) => void }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const { data } = useProfile()
  const save = useSaveAsk()
  const avatar = user?.avatar ?? 'lime'
  const s = data?.stats
  const skills = data?.badges.filter((b) => b.certificate) ?? []
  const certs = skills.filter((b) => b.earned).length
  const xp = s?.xp
  const { data: progression } = useProgression()
  const adv = useAdventure()
  const at = resumePoint(adv.tracks, adv.allLevels, adv.stars)
  const mission = adv.loaded && adv.progress ? adv.allLevels[at.track]?.[at.index] : undefined
  const allDone = at.done && !!mission
  const more = !!s && s.levelsDone >= MODES_AFTER
  const features = adv.config?.features
  const [inviting, setInviting] = useState(false)

  // La page s'affiche d'un coup, une fois tout reçu. Si une réponse tarde trop, on montre ce qu'on a.
  const daily = useDaily(features?.daily !== false)
  const ship = useShip()
  const complete = !!data && !!progression && !ship.pending && adv.loaded && !!adv.progress && (!more || !features?.daily || !!daily.data || daily.isError)
  const [shown, setShown] = useState(complete)
  const [waited] = useState(!complete)
  if (complete && !shown) setShown(true)
  useEffect(() => {
    const id = setTimeout(() => setShown(true), MAX_WAIT)
    return () => clearTimeout(id)
  }, [])
  useEffect(() => { if (shown) focusBack(null) }, [shown])
  if (!shown) return <BipLoader avatar={avatar} />

  return (
    <div className={`hub home${waited ? ' arrive' : ''}`} style={{ '--av': avatarColor(avatar) } as CSSProperties}>
      <h1 className="sr-only" tabIndex={-1} data-start>{t('hub.menu')}</h1>
      <header className="home-top">
        <button className="tap home-player" onClick={() => goTo('profile')}>
          <span className="home-player-av"><BipAvatar avatar={avatar} size={38} /></span>
          <span className="home-player-text">
            <b>{user?.displayName}</b>
            <span>{t('hub.level', { n: s?.playerLevel ?? 1 })}</span>
          </span>
        </button>
        <span className="home-stars"><Star on size={16} />{s ? s.stars : '–'}</span>
        {!!s?.streak.current && <span className="home-stars home-streak" title={t('week.streak', { count: s.streak.current })}><span aria-hidden="true">🔥</span>{s.streak.current}</span>}
        <div className="home-tools">
          <MusicToggle />
          <SoundToggle className="icon-btn sound-btn" />
          <LanguageSwitch />
          <AccountMenu onAuth={onAuth} compact />
        </div>
      </header>

      <div className="home-main">
        <div className={`home-hero${ship.on ? ' with-ship' : ''}`}>
          <span className="home-ring" aria-hidden="true" />
          <HomeBip avatar={avatar} />
          <span className="home-pedestal" aria-hidden="true" />
          {ship.on && <HomeShip ship={ship} />}
        </div>
        <div className="home-xp" title={t('hub.xpHint')}>
          <span className="home-xp-lvl">{s?.playerLevel ?? 1}</span>
          <span className="home-xp-bar"><i style={{ width: `${xp ? (xp.into / xp.needed) * 100 : 0}%` }} /></span>
          <span className="home-xp-txt">{xp ? t('hub.xp', { n: xp.into, needed: xp.needed }) : ''}</span>
        </div>

        <button className="tap home-play" onClick={() => goTo('play')}>
          <span className="home-play-label">{t(s?.levelsDone ? 'hub.continue' : 'hub.play')}</span>
          {mission && <span className="home-play-sub">{allDone ? t('hub.allDone') : mission.content.name}</span>}
          {s && <span className="home-play-sub">{t('hub.missions', { done: s.levelsDone, total: s.levelsTotal })}</span>}
        </button>

        {ship.on && !!s?.levelsDone && <CrystalGoal ship={ship} />}
        {!!s?.levelsDone && <NewsInvite />}
        <HomeAlerts enabled={!!s?.levelsDone} />

        {s && (
          <div className="home-modes">
            <HomeModes features={features} missing={Math.max(0, MODES_AFTER - s.levelsDone)} world={adv.config?.worlds.find((w) => w.id === at.track)} />
            {more && progression && <WeekStrip p={progression} />}
          </div>
        )}

        <nav className="home-dock" aria-label={t('hub.mine')}>
          <button className="tap" style={{ '--c': '#5FD3FF' } as CSSProperties} title={t('hub.badgesCount', { n: s?.badges ?? 0, total: data?.badges.length ?? 0 })} onClick={() => goTo('profile')}>
            <Icon name="profile" size={24} /><b>{t('hub.profile')}</b>
          </button>
          <button className="tap" style={{ '--c': '#FFD25E' } as CSSProperties} title={t('hub.certsCount', { n: certs, total: skills.length })} onClick={() => goTo('certificates')}>
            <Icon name="certificates" size={24} /><b>{t('hub.certificates')}</b>
          </button>
          <button className="tap" style={{ '--c': '#FF8FD0' } as CSSProperties} title={s?.rank ? t('hub.rank', { n: s.rank }) : t('hub.unranked')} onClick={() => goTo('community')}>
            <Icon name="trophy" size={24} /><b>{t('hub.community')}</b>{!!s?.rank && <i className="mode-dot">#{s.rank}</i>}
          </button>
        </nav>

        <button className="tap home-invite" onClick={() => { play('tap'); setInviting(true) }} disabled={!data}>
          <span className="home-invite-gift" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="8" width="18" height="5" rx="1" /><path d="M5 13v8h14v-8M12 8v13M12 8S10.5 3 8 4s0 4 4 4zM12 8s1.5-5 4-4 0 4-4 4z" /></svg>
          </span>
          <span className="home-invite-text">
            <b>{t('invite.button')}</b>
            <span>{data ? t('invite.buttonSub', { count: data.invite.active }) : ''}</span>
          </span>
          <span className="home-invite-skin" aria-hidden="true"><BipAvatar avatar="party" size={36} /></span>
        </button>
        {features?.courses && more && (
          <button className="tap home-invite home-course" onClick={() => goTo('course')}>
            <span className="home-course-art" aria-hidden="true"><code>{'>_'}</code></span>
            <span className="home-invite-text"><b>{t('course.title')}</b><span>{t('course.homeSub')}</span></span>
            <span className="home-invite-skin" aria-hidden="true"><BipAvatar avatar="comet" size={36} /></span>
          </button>
        )}
        {(features?.payments || features?.founder_interest) && more && (
          <button className="tap home-invite home-offers" onClick={() => goTo('offers')}>
            <span className="home-offers-art" aria-hidden="true"><ShipFigure skin="founder" trail="flame" avatar={null} fixed={['reactor']} /></span>
            <span className="home-invite-text"><b>{t('offers.homeTitle')}</b><span>{t('offers.homeSub')}</span></span>
          </button>
        )}
        {(features?.education || features?.parents) && (
          <div className="home-more">
            {features.education && <button className="link-btn" onClick={() => goTo('class')}>{t('class.title')}</button>}
            {features.parents && <button className="link-btn" onClick={() => goTo('parents')}>{t('parents.title')}</button>}
          </div>
        )}
      </div>
      {save.ask && !inviting && <SaveAsk ask={save.ask} onClose={save.close} onRegister={() => onAuth('register')} />}
      {inviting && data && <InviteDialog profile={data} onClose={() => setInviting(false)} />}
    </div>
  )
}
