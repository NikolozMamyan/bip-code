import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { Collection } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Stars } from '../components/Icons'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'
import { ShareButton } from './ShareButton'
import { collectionLink, useCreations, useLibrary } from './useArena'
import { goTo } from './useScreen'
import { Empty, Icon, IconButton } from './ui'

const MIN = 2
const MAX = 20

/** Une collection (#collection/CODE) : des créations jouées dans l'ordre, comme un petit monde. #collection/new pour en composer une. */
export function CollectionScreen({ code }: { code: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const client = useQueryClient()
  const isNew = code === 'new'
  const key = ['collection', code, user?.id]
  const { data: c, isError, error } = useQuery({ queryKey: key, queryFn: () => api<Collection>(`/collections/${encodeURIComponent(code)}`), enabled: !isNew })
  const [editing, setEditing] = useState(false)
  const [sure, setSure] = useState(false)
  const remove = useMutation({
    mutationFn: () => api(`/collections/${code}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['collections'] })
      goTo('creator', '', true)
    },
  })
  const todo = c?.missions.find((m) => m.stars === null) ?? c?.missions[0]

  return (
    <div className="hub creator">
      <HubTop title={c?.name ?? t(isNew ? 'collection.new' : 'collection.title')} info={t('collection.hint')} />
      <div className="hub-scroll">
        {isError && <p className="form-error" role="alert">{error.message}</p>}
        {!c && !isError && !isNew && <span className="loader" role="img" aria-label={t('common.loading')} />}
        {(isNew || (c && editing)) && <Composer collection={c} onSaved={(saved) => {
          client.setQueryData(['collection', saved.code, user?.id], saved)
          client.invalidateQueries({ queryKey: ['collections'] })
          setEditing(false)
          if (isNew) goTo('collection', saved.code, true)
        }} />}
        {c && !editing && (
          <>
            <section className="ui-empty">
              <p>{t('creator.by', { name: c.author })} · {c.missions.filter((m) => m.stars !== null).length}/{c.missions.length}</p>
              {todo && <button className="hov btn-primary with-ico" onClick={() => goTo('puzzle', `${todo.code}/c-${c.code}`)}><Icon name="play" size={18} />{t('arena.play')}</button>}
              <ShareButton className="hov btn-sec" text={t('collection.shareText', { name: c.name })} url={collectionLink(c.code)} label={t('creator.share')} />
            </section>
            {c.missions.length === 0 && <Empty icon="creator" text={t('collection.empty')} />}
            <ol className="review-list">
              {c.missions.map((m, i) => (
                <li key={m.code}>
                  <button className="tap ui-row" onClick={() => goTo('puzzle', `${m.code}/c-${c.code}`)}>
                    <span className="ui-ico m-creator">{i + 1}</span>
                    <span className="ui-row-text"><b>{m.name}</b>{m.author && m.author !== c.author && <small>{m.author}</small>}</span>
                    {m.stars !== null && <Stars count={m.stars} size={16} />}
                  </button>
                </li>
              ))}
            </ol>
            {c.mine && (
              <div className="v2-row">
                <button className="link-btn" onClick={() => setEditing(true)}>{t('collection.edit')}</button>
                {sure
                  ? <><button className="link-btn" disabled={remove.isPending} onClick={() => remove.mutate()}>{t('lab.deleteSure')}</button><button className="link-btn" onClick={() => setSure(false)}>{t('common.cancel')}</button></>
                  : <IconButton icon="trash" label={t('collection.delete')} onClick={() => setSure(true)} />}
                {remove.isError && <p className="form-error" role="alert">{remove.error.message}</p>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Nom et missions : les siennes et celles de la bibliothèque, dans l'ordre où on les touche. */
function Composer({ collection, onSaved }: { collection?: Collection; onSaved: (c: Collection) => void }) {
  const { t } = useTrans()
  const mine = useCreations()
  const library = useLibrary()
  const [name, setName] = useState(collection?.name ?? '')
  const [picked, setPicked] = useState(() => collection?.missions.map((m) => m.code) ?? [])
  const save = useMutation({
    mutationFn: () => api<Collection>(`/collections${collection ? `/${collection.code}` : ''}`, { method: collection ? 'PUT' : 'POST', body: { name, puzzles: picked } }),
    onSuccess: onSaved,
  })
  const own = mine.data?.filter((m) => m.status !== 'hidden') ?? []
  const known = new Set(own.map((m) => m.code))
  // Missions déjà choisies mais absentes des pages chargées : elles restent affichées, donc retirables
  const others = [...(collection?.missions ?? []), ...(library.data ?? [])].filter((m) => !known.has(m.code) && known.add(m.code))
  const toggle = (code: string) => setPicked((all) => (all.includes(code) ? all.filter((x) => x !== code) : [...all, code]))
  const chip = (m: { code: string; name: string }) => {
    const at = picked.indexOf(m.code)
    return <button key={m.code} type="button" className={`tap adm-chip${at >= 0 ? ' on' : ''}`} aria-pressed={at >= 0} disabled={at < 0 && picked.length >= MAX} onClick={() => toggle(m.code)}>{at >= 0 && `${at + 1}. `}{m.name}</button>
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  return (
    <form className="v2-panel" onSubmit={submit}>
      <label className="v2-field">{t('collection.name')}<input className="v2-input" value={name} required minLength={2} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t('collection.placeholder')} autoComplete="off" /></label>
      <p>{t('collection.pick', { min: MIN, max: MAX })}</p>
      {own.length > 0 && <><h2>{t('creator.mine')}</h2><div className="adm-chips">{own.map(chip)}</div></>}
      {others.length > 0 && <><h2>{t('creator.library')}</h2><div className="adm-chips">{others.map(chip)}</div></>}
      {library.hasNextPage && <button type="button" className="link-btn" disabled={library.isFetchingNextPage} onClick={() => library.fetchNextPage()}>{t('creator.more')}</button>}
      <button className="hov btn-primary ui-wide" disabled={picked.length < MIN || save.isPending}>{t('admin.event.save')}</button>
      {save.isError && <p className="form-error" role="alert">{save.error.message}</p>}
    </form>
  )
}
