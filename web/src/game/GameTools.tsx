import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTrans } from '../i18n/useTrans'
import type { Tutorial } from './useTutorial'

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

/** Annuler / rétablir la dernière modification du programme. */
export function UndoRedo({ g }: { g: Tutorial }) {
  const { t } = useTrans()
  return (
    <span className="undo-redo">
      <button className="tap tool-btn" onClick={g.undo} disabled={!g.canUndo} aria-label={t('program.undo')} title={`${t('program.undo')} (Ctrl+Z)`}><Icon d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></button>
      <button className="tap tool-btn" onClick={g.redo} disabled={!g.canRedo} aria-label={t('program.redo')} title={`${t('program.redo')} (Ctrl+Y)`}><Icon d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" /></button>
    </span>
  )
}

/** Vies restantes (Survie). */
export function Hearts({ n }: { n: number }) {
  const { t } = useTrans()
  return <span className="pill hearts" role="img" aria-label={t('infinite.hearts', { count: n })}>{'♥'.repeat(n)}<s>{'♥'.repeat(Math.max(0, 3 - n))}</s></span>
}

/** Titre d'une mission hors parcours, à la place de la barre des niveaux. */
export function SessionTitle({ g }: { g: Tutorial }) {
  const s = g.session!
  return (
    <div className="session-title">
      <b>{s.title}</b>
      <span>{g.level!.content.name}</span>
      {s.onReport && <Report send={s.onReport} />}
      {s.sandbox && <Bench g={g} sandbox={s.sandbox} />}
    </div>
  )
}

/** Labo : enregistrer le projet et télécharger son programme. */
function Bench({ g, sandbox }: { g: Tutorial; sandbox: NonNullable<NonNullable<Tutorial['session']>['sandbox']> }) {
  const { t } = useTrans()
  const save = useMutation({ mutationFn: () => sandbox.save(g.prog).then(() => g.prog) })
  const saved = save.isSuccess && save.data === g.prog
  return (
    <span className="bench-tools">
      <button className="link-btn" disabled={save.isPending || saved} onClick={() => save.mutate()}>{t(saved ? 'lab.saved' : 'common.save')}</button>
      <button className="link-btn" disabled={!g.prog.length} onClick={() => sandbox.download(g.prog)}>{t('lab.download')}</button>
      {save.isError && <small role="alert">{save.error.message}</small>}
    </span>
  )
}

const KEYS = [['Ctrl + Enter', 'run'], ['N', 'step'], ['R', 'reset'], ['Ctrl + Z', 'undo'], ['Ctrl + Y', 'redo'], ['F', 'focus']]

/** Rappel des raccourcis clavier. */
export function ShortcutHelp() {
  const { t } = useTrans()
  return (
    <details className="keys-help">
      <summary className="tap tool-btn" aria-label={t('keys.title')} title={t('keys.title')}>⌨</summary>
      <div className="keys-pop">
        <b>{t('keys.title')}</b>
        <dl>{KEYS.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{t(`keys.${what}`)}</dd></div>)}</dl>
      </div>
    </details>
  )
}

function Report({ send }: { send: () => Promise<unknown> }) {
  const { t } = useTrans()
  const [done, setDone] = useState(false)
  return <button className="link-btn session-report" disabled={done} onClick={() => send().then(() => setDone(true), () => {})}>{t(done ? 'creator.reported' : 'creator.report')}</button>
}
