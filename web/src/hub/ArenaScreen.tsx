import { useState, type FormEvent } from 'react'
import type { ChallengeFrom, VersusSummary } from '../api/types'
import { useAdventure } from '../game/useAdventure'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from './BipAvatar'
import { HubTop } from './HubTop'
import { useBoard, useChallengeFrom, useCreateDuel, useCreateVersus, useDuels, useFriends, useVersusList } from './useArena'
import { goTo } from './useScreen'
import { Empty, Icon, IconButton, Tabs } from './ui'
import { useTab } from './useTab'

const BOARDS = ['weekly', 'stars', 'infinite', 'perfect'] as const
const MAX = 5

/** Arène : duels coup par coup, duels par lien, tournois privés, classements et amis. Sans messagerie. */
/** Onglet « Défi » (programme le plus court) masqué pour le moment ; ses liens restent valables. */
const SHOW_CHALLENGE = false

export function ArenaScreen() {
  const { t } = useTrans()
  const [tab, setTab] = useTab<'versus' | 'duel' | 'history' | 'rank' | 'friends'>('arena', 'versus')
  const matches = useVersusList()
  const { list } = useFriends()
  return (
    <div className="hub arena">
      <HubTop title={t('arena.title')} info={t(tab === 'friends' ? 'arena.friendsHint' : 'arena.intro')} />
      <div className="hub-scroll">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: 'versus', icon: 'arena', label: t('versus.tab'), count: matches.data?.matches.filter((m) => m.myTurn || m.invited).length || undefined },
          ...(SHOW_CHALLENGE ? [{ id: 'duel' as const, icon: 'short' as const, label: t('arena.tabDuel') }] : []),
          { id: 'history', icon: 'history', label: t('arena.history') },
          { id: 'rank', icon: 'trophy', label: t('arena.tabRank') },
          { id: 'friends', icon: 'friends', label: t('arena.friends'), count: list.data?.received.length },
        ]} />
        {(tab === 'versus' || (tab === 'duel' && !SHOW_CHALLENGE)) && <VersusTab />}
        {tab === 'duel' && SHOW_CHALLENGE && <NewDuel />}
        {tab === 'history' && <History />}
        {tab === 'rank' && <Rankings />}
        {tab === 'friends' && <FriendList />}
      </div>
    </div>
  )
}

/** Duels coup par coup : le gros bouton pour en lancer un, puis les miens (à moi de jouer d'abord). */
function VersusTab() {
  const { t } = useTrans()
  const create = useCreateVersus()
  const { data: list, isError, error } = useVersusList()
  const data = list?.matches
  const label = (m: VersusSummary) => (m.result ? t(`versus.result.${m.result}`) : m.invited ? t('versus.listInvited') : m.status === 'open' ? t('versus.listWaiting') : m.myTurn ? t('versus.yourTurn') : t('versus.listTheirTurn'))
  return (
    <>
      <section className="vs-hero">
        <div className="vs-hero-bips" aria-hidden="true">
          <span className="vs-hero-bip l"><BipAvatar avatar="sky" size={64} /></span>
          <span className="vs-badge">VS</span>
          <span className="vs-hero-bip r"><BipAvatar avatar="pink" size={64} /></span>
        </div>
        <h2>{t('versus.heroTitle')}</h2>
        <p>{t('versus.heroText')}</p>
        <button className="hov btn-run vs-big" disabled={create.isPending} onClick={() => create.mutate(undefined)}><Icon name="arena" size={22} />{t('versus.create')}</button>
        <button className="hov tap btn-sec vs-bot-btn" disabled={create.isPending} onClick={() => create.mutate({ bot: true })}>🤖 {t('versus.bot')}</button>
        {create.isError && <p className="form-error" role="alert">{create.error.message}</p>}
      </section>
      {isError && <p className="form-error">{error.message}</p>}
      {data && data.length > 0 && (
        <ul className="v2-list vs-list">
          {data.map((m) => (
            <li key={m.code} className={m.myTurn || m.invited ? 'vs-go' : m.result ? `vs-${m.result}` : undefined}>
              <button className="tap" onClick={() => goTo('versus', m.code)}>
                {m.opponent ? <BipAvatar avatar={m.opponent.avatar} size={30} /> : <Icon name="arena" size={22} />}
                <b>{m.opponent?.displayName ?? t('versus.nobody')}<small>{m.map}</small></b>
                <span className="v2-reward">{label(m)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {list && <WhoCanChallenge value={list.challengeFrom} />}
    </>
  )
}

const WHO: ChallengeFrom[] = ['everyone', 'friends', 'nobody']

/** Qui peut me défier par mon nom (classement, amis) ; le lien d'un duel marche toujours. */
function WhoCanChallenge({ value }: { value: ChallengeFrom }) {
  const { t } = useTrans()
  const change = useChallengeFrom()
  const now = change.isPending ? change.variables : value
  return (
    <section className="ui-group vs-who">
      <h2 className="ui-h">{t('versus.who')}</h2>
      <div className="adm-chips" role="group" aria-label={t('versus.who')}>
        {WHO.map((w) => <button key={w} className={`tap adm-chip${now === w ? ' on' : ''}`} aria-pressed={now === w} onClick={() => change.mutate(w)}>{t(`versus.whoOpt.${w}`)}</button>)}
      </div>
      <small className="ui-date">{t('versus.whoHint')}</small>
      {change.isError && <p className="form-error" role="alert">{change.error.message}</p>}
    </section>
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
  const challenge = useCreateVersus()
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
      {challenge.isError && <p className="form-error" role="alert">{challenge.error.message}</p>}
      {data && data.entries.length > 0 && (
        <ol className="lb">
          {[...data.entries, ...(outside ? [data.me!] : [])].map((e, i) => (
            <li key={i} className={`lb-row${e.me ? ' me' : ''}`}>
              <span className="lb-rank">{e.rank}</span>
              <span className="lb-av"><BipAvatar avatar={e.avatar} size={32} /></span>
              <span className="lb-who"><b>{e.me ? t('hub.you', { name: e.displayName }) : e.displayName}</b></span>
              <span className="lb-stars">{t(`arena.score.${board}`, { count: e.score })}</span>
              {e.challenge && <button className="hov tap vs-defy" disabled={challenge.isPending} onClick={() => challenge.mutate({ opponent: e.id })} aria-label={t('versus.defyName', { name: e.displayName })}><Icon name="arena" size={16} />{t('versus.defy')}</button>}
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
  const challenge = useCreateVersus()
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
              <button className="hov tap vs-defy" disabled={challenge.isPending} onClick={() => challenge.mutate({ opponent: f.id })} aria-label={t('versus.defyName', { name: f.displayName })}><Icon name="arena" size={16} />{t('versus.defy')}</button>
              <IconButton icon="trash" label={t('arena.removeFriend')} disabled={change.isPending} onClick={() => change.mutate({ remove: f.id })} />
            </li>
          ))}
        </ul>
      )}
      {challenge.isError && <p className="form-error" role="alert">{challenge.error.message}</p>}
      {!!d?.sent && <p className="ui-date">{t('arena.waiting', { count: d.sent })}</p>}
    </>
  )
}
