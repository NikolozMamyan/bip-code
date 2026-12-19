import { useState, type FormEvent } from 'react'
import { useAdventure } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { useBoard, useCreateDuel, useDuels, useFriends } from './useArena'
import { goTo } from './useScreen'
import { Empty, Icon, IconButton, Tabs } from './ui'
import { useTab } from './useTab'

const BOARDS = ['weekly', 'stars', 'infinite', 'perfect'] as const
const MAX = 5

/** Arène : duels par lien, tournois privés, classements et amis. Tout est asynchrone, sans messagerie. */
export function ArenaScreen() {
  const { t } = useTrans()
  const [tab, setTab] = useTab<'duel' | 'history' | 'rank' | 'friends'>('arena', 'duel')
  const { list } = useFriends()
  return (
    <div className="hub arena">
      <HubTop title={t('arena.title')} info={t(tab === 'friends' ? 'arena.friendsHint' : 'arena.intro')} />
      <div className="hub-scroll">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: 'duel', icon: 'arena', label: t('arena.tabDuel') },
          { id: 'history', icon: 'history', label: t('arena.history') },
          { id: 'rank', icon: 'trophy', label: t('arena.tabRank') },
          { id: 'friends', icon: 'friends', label: t('arena.friends'), count: list.data?.received.length },
        ]} />
        {tab === 'duel' && <NewDuel />}
        {tab === 'history' && <History />}
        {tab === 'rank' && <Rankings />}
        {tab === 'friends' && <FriendList />}
      </div>
    </div>
  )
}

function NewDuel() {
  const { t } = useTrans()
  const { tracks, allLevels, stars, config, loaded, progress } = useAdventure()
  const create = useCreateDuel()
  const [picked, setPicked] = useState<string[]>([])
  const done = tracks.map((id) => ({ id, name: config?.worlds.find((w) => w.id === id)?.name ?? id, levels: (allLevels[id] ?? []).filter((l) => stars[l.slug]) })).filter((w) => w.levels.length)
  const toggle = (slug: string) => setPicked((p) => (p.includes(slug) ? p.filter((s) => s !== slug) : p.length < MAX ? [...p, slug] : p))

  return (
    <>
      {(!loaded || !progress) && <span className="loader" role="img" aria-label={t('common.loading')} />}
      {loaded && progress && !done.length && <Empty icon="arena" text={t('arena.needWin')}><button className="hov btn-primary" onClick={() => goTo('play')}>{t('arena.play')}</button></Empty>}
      {done.length > 0 && <p className="ui-date">{t('arena.newHint', { max: MAX })}</p>}
      {done.map((w, i) => {
        const n = w.levels.filter((l) => picked.includes(l.slug)).length
        return (
          <details key={w.id} className="ui-fold" open={i === done.length - 1}>
            <summary><b>{w.name}</b>{n > 0 && <i className="mode-dot">{n}</i>}</summary>
            <div className="adm-chips">
              {w.levels.map((l) => (
                <button key={l.slug} className={`tap adm-chip${picked.includes(l.slug) ? ' on' : ''}`} aria-pressed={picked.includes(l.slug)} disabled={picked.length >= MAX && !picked.includes(l.slug)} onClick={() => toggle(l.slug)}>{l.content.name}</button>
              ))}
            </div>
          </details>
        )
      })}
      {create.isError && <p className="form-error" role="alert">{create.error.message}</p>}
      {done.length > 0 && (
        <button className="hov btn-primary ui-wide ui-stick" disabled={!picked.length || create.isPending} onClick={() => create.mutate(picked.map((level) => ({ level })))}>
          <Icon name="arena" size={20} />{picked.length > 1 ? t('arena.createTournament', { n: picked.length }) : t('arena.createDuel')}
        </button>
      )}
    </>
  )
}

function History() {
  const { t, locale } = useTrans()
  const { data, isError, error } = useDuels()
  if (isError) return <p className="form-error">{error.message}</p>
  if (!data) return <span className="loader" role="img" aria-label={t('common.loading')} />
  if (!data.duels.length) return <Empty icon="history" text={t('arena.historyEmpty')} />
  return (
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
  )
}

function Rankings() {
  const { t } = useTrans()
  const [board, setBoard] = useState<(typeof BOARDS)[number]>('weekly')
  const [friends, setFriends] = useState(false)
  const { data, isError, error } = useBoard(board, friends)
  const outside = data?.me && !data.entries.some((e) => e.me)
  return (
    <>
      <div className="adm-chips ui-center">
        {BOARDS.map((b) => <button key={b} className={`tap adm-chip${board === b ? ' on' : ''}`} aria-pressed={board === b} title={t(`arena.boardHint.${b}`)} onClick={() => setBoard(b)}>{t(`arena.board.${b}`)}</button>)}
      </div>
      <div className="adm-chips ui-center" role="group" aria-label={t('arena.scope')}>
        {[false, true].map((f) => <button key={String(f)} className={`tap adm-chip with-ico${friends === f ? ' on' : ''}`} aria-pressed={friends === f} onClick={() => setFriends(f)}><Icon name={f ? 'friends' : 'everyone'} size={16} />{t(f ? 'arena.friends' : 'arena.everyone')}</button>)}
      </div>
      {isError && <p className="form-error">{error.message}</p>}
      {!data && !isError && <span className="loader" role="img" aria-label={t('common.loading')} />}
      {data && !data.entries.length && <Empty icon="trophy" text={t('arena.boardEmpty')} />}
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
    </>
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
    <>
      {d && (
        <div className="ui-code">
          <small>{t('arena.myCode')}</small><b className="mono arena-code">{d.code}</b>
        </div>
      )}
      <form className="ui-join" onSubmit={add}>
        <input className="v2-input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} placeholder={t('arena.codePlaceholder')} aria-label={t('arena.codePlaceholder')} autoComplete="off" />
        <button className="hov btn-primary" disabled={!code.trim() || change.isPending}><Icon name="plus" size={20} />{t('arena.addFriend')}</button>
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
              <IconButton icon="trash" label={t('arena.removeFriend')} disabled={change.isPending} onClick={() => change.mutate({ remove: f.id })} />
            </li>
          ))}
        </ul>
      )}
      {!!d?.sent && <p className="ui-date">{t('arena.waiting', { count: d.sent })}</p>}
    </>
  )
}
