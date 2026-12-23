import { useEffect, useRef } from 'react'
import { useTrans } from '../i18n/useTrans'
import { Icon, Info } from '../hub/ui'
import type { Tutorial } from './useTutorial'

/** Blocs de contenu communs aux mises en page ordinateur et mobile. */

export function ConceptCard({ g }: { g: Tutorial }) {
  const { t } = useTrans()
  const c = g.level!.content
  if (!c.conceptText) return null
  // Replié une fois le niveau réussi, pour laisser la place au reste
  return (
    <details key={g.slug} className="card card-concept" open={!g.stars[g.slug]}>
      <summary className="concept-head">
        <span className="concept-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2A2010" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 18h6" />
            <path d="M10 21h4" />
            <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
          </svg>
        </span>
        <div className="concept-titles">
          <span className="label">{t('mission.concept')}</span>
          <span className="concept-title">{c.conceptTitle}</span>
        </div>
        <svg className="concept-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A9A3D9" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <p className="concept-text">{c.conceptText}</p>
      <div className="example mono">
        {c.example.map((e, i) => (
          <div key={i} style={{ paddingLeft: e.d * 22 }}>{e.t}</div>
        ))}
      </div>
    </details>
  )
}

export function ObjectivesCard({ g }: { g: Tutorial }) {
  const { t } = useTrans()
  const ok = g.checks.filter((c) => c.ok).length
  const all = ok === g.checks.length
  if (!g.checks.length) return null
  return (
    <section className={`card card-objectives${all ? ' done' : ''}`}>
      <div className="obj-head">
        <span className="obj-title">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /></svg>
          {t('mission.objectives')}
        </span>
        <span className="obj-count">{ok}/{g.checks.length}</span>
      </div>
      <span className="obj-bar" aria-hidden="true"><i style={{ width: `${(ok / Math.max(1, g.checks.length)) * 100}%` }} /></span>
      {g.checks.map((check, i) => (
        <div key={i} className="check">
          <span className={`check-box${check.ok ? ' ok' : ''}`}>
            {check.ok && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#14240A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 12l5 5L20 6" />
              </svg>
            )}
          </span>
          <span className={`check-text${check.ok ? ' ok' : ''}`}>{check.t}</span>
        </div>
      ))}
    </section>
  )
}

export function Hints({ g }: { g: Tutorial }) {
  const { t } = useTrans()
  const hints = g.level!.content.hints
  const all = g.hintsShown >= hints.length
  if (!hints.length) return null
  return (
    <>
      <button className="hov tap btn-hint" onClick={g.showHint} disabled={all}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFD25E" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
          <path d="M12 17h.01" />
        </svg>
        {all ? t('mission.allHints') : t('mission.hint', { n: g.hintsShown + 1, total: hints.length })}
      </button>
      {hints.slice(0, g.hintsShown).map((h, i) => (
        <div key={i} className="hint pop">
          <span className="hint-n">{i + 1}</span>
          <span className="hint-t">{h}</span>
        </div>
      ))}
    </>
  )
}

export function MemoryCard({ g }: { g: Tutorial }) {
  const { t } = useTrans()
  return (
    <section className="panel panel-memory" aria-label={t('game.memory')}>
      <div className="panel-head">
        <span className="label">{t('game.memory')}</span>
        <Info text={t('game.memoryEmpty')} />
      </div>
      {g.mem.length === 0 ? (
        <span className="mem-empty"><Icon name="box" size={26} />{t('game.memoryNone')}</span>
      ) : (
        <div className="mem-list">
          {g.mem.map((m) => (
            <div key={m.name} className="mem pop">
              <span className="mem-name" style={{ background: m.tag }}>{m.name}</span>
              <span className="mem-val" style={{ borderColor: m.tag }}>{m.val}</span>
              <span className="mem-kind">{t(m.kind)}</span>
              {m.before.length > 0 && <span className="mem-before" title={t('game.memoryBefore')}>{m.before.join(' → ')} →</span>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function ConsoleCard({ g }: { g: Tutorial }) {
  const { t, tm } = useTrans()
  const ref = useRef<HTMLDivElement>(null)
  // Le terminal défile dans son propre cadre : la page ne bouge plus
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [g.logLines.length, g.run.fi])
  return (
    <section className="panel panel-console" aria-label={t('game.console')}>
      <span className="label">{t('game.console')}</span>
      <div className="console mono" ref={ref}>
        {g.logLines.length === 0 ? (
          <div style={{ color: '#948DCB' }}>&gt; {t('game.consoleReady')}</div>
        ) : (
          g.logLines.map((m, i) => (
            <div key={i} style={{ color: i === g.logLines.length - 1 ? '#B6F36B' : '#C9C4EE' }}>&gt; {tm(m)}</div>
          ))
        )}
      </div>
    </section>
  )
}

export function BlockCount({ g, className = 'pill pill-count' }: { g: Tutorial; className?: string }) {
  const { t } = useTrans()
  return (
    <span className={className} style={{ color: g.over ? '#FF7E67' : '#C9C4EE' }}>
      <Icon name="blocks" size={14} />
      {g.maxBlocks !== null ? t(g.written ? 'game.linesMax' : 'game.blocksMax', { count: g.count, max: g.maxBlocks }) : t(g.written ? 'game.lines' : 'game.blocks', { count: g.count })}
    </span>
  )
}
