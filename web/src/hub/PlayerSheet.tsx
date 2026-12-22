import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { HelpHint } from '../api/types'
import { Star } from '../components/Icons'
import { toPython } from '../game/python'
import { useTrans } from '../i18n/useTrans'
import { avatarColor } from './avatars'
import { BadgeMedal } from './BadgeMedal'
import { BipAvatar } from './BipAvatar'
import { useCreateVersus } from './useArena'
import { usePlayer } from './useProfile'
import { goTo } from './useScreen'
import { Icon } from './ui'

const SHOWN_BADGES = 12

/** Fiche d'un joueur de la communauté : niveau, étoiles, badges, duels, et le défier. */
export function PlayerSheet({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { t, locale } = useTrans()
  const ref = useRef<HTMLDialogElement>(null)
  const { data: p, isError } = usePlayer(id)
  const duel = useCreateVersus()
  const client = useQueryClient()
  const help = useMutation({
    mutationFn: (helper: number) => api<HelpHint>(`/community/players/${helper}/help`, { method: 'POST' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['alerts'] })
      client.invalidateQueries({ queryKey: ['player', id] })
    },
  })

  useEffect(() => {
    const d = ref.current
    if (d && id !== null && !d.open) d.showModal()
    if (d && id === null && d.open) d.close()
  }, [id])

  const close = () => ref.current?.close()
  return (
    <dialog ref={ref} className="badge-dialog player-sheet" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) close() }} aria-label={p?.displayName}>
      {id !== null && !p && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
      {isError && <p className="form-error">{t('community.gone')}</p>}
      {p && (
        <div className="ps-body pop" style={{ '--c': avatarColor(p.avatar) } as CSSProperties}>
          <button className="tap ps-close" onClick={close} aria-label={t('common.close')}><Icon name="close" size={18} /></button>
          <div className="ps-hero">
            <span className="ps-glow" aria-hidden="true" />
            <BipAvatar avatar={p.avatar} size={96} className="pod-bip" />
          </div>
          <h2>{p.me ? t('hub.you', { name: p.displayName }) : p.displayName}</h2>
          <div className="ps-tags">
            <span className="ps-level">{t('hub.level', { n: p.playerLevel })}</span>
            {p.rank && <span>#{p.rank}</span>}
            {p.friend === 'friend' && <span className="ps-friend"><Icon name="friends" size={14} />{t('community.friend')}</span>}
            {p.guest && <span>{t('community.guest')}</span>}
          </div>
          <ul className="ps-stats">
            <li><b><Star on size={16} />{p.stars}</b><span>{t('community.stars')}</span></li>
            <li><b>{p.levelsDone}</b><span>{t('community.missions')}</span></li>
            <li><b>{p.perfectLevels}</b><span>{t('community.perfect')}</span></li>
            <li><b>🔥 {p.streak.best}</b><span>{t('community.streak')}</span></li>
            <li><b>⚔️ {p.duels.wins}</b><span>{t('community.duelWins', { count: p.duels.wins })}</span></li>
          </ul>
          <h3>{t('community.badges', { count: p.badges.length })}</h3>
          {p.badges.length ? (
            <ul className="ps-badges">
              {p.badges.slice(0, SHOWN_BADGES).map((b) => <li key={b} title={t(`badges.${b}.name`)}><BadgeMedal id={b} earned size={44} /></li>)}
              {p.badges.length > SHOWN_BADGES && <li className="ps-more">+{p.badges.length - SHOWN_BADGES}</li>}
            </ul>
          ) : <p className="ps-note">{t('community.noBadge')}</p>}
          <p className="ps-note">{t('community.since', { date: new Date(p.since).toLocaleDateString(locale, { month: 'long', year: 'numeric' }) })}</p>
          {!p.me && (
            <div className="ps-actions">
              {p.help && !help.data && (
                <button className="hov tap btn-primary ps-help" disabled={help.isPending} onClick={() => help.mutate(p.id)}>
                  <Icon name="spark" size={20} />{t('community.askHelp', { title: p.help.title })}
                </button>
              )}
              {help.data && (
                <div className="ps-hint pop" role="status">
                  <span>{t('community.hint', { name: help.data.helper })}</span>
                  <code className="mono">{toPython([help.data.block])[0]?.text}</code>
                  <small>{t('community.hintNext')}</small>
                  <button className="hov tap btn-run" onClick={() => goTo('play')}><Icon name="play" size={18} />{t('community.goMission', { title: help.data.title })}</button>
                </div>
              )}
              {help.isError && <p className="form-error" role="alert">{help.error.message}</p>}
              {p.challenge
                ? <button className="hov tap btn-run ps-duel" disabled={duel.isPending} onClick={() => duel.mutate({ opponent: p.id })}><Icon name="arena" size={20} />{t('community.duel', { name: p.displayName })}</button>
                : <p className="ps-note">{t('community.noDuel')}</p>}
              {duel.isError && <p className="form-error" role="alert">{duel.error.message}</p>}
            </div>
          )}
        </div>
      )}
    </dialog>
  )
}
