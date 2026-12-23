import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTrans } from '../i18n/useTrans'
import { keepIds, parsePython, signature, type PyError, type PyNames } from './pyParse'
import { textOf, tokens, toPython } from './python'
import type { BlockKind, CondKey, Program } from './types'

/** Mission à écrire : le texte du joueur fait foi (noms, commentaires), sans blocs à côté. */
export interface Written {
  text: string
  /** code de départ de la mission */
  start: string
  onText: (text: string, error: PyError | null, names: PyNames) => void
}

interface Props {
  written?: Written
  prog: Program
  palette: BlockKind[]
  conds: CondKey[]
  busy: boolean
  activeId: string | null
  trail?: Set<string>
  errId?: string | null
  breakpoints: Set<string>
  onChange: (prog: Program) => void
  onBreakpoint: (id: string) => void
}

/** Signes difficiles à trouver sur un clavier de téléphone. */
const SIGNS = ['()', ':', '=', '[]', '_', '"', '+', '-', '>', '<']

/**
 * Le programme en Python, modifiable. Chaque texte correct devient aussitôt des blocs ; tant qu'une ligne est fausse,
 * elle est expliquée et Bip garde la dernière version correcte.
 */
export function PythonEditor({ written, prog, palette, conds, busy, activeId, trail, errId, breakpoints, onChange, onBreakpoint }: Props) {
  const { t, tm } = useTrans()
  const sig = signature(prog)
  const free = !!written
  const area = useRef<HTMLTextAreaElement>(null)
  const [doc, setDoc] = useState<{ text: string; sig: string; error: PyError | null }>(() => {
    if (!written) return { text: textOf(prog), sig, error: null }
    const res = parsePython(written.text, { palette, conds, free })
    return { text: written.text, sig, error: res.ok ? null : res.error }
  })
  // Programme changé ailleurs (palette, annuler…) : le texte suit
  if (!free && doc.sig !== sig) setDoc({ text: textOf(prog), sig, error: null })

  const write = (text: string) => {
    const res = parsePython(text, { palette, conds, free })
    written?.onText(text, res.ok ? null : res.error, res.ok ? res.names : {})
    if (!res.ok) return setDoc({ text, sig, error: res.error })
    const next = signature(res.prog)
    setDoc({ text, sig: next, error: null })
    if (next !== sig) onChange(keepIds(res.prog, prog))
  }

  /** Écrit à la place du curseur, par le navigateur : Ctrl+Z annule aussi dans le texte. */
  const type = (el: HTMLTextAreaElement, s: string) => {
    const { selectionStart: a, selectionEnd: b, value } = el
    if (!document.execCommand('insertText', false, s)) write(value.slice(0, a) + s + value.slice(b))
  }
  const sign = (s: string) => {
    const el = area.current
    if (!el || busy) return
    el.focus()
    type(el, s)
    // Entre les deux parenthèses
    if (s === '()' || s === '[]') el.setSelectionRange(el.selectionStart - 1, el.selectionStart - 1)
  }
  const restart = () => {
    const el = area.current
    if (!el || busy) return
    el.focus()
    el.select()
    type(el, written!.start)
  }
  // Le code de départ peut déjà contenir une erreur : le jeu doit la connaître avant la première touche
  useEffect(() => {
    if (!written) return
    const res = parsePython(doc.text, { palette, conds, free: true })
    written.onText(doc.text, res.ok ? null : res.error, res.ok ? res.names : {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une fois, à l'ouverture
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    const { selectionStart: a, value } = el
    const insert = (s: string) => {
      e.preventDefault()
      type(el, s)
    }
    if (e.key === 'Escape') el.blur()
    else if (e.key === 'F9') {
      const id = idOf.get(value.slice(0, a).split('\n').length - 1)
      if (id) onBreakpoint(id)
      e.preventDefault()
    }
    else if (e.key === 'Tab' && !e.shiftKey) insert('    ')
    else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a)
      const indent = /^\s*/.exec(line)![0]
      insert(`\n${indent}${line.trimEnd().endsWith(':') ? '    ' : ''}`)
    }
  }

  // Identifiant du bloc de chaque ligne : les lignes vides, commentaires, « else » et « pass » n'en ont pas
  const ids = toPython(prog).filter((l) => l.id).map((l) => l.id!)
  const lines = doc.text.split('\n')
  const idOf = new Map<number, string>()
  if (!doc.error) {
    lines.map((l, i) => ({ s: l.trim(), i })).filter(({ s }) => s && !s.startsWith('#') && !/^(else\s*:|pass\b)/.test(s)).forEach(({ i }, n) => { if (ids[n]) idOf.set(i, ids[n]) })
  }
  const cls = (id: string | null, n: number) =>
    `py-line${id && id === activeId ? ' act' : ''}${(id && id === errId) || doc.error?.line === n ? ' err' : ''}${id && trail?.has(id) && id !== activeId ? ' done' : ''}`

  return (
    <>
      {!written && <p className="py-note">{t('program.pyNote')}</p>}
      <div className="py-edit">
        <pre className="py-code" aria-hidden="true">
          {lines.map((l, i) => {
            const id = idOf.get(i) ?? null
            return (
              <span key={i} className={cls(id, i + 1)}>
                <span className={`py-ln${id && breakpoints.has(id) ? ' bp' : ''}`} onClick={() => id && onBreakpoint(id)} title={id ? t('program.breakpoint') : undefined}>{i + 1}</span>
                {/^\s*#/.test(l) ? <span className="py-cm">{l}</span> : tokens(l).map((tk, j) => <span key={j} className={tk.c}>{tk.t}</span>)}
                {'​'}
              </span>
            )
          })}
        </pre>
        <textarea
          ref={area} className="py-input" value={doc.text} onChange={(e) => write(e.target.value)} onKeyDown={onKeyDown} readOnly={busy} rows={Math.max(4, lines.length)} wrap="off"
          spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" aria-label={t('program.pyLabel')} aria-invalid={!!doc.error} aria-describedby="py-status"
        />
      </div>
      {written && (
        <div className="py-signs" role="group" aria-label={t('py.signs')}>
          <button className="tap" onPointerDown={(e) => e.preventDefault()} onClick={() => sign('    ')} aria-label={t('py.indentKey')} title={t('py.indentKey')}>⇥</button>
          {SIGNS.map((s) => <button key={s} className="tap" onPointerDown={(e) => e.preventDefault()} onClick={() => sign(s)}>{s}</button>)}
          <button className="tap py-restart" onClick={restart} aria-label={t('py.restart')} title={t('py.restart')}>↺</button>
        </div>
      )}
      <p id="py-status" className={`py-status${doc.error ? ' bad' : ''}`} role="status">
        {doc.error ? <><b>{t('py.line', { n: doc.error.line })}</b> {tm(doc.error.msg)} {!written && <span>{t('py.kept')}</span>}</> : t('py.ok')}
      </p>
      <details className="py-help" open={free || undefined}>
        <summary>{t('py.helpTitle')}</summary>
        <ul>
          {palette.map((b) => <li key={b}><code>{toPython([{ id: '', k: b, n: 2, v: b === 'item' || b === 'setr' ? 0 : 42, op: '+', l: [2, 3, 1], c: b === 'loopwhile' ? 'notArr' : conds[0] }])[0].text}</code> {t(`blocks.${b}.desc`)}</li>)}
        </ul>
        <p>{t('py.helpKeys')}</p>
      </details>
    </>
  )
}
