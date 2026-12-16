import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type FormEvent } from 'react'
import { api } from '../api/client'
import type { Project, Puzzle } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { TutorialGame } from '../game/TutorialGame'
import type { PuzzleSession } from '../game/useTutorial'
import { useTrans } from '../i18n/useTrans'
import { HubTop } from './HubTop'
import { downloadText, LAB, standalonePython, TERRAINS, type Terrain } from './lab'
import { goTo } from './useScreen'
import { Icon, IconButton } from './ui'

/** Labo : programmer sans objectif, garder ses projets et les emporter en Python. */
export function LabScreen({ code }: { code: string }) {
  const { t } = useTrans()
  const { user } = useAuth()
  const list = useQuery({ queryKey: ['projects', user?.id], queryFn: () => api<{ projects: Project[] }>('/projects').then((r) => r.projects) })
  const open = code ? list.data?.find((p) => p.code === code) : undefined
  if (open) return <Bench key={code} project={open} />
  return (
    <div className="hub lab">
      <HubTop title={t('lab.title')} info={t('lab.intro')} />
      <div className="hub-scroll">
        {list.isError && <p className="form-error">{list.error.message} <button className="link-btn" onClick={() => list.refetch()}>{t('common.retry')}</button></p>}
        <NewProject />
        {!!list.data?.length && <h2 className="ui-h">{t('lab.mine')}</h2>}
        {list.data?.map((p) => <Row key={p.code} p={p} />)}
      </div>
    </div>
  )
}

function NewProject() {
  const { t } = useTrans()
  const client = useQueryClient()
  const { user } = useAuth()
  const [name, setName] = useState('')
  const [terrain, setTerrain] = useState<Terrain>('room')
  const create = useMutation({
    mutationFn: () => api<Project>('/projects', { method: 'POST', body: { name, terrain } }),
    onSuccess: (p) => {
      client.setQueryData<Project[]>(['projects', user?.id], (all = []) => [p, ...all])
      goTo('lab', p.code)
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate()
  }
  return (
    <form className="v2-panel" onSubmit={submit}>
      <h2>{t('lab.new')}</h2>
      <label className="v2-field">{t('lab.name')}
        <input className="v2-input" value={name} minLength={2} maxLength={40} required onChange={(e) => setName(e.target.value)} placeholder={t('lab.placeholder')} autoComplete="off" />
      </label>
      <div className="ui-tiles small three" role="group" aria-label={t('lab.terrain')}>
        {TERRAINS.map((k) => (
          <button key={k} type="button" className={`tap ui-tile flat${terrain === k ? ' on' : ''}`} aria-pressed={terrain === k} onClick={() => setTerrain(k)}>
            <Icon name={k} size={30} /><b>{t(`lab.terrains.${k}`)}</b>
          </button>
        ))}
      </div>
      <button className="hov btn-primary ui-wide" disabled={create.isPending}><Icon name="plus" size={20} />{t('lab.create')}</button>
      {create.isError && <p className="form-error" role="alert">{create.error.message}</p>}
    </form>
  )
}

function Row({ p }: { p: Project }) {
  const { t, locale } = useTrans()
  const client = useQueryClient()
  const [sure, setSure] = useState(false)
  const remove = useMutation({
    mutationFn: () => api(`/projects/${p.code}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['projects'] }),
  })
  return (
    <div className="ui-item">
      <button className="tap ui-item-main" onClick={() => goTo('lab', p.code)}>
        <span className="ui-ico m-lab"><Icon name={p.terrain} /></span>
        <span className="ui-row-text"><b>{p.name}</b><small>{new Date(p.updatedAt).toLocaleDateString(locale)}</small></span>
      </button>
      {sure
        ? <><button className="link-btn" disabled={remove.isPending} onClick={() => remove.mutate()}>{t('lab.deleteSure')}</button><button className="link-btn" onClick={() => setSure(false)}>{t('common.cancel')}</button></>
        : <IconButton icon="trash" label={t('lab.delete')} onClick={() => setSure(true)} />}
      {remove.isError && <p className="form-error">{remove.error.message}</p>}
    </div>
  )
}

function Bench({ project }: { project: Project }) {
  const { t } = useTrans()
  const client = useQueryClient()
  // Le projet reste celui de l'ouverture : l'enregistrer ne doit pas remonter l'écran
  const [p] = useState(project)
  const session = useMemo<PuzzleSession>(() => {
    const intro = t('lab.benchIntro')
    const puzzle: Puzzle = {
      slug: `lab-${p.code}`, track: 'tutorial', position: 1, optimalBlocks: 60, maxBlocks: null, definition: LAB[p.terrain], source: 'lab', mode: null, family: null, difficulty: 1,
      result: p.program.length ? { stars: 0, blocks: 0, cost: 0, program: p.program, completions: 0 } : null,
      content: { num: '⚗', concept: '', name: p.name, sector: t(`lab.terrains.${p.terrain}`), color: '#B9A6FF', intro, mission: t(`lab.missions.${p.terrain}`), conceptTitle: '', conceptText: '', example: [], learned: '', hints: [], checks: [] },
    }
    return {
      puzzle,
      title: t('lab.title'),
      nextLabel: t('common.back'),
      onNext: () => goTo('lab', '', true),
      onBack: () => goTo('lab', '', true),
      sandbox: {
        save: async (program) => {
          await api(`/projects/${p.code}`, { method: 'PATCH', body: { program } })
          client.invalidateQueries({ queryKey: ['projects'] })
        },
        download: (program) => downloadText(`bipcode_${p.code.toLowerCase()}.py`, standalonePython(p.name, p.terrain, program)),
      },
    }
  }, [p, t, client])
  return <TutorialGame session={session} />
}
