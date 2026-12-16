import { useState, type FormEvent } from 'react'
import { useAdventure } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { useBoard, useCreateDuel, useDuels, useFriends } from './useArena'
import { goTo } from './useScreen'

const BOARDS = ['weekly', 'stars', 'infinite', 'perfect'] as const
const MAX = 5

/** Arène : duels par lien, tournois privés, classements et amis. Tout est asynchrone, sans messagerie. */
export function ArenaScreen() {
  const { t } = useTrans()
  return (
    <div className="hub arena">
      <HubTop title={t('arena.title')} />
      <div className="hub-scroll">
        <p className="certs-intro">{t('arena.intro')}</p>
        <NewDuel />
        <History />
        <Rankings />
        <FriendList />
      </div>
    </div>
  )
}

function NewDuel() {
  const { t } = useTrans()
  const { tracks, allLevels, stars, config, loaded } = useAdventure()
  const create = useCreateDuel()
  const [picked, setPicked] = useState<string[]>([])
  const done = tracks.map((id) => ({ id, name: config?.worlds.find((w) => w.id === id)?.name ?? id, levels: (allLevels[id] ?? []).filter((l) => stars[l.slug]) })).filter((w) => w.levels.length)
  const toggle = (slug: string) => setPicked((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : p.length < MAX ? [...p, slug] : p))

  return (
    <section className="v2-panel">
      <h2>{t('arena.new')}</h2>
      <p>{t('arena.newHint', { max: MAX })}</p>
      {loaded && !done.length && <p>{t('arena.needWin')}</p>}
      {done.map((w) => (
        <div key={w.id} className="arena-world">
          <b>{w.name}</b>
          <div className="v2-row">
            {w.levels.map((l) => (
              <button key={l.slug} className={`tap adm-chip${picked.includes(l.slug) ? ' on' : ''}`} aria-pressed={picked.includes(l.slug)} disabled={picked.length >= MAX && !picked.includes(l.slug)} onClick={() => toggle(l.slug)}>{l.content.name}</button>
            ))}
          </div>
        </div>
      ))}
      {create.isError && <p className="form-error" role="alert">{create.error.message}</p>}
      {done.length > 0 && (
        <button className="hov btn-primary" disabled={!picked.length || create.isPending} onClick={() => create.mutate(picked.map((level) => ({ level })))}>
          {picked.length > 1 ? t('arena.createTournament', { n: picked.length }) : t('arena.createDuel')}
        </button>
      )}
    </section>
  )
}

function History() {
  const { t, locale } = useTrans()
  const { data, isError, error } = useDuels()
  if (isError) return <p className="form-error">{error.message}</p>
  if (!data?.duels.length) return null
  return (
    <section className="v2-panel">
      <h2>{t('arena.history')}</h2>
      <ul className="v2-list">
        {data.duels.map((d) => (
          <li key={d.code}>
            <button className="tap" onClick={() => goTo('duel', d.code)}>
              <span>{new Date(d.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</span>
              <b>{t(d.missions > 1 ? 'arena.tournament' : 'arena.duel')} · {d.mine ? t('arena.byMe') : d.owner ?? t('arena.unknown')}</b>
              <span>{t('arena.finished', { n: d.finished, count: d.players })}</span>
              <span className="v2-reward">{d.rank ? t('arena.rank', { n: d.rank }) : t('daily.toPlay')}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Rankings() {
  const { t } = useTrans()
  const [board, setBoard] = useState<(typeof BOARDS)[number]>('weekly')
  const [friends, setFriends] = useState(false)
  const { data, isError, error } = useBoard(board, friends)
  const outside = data?.me && !data.entries.some((e) => e.me)
  return (
    <section className="v2-panel">
      <h2>{t('arena.rankings')}</h2>
      <div className="adm-chips">
        {BOARDS.map((b) => <button key={b} className={`tap adm-chip${board === b ? ' on' : ''}`} aria-pressed={board === b} onClick={() => setBoard(b)}>{t(`arena.board.${b}`)}</button>)}
      </div>
      <div className="adm-chips" role="group" aria-label={t('arena.scope')}>
        {[false, true].map((f) => <button key={String(f)} className={`tap adm-chip${friends === f ? ' on' : ''}`} aria-pressed={friends === f} onClick={() => setFriends(f)}>{t(f ? 'arena.friends' : 'arena.everyone')}</button>)}
      </div>
      <p>{t(`arena.boardHint.${board}`)}</p>
      {isError && <p className="form-error">{error.message}</p>}
      {!data && !isError && <span className="loader" aria-label={t('common.loading')} />}
      {data && !data.entries.length && <p>{t('arena.boardEmpty')}</p>}
      {data && data.entries.length > 0 && (
        <ol className="lb">
          {[...data.entries, ...(outside ? [data.me!] : [])].map((e, i) => (
            <li key={i} className={`lb-row${e.me ? ' me' : ''}`}>
              <span className="lb-rank">{e.rank}</span>
              <span className="lb-av"><BipAvatar avatar={e.avatar} size={32} /></span>
              <span className="lb-who"><b>{e.me ? t('hub.you', { name: e.displayName }) : e.displayName}</b></span>
              <span className="lb-stars">{t(`arena.score.${board}`, { count: e.score })}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function FriendList() {
  const { t } = useTrans()
  const { list, change } = useFriends()
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const add = (e: FormEvent) => {
    e.preventDefault()
    setSent(false)
    change.mutate({ add: code }, { onSuccess: () => { setCode(''); setSent(true) } })
  }
  const d = list.data
  return (
    <section className="v2-panel">
      <h2>{t('arena.friends')}</h2>
      <p>{t('arena.friendsHint')}</p>
      {d && <p>{t('arena.myCode')} <b className="mono arena-code">{d.code}</b></p>}
      <form className="v2-row" onSubmit={add}>
        <input className="v2-input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} placeholder={t('arena.codePlaceholder')} aria-label={t('arena.codePlaceholder')} autoComplete="off" />
        <button className="hov btn-sec" disabled={!code.trim() || change.isPending}>{t('arena.addFriend')}</button>
      </form>
      {change.isError && <p className="form-error" role="alert">{change.error.message}</p>}
      {sent && <p role="status">{t('arena.requestSent')}</p>}
      {d && d.received.length > 0 && (
        <ul className="v2-list">
          {d.received.map((f) => (
            <li key={f.id} className="arena-friend"><BipAvatar avatar={f.avatar} size={30} /><b>{f.displayName}</b>
              <button className="hov btn-primary" disabled={change.isPending} onClick={() => change.mutate({ accept: f.id })}>{t('arena.accept')}</button>
              <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate({ remove: f.id })}>{t('arena.refuse')}</button>
            </li>
          ))}
        </ul>
      )}
      {d && d.friends.length > 0 && (
        <ul className="v2-list">
          {d.friends.map((f) => (
            <li key={f.id} className="arena-friend"><BipAvatar avatar={f.avatar} size={30} /><b>{f.displayName}</b>
              <button className="link-btn" disabled={change.isPending} onClick={() => change.mutate({ remove: f.id })}>{t('arena.removeFriend')}</button>
            </li>
          ))}
        </ul>
      )}
      {!!d?.sent && <p>{t('arena.waiting', { count: d.sent })}</p>}
    </section>
  )
}
