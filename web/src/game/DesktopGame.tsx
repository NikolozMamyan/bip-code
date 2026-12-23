import { AccountMenu } from '../components/AccountMenu'
import { BipLogo } from '../components/Icons'
import type { AuthMode } from '../components/AuthDialog'
import { useState } from 'react'
import { SoundToggle } from '../components/SoundToggle'
import { MusicToggle } from '../components/MusicToggle'
import { useTrans } from '../i18n/useTrans'
import { SPEED_KEYS, SPEEDS } from './blocks'
import { Board } from './Board'
import { BoardText } from './BoardText'
import { SkipToBlocks } from './GameVoice'
import { LevelNav } from './LevelNav'
import { LevelPicker } from './LevelPicker'
import { BlockCount, ConceptCard, ConsoleCard, Hints, MemoryCard, ObjectivesCard } from './Panels'
import { Palette, ProgramList } from './ProgramEditor'
import { GuideHand } from './GuideHand'
import { Icon } from '../hub/ui'
import { ClearButton, Hearts, ObjectivePill, SessionTitle, ShortcutHelp, UndoRedo } from './GameTools'
import { useShortcuts } from './useShortcuts'
import { Bubble, FailOverlay, WinOverlay } from './StageOverlay'
import type { Tutorial } from './useTutorial'
import { StageBackdrop } from './StageBackdrop'
import { goTo } from '../hub/useScreen'
import { useFitScale } from './useFitScale'
import { useWinShown } from './useDelayed'

