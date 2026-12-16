import { AccountMenu } from '../components/AccountMenu'
import type { AuthMode } from '../components/AuthDialog'
import { Star } from '../components/Icons'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { SoundToggle } from '../components/SoundToggle'
import { MusicToggle } from '../components/MusicToggle'
import { useAuth } from '../auth/AuthContext'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from './avatars'
import { BipAvatar } from './BipAvatar'
import { goTo } from './useScreen'
import { play } from '../game/sfx'
import { useProfile, useProgression } from './useProfile'
import { DailyCard, WeekCard } from './Today'
import { useAdventure } from '../game/useAdventure'
import { resumePoint } from '../game/tracks'
import { BadgeMedal } from './BadgeMedal'
import type { Profile } from '../api/types'
import { InviteDialog } from './InviteDialog'
import { HomeBip } from './HomeBip'
import { useState, type CSSProperties } from 'react'

/** Missions réussies avant de montrer les autres modes : un débutant ne voit d'abord que l'aventure. */
const MODES_AFTER = 2

/** Le badge le plus proche d'être gagné parmi ceux qui débloquent une apparence. */
function nextReward(p: Profile | undefined) {
  const skins = p?.avatars.filter((a) => a.badge && !a.unlocked) ?? []
  return skins
    .map((a) => ({ avatar: a.id, badge: p!.badges.find((b) => b.id === a.badge) }))
    .filter((r) => r.badge && r.badge.progress.target > 0)
    .sort((a, b) => b.badge!.progress.current / b.badge!.progress.target - a.badge!.progress.current / a.badge!.progress.target || a.badge!.progress.target - b.badge!.progress.target)[0]
}

/** Menu principal, façon jeu mobile : Bip au centre, gros bouton Jouer, accès au profil, certificats et communauté. */
export function Home({ onAuth }: { onAuth: (m: AuthMode) => void }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const { data } = useProfile()
  const avatar = user?.avatar ?? 'lime'
  const s = data?.stats
  const skills = data?.badges.filter((b) => b.kind === 'skill') ?? []
  const certs = skills.filter((b) => b.earned).length
  const xp = s?.xp
  const { data: progression } = useProgression()
  const adv = useAdventure()
  const at = resumePoint(adv.tracks, adv.allLevels, adv.stars)
  const mission = adv.loaded && adv.progress ? adv.allLevels[at.track]?.[at.index] : undefined
  const allDone = at.done && !!mission
  const more = !!s && s.levelsDone >= MODES_AFTER
  const features = adv.config?.features
  const reward = nextReward(data)
  const [inviting, setInviting] = useState(false)

  return (
    <div className="hub home" style={{ '--av': avatarColor(avatar) } as CSSProperties}>
      <div className="home-sky" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, top: `${(i * 23) % 70}%`, animationDelay: `${(i % 7) * 0.4}s` }} />)}
      </div>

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

      <main className="home-main">
        <div className="home-hero">
          <span className="home-ring" aria-hidden="true" />
          <HomeBip avatar={avatar} />
          <span className="home-pedestal" aria-hidden="true" />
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

        {more && (
          <div className="home-modes">
            {features?.daily && <DailyCard />}
            {features?.infinite && (
              <button className="tap v2-card home-infinite" onClick={() => goTo('infinite')}>
                <em>{t('infinite.title')}</em>
                <b>{t('infinite.homeTitle')}</b>
                <span>{t('infinite.homeText')}</span>
              </button>
            )}
            {features?.arena && (
              <button className="tap v2-card home-arena" onClick={() => goTo('arena')}>
                <em>{t('arena.title')}</em><b>{t('arena.homeTitle')}</b><span>{t('arena.homeText')}</span>
              </button>
            )}
            {features?.creator && (
              <button className="tap v2-card home-creator" onClick={() => goTo('creator')}>
                <em>{t('creator.title')}</em><b>{t('creator.homeTitle')}</b><span>{t('creator.homeText')}</span>
              </button>
            )}
            {features?.lab && (
              <button className="tap v2-card home-lab" onClick={() => goTo('lab')}>
                <em>{t('lab.title')}</em><b>{t('lab.homeTitle')}</b><span>{t('lab.homeText')}</span>
              </button>
            )}
            {features?.home && (
              <button className="tap v2-card home-ship" onClick={() => goTo('ship')}>
                <em>{t('ship.title')}</em><b>{t('ship.homeTitle')}</b><span>{t('ship.homeText')}</span>
              </button>
            )}
            {progression && <WeekCard p={progression} />}
            {reward && (
              <button className="tap v2-card home-reward" onClick={() => goTo('profile')}>
                <em>{t('hub.nextReward')}</em>
                <span className="home-reward-row">
                  <BadgeMedal id={reward.badge!.id} earned={false} size={38} />
                  <span><b>{t(`badges.${reward.badge!.id}.name`)}</b><small>{reward.badge!.progress.current}/{reward.badge!.progress.target}</small></span>
                  <BipAvatar avatar={reward.avatar} size={44} />
                </span>
              </button>
            )}
          </div>
        )}

        <nav className="home-tiles">
          <button className="tap home-tile t-profile" onClick={() => goTo('profile')}>
            <span className="tile-ico">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
            </span>
            <b>{t('hub.profile')}</b>
            <span>{t('hub.badgesCount', { n: s?.badges ?? 0, total: data?.badges.length ?? 0 })}</span>
          </button>
          <button className="tap home-tile t-certs" onClick={() => goTo('certificates')}>
            <span className="tile-ico">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M7 9h6M7 12h4" /><circle cx="17" cy="17" r="3" /><path d="M15.5 19.5L15 23l2-1 2 1-.5-3.5" /></svg>
            </span>
            <b>{t('hub.certificates')}</b>
            <span>{t('hub.certsCount', { n: certs, total: skills.length })}</span>
          </button>
          <button className="tap home-tile t-community" onClick={() => goTo('community')}>
            <span className="tile-ico">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" /></svg>
            </span>
            <b>{t('hub.community')}</b>
            <span>{s?.rank ? t('hub.rank', { n: s.rank }) : t('hub.unranked')}</span>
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
        {(features?.education || features?.founder_interest) && (
          <div className="home-more">
            {features.education && <button className="link-btn" onClick={() => goTo('class')}>{t('class.title')}</button>}
            {features.founder_interest && <button className="link-btn" onClick={() => goTo('offers')}>{t('offers.title')}</button>}
          </div>
        )}
      </main>
      {inviting && data && <InviteDialog profile={data} onClose={() => setInviting(false)} />}
    </div>
  )
}
