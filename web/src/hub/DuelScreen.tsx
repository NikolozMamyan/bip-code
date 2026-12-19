import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { api } from '../api/client'
import type { Duel, Solution } from '../api/types'
import { Stars } from '../components/Icons'
import { logEvent } from '../events'
import { toPython } from '../game/python'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { Replay } from './Replay'
import { ShareButton } from './ShareButton'
import { duelLink, useDuel } from './useArena'
import { usePuzzle } from './usePuzzles'
import { goTo } from './useScreen'
import { Icon } from './ui'

/** Un duel (une mission) ou un tournoi privé (plusieurs) : missions, classement, solutions après réussite. */
export function DuelScreen({ code }: { code: string }) {
  const { t } = useTrans()
  const client = useQueryClient()
  const { data: d, isError, error } = useDuel(code)
  const join = useMutation({
    mutationFn: () => api<Duel>(`/duels/${encodeURIComponent(code)}/join`, { method: 'POST' }),
    onSuccess: (r) => {
      client.invalidateQueries({ queryKey: ['duel'] })
      client.invalidateQueries({ queryKey: ['duels'] })
      if (r.puzzles.length === 1 && !r.puzzles[0].done) goTo('puzzle', `${r.puzzles[0].code}/${code}`)
    },
  })
  const many = (d?.puzzles.length ?? 0) > 1

  return (
    <div className="hub duel">
      <HubTop title={t(many ? 'arena.tournament' : 'arena.duel')} info={t('arena.rule')} />
      <div className="hub-scroll">
        {isError && <p className="form-error">{error.message} <button className="link-btn" onClick={() => goTo('arena')}>{t('arena.title')}</button></p>}
        {!d && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {d && (
          <>
            <section className="ui-empty">
              <Icon name="arena" size={44} />
              <h2>{d.mine ? t('arena.myChallenge') : t('arena.challengedBy', { name: d.owner ?? t('arena.unknown') })}</h2>
              {!d.joined
                ? <button className="hov btn-primary" disabled={join.isPending} onClick={() => join.mutate()}>{t('arena.join')}</button>
                : <ShareButton text={t('arena.shareText', { count: d.puzzles.length })} url={duelLink(d.code)} label={t('arena.share')} onShare={() => logEvent('arena_challenge_shared', { mode: 'arena', ref: d.code })} />}
              {join.isError && <p className="form-error" role="alert">{join.error.message}</p>}
            </section>
            <div className="v2-grid">
              {d.puzzles.map((p) => (
                <div key={p.code} className="v2-card" style={{ '--c': p.color } as CSSProperties}>
                  {p.concept && <em>{p.concept}</em>}
                  <b>{p.name}</b>
                  {p.done && <span className="v2-done"><Stars count={p.done.stars} size={15} /> {t('overlay.blocks', { count: p.done.blocks })}</span>}
                  {d.joined && <button className={`hov ${p.done ? 'btn-sec' : 'btn-primary'}`} onClick={() => goTo('puzzle', `${p.code}/${d.code}`)}>{t(p.done ? 'arena.improve' : 'arena.play')}</button>}
                  {d.joined && p.done && <Solutions duel={d.code} puzzle={p.code} />}
                </div>
              ))}
            </div>
            <section className="ui-group">
              <h2 className="ui-h">{t('arena.results')}</h2>
              <ol className="lb">
                {d.players.map((p, i) => (
                  <li key={i} className={`lb-row${p.me ? ' me' : ''}`}>
                    <span className="lb-rank">{p.rank ?? '–'}</span>
                    <span className="lb-av"><BipAvatar avatar={p.avatar} size={32} /></span>
                    <span className="lb-who"><b>{p.me ? t('hub.you', { name: p.displayName }) : p.displayName}</b><span>{p.solved ? `${many ? `${p.solved}/${d.puzzles.length} · ` : ''}${t('daily.actions', { count: p.cost })}` : t('arena.notYet')}</span></span>
                    <span className="lb-stars">{p.solved ? t('overlay.blocks', { count: p.blocks }) : ''}</span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}
      </div>
    </div>
  )
}

/** Programmes des autres, montrés seulement après la réussite ; les regarder fige son score (le joueur est prévenu). */
function Solutions({ duel, puzzle }: { duel: string; puzzle: string }) {
  const { t } = useTrans()
  const [asked, setAsked] = useState(false)
  const [watched, setWatched] = useState<Solution | null>(null)
  const mission = usePuzzle(puzzle).data
  const load = useMutation({ mutationFn: () => api<{ solutions: Solution[] }>(`/duels/${duel}/solutions/${puzzle}`, { method: 'POST' }) })
  if (load.data) {
    return (
      <div className="arena-solutions">
        {load.data.solutions.map((s, i) => (
          <details key={i} open={i === 0}>
            <summary>{s.me ? t('hub.you', { name: s.displayName }) : s.displayName} · {t('overlay.blocks', { count: s.blocks })}</summary>
            {mission && <button className="link-btn with-ico" onClick={() => setWatched(s)}><Icon name="play" size={16} />{t('replay.watch')}</button>}
            <pre className="mono">{toPython(s.program).map((l) => '    '.repeat(l.depth) + l.text).join('\n')}</pre>
          </details>
        ))}
        {mission && watched && <Replay puzzle={mission} solution={watched} onClose={() => setWatched(null)} />}
      </div>
    )
  }
  if (!asked) return <button className="link-btn" onClick={() => setAsked(true)}>{t('arena.solutions')}</button>
  return (
    <div>
      <small>{t('arena.solutionsWarning')}</small>
      <div className="v2-row">
        <button className="hov btn-sec" disabled={load.isPending} onClick={() => load.mutate()}>{t('arena.solutionsShow')}</button>
        <button className="link-btn" onClick={() => setAsked(false)}>{t('common.back')}</button>
      </div>
      {load.isError && <p className="form-error" role="alert">{load.error.message}</p>}
    </div>
  )
}
