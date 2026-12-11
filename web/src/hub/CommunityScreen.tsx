import type { CSSProperties } from 'react'
import type { LeaderboardEntry } from '../api/types'
import { Star } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from './avatars'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { useLeaderboard } from './useProfile'

/** Classement : podium des 3 premiers puis la liste ; la ligne du joueur est mise en avant. */
export function CommunityScreen() {
  const { t } = useTrans()
  const { data, isError, refetch, isFetching } = useLeaderboard()
  const players = data?.players ?? []
  const podium = [players[1], players[0], players[2]]
  const rest = players.slice(3)
  const meVisible = players.some((p) => p.me)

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
        {data && <p className="lb-total">{t('hub.players', { count: data.total })}</p>}
        {data && !players.length && <p className="certs-empty">{t('hub.lbEmpty')}</p>}

        {players.length > 0 && (
          <div className="podium">
            {podium.map((p, i) =>
              p ? (
                <div key={p.displayName + i} className={`pod pod-${i === 1 ? 1 : i === 0 ? 2 : 3}${p.me ? ' me' : ''}`} style={{ '--c': avatarColor(p.avatar), animationDelay: `${[0.15, 0, 0.3][i]}s` } as CSSProperties}>
                  {i === 1 && <span className="pod-crown" aria-hidden="true">♛</span>}
                  <BipAvatar avatar={p.avatar} size={i === 1 ? 74 : 58} className="pod-bip" />
                  <b className="pod-name">{name(p)}</b>
                  <span className="pod-stars"><Star on size={13} />{p.stars}</span>
                  <span className="pod-step"><span>{p.rank}</span></span>
                </div>
              ) : <div key={`e${i}`} className="pod pod-empty" />,
            )}
          </div>
        )}

        <ol className="lb">
          {rest.map((p) => (
            <li key={`${p.rank}-${p.displayName}`} className={`lb-row${p.me ? ' me' : ''}`}>
              <span className="lb-rank">{p.rank}</span>
              <span className="lb-av"><BipAvatar avatar={p.avatar} size={36} /></span>
              <span className="lb-who">
                <b>{name(p)}</b>
                <span>{t('hub.level', { n: p.playerLevel })} · {t('hub.badgesShort', { count: p.badges })}{p.guest ? ` · ${t('hub.guest')}` : ''}</span>
              </span>
              <span className="lb-stars"><Star on size={14} />{p.stars}</span>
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
    </div>
  )
}
