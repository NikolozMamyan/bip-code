import { useState, type CSSProperties } from 'react'
import type { LeaderboardEntry } from '../api/types'
import { Star } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from './avatars'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { PlayerSheet } from './PlayerSheet'
import { useCreateVersus } from './useArena'
import { goTo } from './useScreen'
import { Empty, Icon } from './ui'
import { useLeaderboard } from './useProfile'

/** Classement : podium des 3 premiers puis la liste ; la ligne du joueur est mise en avant. */
export function CommunityScreen() {
  const { t } = useTrans()
  const { data, isError, refetch, isFetching } = useLeaderboard()
  const players = data?.players ?? []
  const podium = [players[1], players[0], players[2]]
  const rest = players.slice(3)
  const meVisible = players.some((p) => p.me)
  const [open, setOpen] = useState<number | null>(null)
  const duel = useCreateVersus()

  const name = (p: LeaderboardEntry) => (p.me ? t('hub.you', { name: p.displayName }) : p.displayName)

  return (
    <div className="hub community">
      <HubTop title={t('hub.community')}>
        <button className="tap hub-refresh" onClick={() => refetch()} aria-label={t('hub.refresh')} disabled={isFetching}>
          <svg className={isFetching ? 'spin' : ''} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" /></svg>
        </button>
      </HubTop>
      <div className="hub-scroll">
        {isError && <div className="screen-center"><button className="hov btn-primary" onClick={() => refetch()}>{t('common.retry')}</button></div>}
        {data && (
          <section className="cm-hero">
            <div>
              <b>{data.me.rank ? t('community.myRank', { rank: data.me.rank }) : t('hub.yourRank')}</b>
              <span>{t('hub.players', { count: data.total })} · <Star on size={13} /> {data.me.stars} · {t('hub.level', { n: data.me.playerLevel })}</span>
            </div>
            <button className="hov tap cm-btn" onClick={() => goTo('profile')}><Icon name="profile" size={16} />{t('community.myProfile')}</button>
          </section>
        )}
        {duel.isError && <p className="form-error" role="alert">{duel.error.message}</p>}
        {data && !players.length && <Empty icon="trophy" text={t('hub.lbEmpty')} />}

        {players.length > 0 && (
          <div className="podium">
            {podium.map((p, i) =>
              p ? (
                <button key={p.displayName + i} type="button" onClick={() => setOpen(p.id)} aria-label={t('community.seeProfile', { name: p.displayName })} className={`tap pod pod-${i === 1 ? 1 : i === 0 ? 2 : 3}${p.me ? ' me' : ''}`} style={{ '--c': avatarColor(p.avatar), animationDelay: `${[0.15, 0, 0.3][i]}s` } as CSSProperties}>
                  {i === 1 && <span className="pod-crown" aria-hidden="true">♛</span>}
                  <BipAvatar avatar={p.avatar} size={i === 1 ? 74 : 58} className="pod-bip" />
                  <b className="pod-name">{name(p)}</b>
                  <span className="pod-stars"><Star on size={13} />{p.stars}</span>
                  <span className="pod-step"><span>{p.rank}</span></span>
                </button>
              ) : <div key={`e${i}`} className="pod pod-empty" />,
            )}
          </div>
        )}

        <ol className="lb">
          {rest.map((p) => (
            <li key={`${p.rank}-${p.displayName}`} className={`lb-row${p.me ? ' me' : ''}`}>
              <span className="lb-rank">{p.rank}</span>
              <button type="button" className="tap cm-open" onClick={() => setOpen(p.id)} aria-label={t('community.seeProfile', { name: p.displayName })}>
                <span className="lb-av"><BipAvatar avatar={p.avatar} size={36} /></span>
                <span className="lb-who">
                  <b>{name(p)}</b>
                  <span>{t('hub.level', { n: p.playerLevel })} · <Star on size={12} />{p.stars}</span>
                </span>
              </button>
              <span className="cm-acts">
                <button className="hov tap cm-btn" onClick={() => setOpen(p.id)}><Icon name="profile" size={16} /><span>{t('community.profile')}</span></button>
                {p.challenge && <button className="hov tap cm-btn cm-duel" disabled={duel.isPending} onClick={() => duel.mutate({ opponent: p.id })} aria-label={t('community.duel', { name: p.displayName })}><Icon name="arena" size={16} /><span>{t('community.duelShort')}</span></button>}
              </span>
            </li>
          ))}
        </ol>

        {data && !meVisible && (
          <div className="lb-me">
            <span className="lb-rank">{data.me.rank ?? '–'}</span>
            <span className="lb-who"><b>{t('hub.yourRank')}</b><span>{data.me.rank ? t('hub.level', { n: data.me.playerLevel }) : t('hub.unrankedHint')}</span></span>
            <span className="lb-stars"><Star on size={14} />{data.me.stars}</span>
          </div>
        )}
      </div>
      <PlayerSheet key={open ?? 'none'} id={open} onClose={() => setOpen(null)} />
    </div>
  )
}