/** Mise en page ordinateur / tablette large (maquette Main.dc.html). */
export function DesktopGame({ g, guest, onAuth, onHelp }: { g: Tutorial; guest: boolean; onAuth: (m: AuthMode) => void; onHelp: () => void }) {
  const { t, tm } = useTrans()
  const level = g.level!
  const def = g.def!
  const c = level.content
  const { run } = g
  const [picker, setPicker] = useState(false)
  // Mode concentration : seulement la scène et le programme
  const [focus, setFocus] = useState(() => localStorage.getItem('bipcode.focus') === '1')
  const toggleFocus = () => setFocus((on) => { localStorage.setItem('bipcode.focus', on ? '0' : '1'); return !on })
  useShortcuts(g, toggleFocus)
  const [zoom, setZoom] = useState(1)
  const bd = g.boardDef!
  // Plateau agrandi jusqu'à 1,7× : sur grand écran, Bip et les cases ne doivent pas paraître perdus
  const { ref: stageRef, scale } = useFitScale(bd.map[0].length, bd.map.length, 48, 150, 1.7)
  // La victoire se fête d'abord sur le plateau (confettis, danse), puis la carte s'affiche
  const showWin = useWinShown(run.outcome === 'win', g.save.state === 'saved' || g.save.state === 'error')
  const failed = run.outcome === 'fail' || run.outcome === 'partial'
  const nOk = g.checks.filter((x) => x.ok).length
  const runLabel = g.busy ? t('game.running') : run.frames && !run.outcome && run.fi > 0 ? t('game.continue') : t('game.run')

  return (
    <div className={`app app-game${focus ? ' focus' : ''}`}>
      <SkipToBlocks />
      <header className="topbar">
        <button className="hov brand brand-btn" onClick={() => goTo('home')} title={t('hub.menu')}>
          <div className="brand-logo"><BipLogo /></div>
          <div className="brand-text">
            <span className="brand-name">Bip·Code</span>
            <span className="brand-tag">{g.session?.title ?? g.brand}</span>
          </div>
        </button>
        {g.session ? <SessionTitle g={g} /> : <LevelNav levels={g.levels} current={g.L} stars={g.stars} isOpen={(i) => g.isOpen(g.track, i)} onSelect={(i) => g.goLevel(i)} />}
        <div className="topbar-right">
          {!g.session && <div className="score">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" fill="#FFD25E" /></svg>
            <span className="score-num">{g.totalStars}</span>
            <span className="score-max">{t('game.stars', { max: g.levels.length * 3 })}</span>
          </div>}
          <button className="hov btn-map" onClick={() => (g.session ? g.session.onBack() : setPicker(true))}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" /></svg>
            {g.session ? t('common.back') : t('picker.open')}
          </button>
          <MusicToggle />
          <SoundToggle />
          <AccountMenu onAuth={onAuth} compact />
        </div>
      </header>

      <main className="layout">
        <aside className="mission" aria-label={t('mission.aria')}>
          <section className="card card-intro">
            {c.concept && <span className="lv-badge" style={{ background: c.color }}>{t('mission.badge', { num: c.num, concept: c.concept })}</span>}
            <h1 tabIndex={-1} data-start>{c.name}</h1>
            <p className="lv-mission">{c.mission}</p>
          </section>
          <ObjectivesCard g={g} />
          <ConceptCard g={g} />
          {g.level!.content.hints.length > 0 && <section className="card card-hints"><Hints g={g} /></section>}
        </aside>

        <section className="scene" aria-label={t('game.scene')}>
          <div className="stage-wrap">
            <div className={`stage sky${failed ? ' stage-fail' : ''}`} ref={stageRef}>
              <StageBackdrop key={g.slug} theme={g.scene} color={c.color} seed={g.slug} />
              <div className="stage-tags">
                {g.checks.length > 0 && <span className={`pill obj-pill${nOk === g.checks.length ? ' done' : ''}`}><ObjectivePill g={g} /></span>}
                <span className="pill pill-sector">{c.sector}</span>
                {g.session?.hearts !== undefined && <Hearts n={g.session.hearts} />}
                {def.worlds.length > 1 && (
                  <span className="pill pill-gold">{t('game.draw', { n: g.worldIndex + 1, total: def.worlds.length })}</span>
                )}
              </div>
              <BlockCount g={g} />

              <BoardText def={bd} world={g.world} frame={g.frame} />
              <Board
                key={`${g.slug}-${g.worldIndex}`}
                def={bd}
                world={g.world}
                frame={g.frame}
                moveMs={Math.round(SPEEDS[g.speed] * 0.8)}
                fx={run.outcome === 'win' ? 'win' : g.frame?.fx ?? ''}
                fxKey={`${run.fi}|${run.outcome}`}
                scale={scale * zoom}
                ghost={g.ghost}
                turning={g.turning}
                mood={g.mood}
              />

              {!run.outcome && <Bubble text={tm(g.say)} kind={g.sayKind} />}
              {(run.outcome === 'fail' || run.outcome === 'partial') && (
                <FailOverlay title={run.failTitle} msg={run.msg} partial={run.outcome === 'partial'} onSeeCase={g.seeCase} onFix={g.reset} />
              )}
              {showWin && (
                <WinOverlay
                  stars={g.winStars}
                  blockCount={g.count}
                  optimal={level.optimalBlocks}
                  learned={c.learned}
                  {...g.win}
                  save={g.save.state}
                  saveError={g.save.error || t('game.saveError')}
                  guest={guest}
                  onReplay={g.reset}
                  onNext={g.next}
                  onRetrySave={g.retrySave}
                  onCreateAccount={() => onAuth('register')}
                />
              )}
            </div>
          </div>

          <div className="controls">
            <button className="hov btn-run" data-guide="run" onClick={g.start} aria-disabled={g.busy}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z" fill="#14240A" /></svg>
              {runLabel}
            </button>
            <button className="hov btn-sec" onClick={g.step} aria-disabled={g.busy} aria-label={t('game.step')} title={t('game.step')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5FD3FF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 5l8 7-8 7z" /><path d="M17 5v14" /></svg>
              {t('mobile.step')}
            </button>
            <button className="hov btn-sec only" onClick={g.reset} aria-label={t('game.reset')} title={t('game.reset')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FF9A7E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.7" /><path d="M4 4v5h5" /></svg>
            </button>
            <div className="spacer" />
            <div className="zoom" role="group" aria-label={t('game.zoom')}>
              <button className="tap tool-btn" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))} aria-label={t('game.zoomOut')}>−</button>
              <button className="tap tool-btn" onClick={() => setZoom((z) => Math.min(2, z + 0.2))} aria-label={t('game.zoomIn')}>+</button>
            </div>
            <button className={`tap tool-btn${focus ? ' on' : ''}`} onClick={toggleFocus} aria-pressed={focus} aria-label={t('game.focus')} title={t('game.focusHint')}><Icon name="focus" size={18} /></button>
            <ShortcutHelp />
            <div className="speed" role="group" aria-label={t('game.speed')}>
              {SPEED_KEYS.map((k, i) => (
                <button key={k} className={`speed-btn${g.speed === i ? ' on' : ''}`} onClick={() => g.setSpeed(i)} aria-pressed={g.speed === i} aria-label={`${i + 1}× ${t(`game.speeds.${k}`)}`} title={t(`game.speeds.${k}`)}>
                  {i + 1}×
                </button>
              ))}
            </div>
          </div>

          <div className="panels">
            <MemoryCard g={g} />
            {!g.written && <ConsoleCard g={g} />}
          </div>
        </section>

        <aside className="program" aria-label={t('program.aria')}>
          <div className="program-head">
            <span className="program-title">{t('program.title')}</span>
            {!g.written && <><UndoRedo g={g} /><ClearButton g={g} /></>}
          </div>
          {!g.written && (
            <div className="palette-wrap">
              <Palette palette={def.palette} busy={g.busy} onAdd={g.actions.add} onHelp={onHelp} onHover={g.hoverTurn} />
            </div>
          )}
          {g.target && (
            <div className="target-info">
              <span>{t('program.targetPrefix')} <b>{tm(g.targetLabel)}</b></span>
              <button className="link-btn" onClick={() => g.actions.setTarget(null)} disabled={g.busy}>{t('mobile.toEnd')}</button>
            </div>
          )}
          <div className="prog-scroll">
            <ProgramList prog={g.prog} target={g.target} activeId={g.frame?.active ?? null} busy={g.busy} actions={g.actions} emptyText={t('program.emptyText')} trail={g.trail} errId={g.errId} palette={def.palette} conds={def.conds} breakpoints={g.breakpoints} written={g.written} />
          </div>
        </aside>
      </main>
      {picker && <LevelPicker g={g} onClose={() => setPicker(false)} />}
      <GuideHand g={g} />
    </div>
  )
}
