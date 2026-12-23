import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { goTo } from '../hub/useScreen'
import type { AuthMode } from '../components/AuthDialog'
import { LockIcon } from '../components/Icons'
import { SoundToggle } from '../components/SoundToggle'
import { MusicToggle } from '../components/MusicToggle'
import { useTrans } from '../i18n/useTrans'
import { SPEED_KEYS, SPEEDS } from './blocks'
import { Board } from './Board'
import { BoardText } from './BoardText'
import { SkipToBlocks } from './GameVoice'
import { BlockCount, ConceptCard, ConsoleCard, Hints, MemoryCard, ObjectivesCard } from './Panels'
import { LevelPicker } from './LevelPicker'
import { Palette, ProgramList } from './ProgramEditor'
import { GuideHand } from './GuideHand'
import { Icon } from '../hub/ui'
import { ClearButton, Hearts, ObjectivePill, SessionTitle, UndoRedo } from './GameTools'
import { Bubble, FailOverlay, WinOverlay } from './StageOverlay'
import type { Tutorial } from './useTutorial'
import { StageBackdrop } from './StageBackdrop'
import { useFitScale } from './useFitScale'
import { useWinShown } from './useDelayed'
import { revealInScroller } from './scroll'

/** Mise en page téléphone (maquette Mobile.dc.html) : scène en haut, onglets, barre d'actions au pouce. */

type Tab = 'prog' | 'mission' | 'mem'

const TAB_ICONS: Record<Tab, string> = {
  prog: 'M8 6l-6 6 6 6M16 6l6 6-6 6',
  mission: 'M5 21V4M5 4h12l-2.5 4 2.5 4H5',
  mem: 'M4 9h16v11H4zM4 9l2-4h12l2 4M10 13h4',
}

const tick = () => {
  if ('vibrate' in navigator) navigator.vibrate(8)
}

export function MobileGame({ g, guest, onAuth, onHelp }: { g: Tutorial; guest: boolean; onAuth: (m: AuthMode) => void; onHelp: () => void }) {
  const { t, tm } = useTrans()
  const level = g.level!
  const def = g.def!
  const bd = g.boardDef!
  const c = level.content
  // Scène agrandie : plus de place au plateau, moins au programme
  const [tall, setTall] = useState(() => localStorage.getItem('bipcode.tall') === '1')
  const toggleTall = () => setTall((on) => { localStorage.setItem('bipcode.tall', on ? '0' : '1'); return !on })
  const { run } = g
  // Onglet choisi pour le niveau affiché ; chaque niveau s'ouvre sur le code (Bip résume la mission dans sa bulle).
  const [tabState, setTabState] = useState<{ tab: Tab; v: number }>(() => ({ tab: 'prog', v: g.levelVersion }))
  const tab: Tab = tabState.v === g.levelVersion ? tabState.tab : 'prog'
  const setTab = (next: Tab) => setTabState({ tab: next, v: g.levelVersion })
  const { ref: stageRef, scale } = useFitScale(bd.map[0].length, bd.map.length, 16, 44, 1.6)
  const [picker, setPicker] = useState(false)
  // Bulle de Bip : dépliée à chaque nouveau message, repliée dès qu'on code (ou au toucher)
  const sayText = tm(g.say)
  const [closedFor, setClosedFor] = useState<string | null>(null)
  const bubbleOpen = closedFor !== sayText
  const stripRef = useRef<HTMLElement>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  // Nouveau niveau : on remonte en haut des onglets
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [g.levelVersion])

  // Garde le niveau courant visible dans la barre (10 niveaux ne tiennent pas sur un téléphone)
  useEffect(() => {
    const strip = stripRef.current
    const cur = strip?.querySelector<HTMLElement>('[data-current]')
    if (strip && cur) strip.scrollTo({ left: cur.offsetLeft - strip.clientWidth / 2 + cur.clientWidth / 2, behavior: 'smooth' })
  }, [g.track, g.L])

  const failed = run.outcome === 'fail' || run.outcome === 'partial'
  const showWin = useWinShown(run.outcome === 'win', g.save.state === 'saved' || g.save.state === 'error')
  // Pendant la fête, le bas de l'écran ne bouge pas : le bouton et la palette ne reviennent qu'une fois la carte fermée
  const running = g.busy || run.outcome === 'win'
  // Pas à pas en cours : Bip est arrêté au milieu du programme
  const paused = !g.busy && !!run.frames && !run.outcome && run.fi > 0
  const runLabel = running ? t('mobile.stop') : paused ? t('game.continue') : t('game.run')
  const nOk = g.checks.filter((x) => x.ok).length

  // Un seul gros bouton : Lancer ⇄ Stop (comme le bouton lecture des jeux de puzzle de code)
  const play = () => {
    if (running) return g.reset()
    if (tab === 'mission') setTab('prog')
    g.start()
  }
  const fix = () => {
    g.reset()
    setTab('prog')
  }
  const add: typeof g.actions.add = (k) => {
    tick()
    setClosedFor(sayText)
    g.actions.add(k)
    // Montre le bloc ajouté (et l'endroit où iront les suivants) sans que le joueur ait à faire défiler
    requestAnimationFrame(() => revealInScroller(scrollRef.current?.querySelector('.slot.on')))
  }

  const tabs: { id: Tab; badge: string | null }[] = [
    { id: 'prog', badge: g.count ? String(g.count) : null },
    { id: 'mission', badge: g.checks.length ? `${nOk}/${g.checks.length}` : '' },
    { id: 'mem', badge: g.mem.length ? String(g.mem.length) : null },
  ]
  const tabLabel: Record<Tab, string> = { prog: t('mobile.tabCode'), mission: t('mobile.tabMission'), mem: t('mobile.tabMemory') }

  // Onglets : flèches, Début et Fin
  const onTabKey = (e: KeyboardEvent) => {
    const at = tabs.findIndex((tb) => tb.id === tab)
    const to = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    setTab(tabs[to].id)
    document.getElementById(`m-tab-${tabs[to].id}`)?.focus()
  }

  return (
    <main className="m-app">
      <SkipToBlocks />
      <header className="m-top">
        <button className="tap m-logo" onClick={() => (g.session ? g.session.onBack() : setPicker(true))} aria-label={g.session ? t('common.back') : t('picker.open')}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#14240A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" /></svg>
        </button>
        {g.session ? <SessionTitle g={g} /> : <nav className="m-levels" aria-label={t('game.levelsNav')} ref={stripRef}>
          {g.levels.map((l, i) => {
            const s = g.stars[l.slug] ?? 0
            const on = i === g.L
            const unlocked = g.isOpen(g.track, i)
            return (
              <span key={l.slug} className="m-lvl-wrap">
                {i > 0 && <span className="m-lvl-line" aria-hidden="true" style={{ background: g.stars[g.levels[i - 1].slug] ? '#B6F36B' : '#2C2866' }} />}
                <button
                  className={`tap m-lvl${on ? ' on' : ''}${s ? ' done' : ''}`}
                  onClick={() => g.goLevel(i)}
                  data-current={on || undefined}
                  disabled={!unlocked}
                  aria-current={on ? 'step' : undefined}
                  aria-label={unlocked ? t('mobile.levelAria', { num: Number(l.content.num), concept: l.content.concept, count: s }) : t('game.lockedLevel')}
                >
                  {unlocked ? <span className="m-lvl-num">{Number(l.content.num)}</span> : <LockIcon />}
                  <span className="m-lvl-stars" aria-hidden="true">
                    {[1, 2, 3].map((k) => <span key={k} style={{ background: k <= s ? '#FFD25E' : on ? 'rgba(20,36,10,.25)' : '#3A3577' }} />)}
                  </span>
                </button>
              </span>
            )
          })}
        </nav>}
        {!g.session && <div className="m-score" aria-label={`${g.totalStars} ${t('game.stars', { max: g.levels.length * 3 })}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" fill="#FFD25E" /></svg>
          <span className="m-score-num">{g.totalStars}</span>
        </div>}
        <button className="tap m-home" onClick={() => goTo('home')} aria-label={t('hub.menu')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10" /></svg>
        </button>
      </header>

      {/* Hauteur de la scène selon la forme de la carte : une carte plate laisse plus de place au code */}
      <div className={`m-stage sky${failed ? ' stage-fail' : ''}${tall ? ' tall' : ''}`} ref={stageRef} style={{ aspectRatio: `${bd.map[0].length} / ${bd.map.length + 1.6}` }}>
        <StageBackdrop key={g.slug} theme={g.scene} color={c.color} seed={g.slug} />
        <div className="m-stage-tags">
          <span className="m-tags-left">
            <button className={`tap pill obj-pill${nOk === g.checks.length ? ' done' : ''}`} onClick={() => setTab('mission')}>
              {g.checks.length ? <ObjectivePill g={g} /> : t('lab.title')}
            </button>
            {def.worlds.length > 1 && <span className="pill pill-gold">{t('mobile.draw', { n: g.worldIndex + 1, total: def.worlds.length })}</span>}
          </span>
          <span className="m-tags-right">
            {g.session?.hearts !== undefined && <Hearts n={g.session.hearts} />}
            {paused && <button className="tap pill m-restart" onClick={g.reset}>↺ {t('mobile.reset')}</button>}
            <BlockCount g={g} className="pill" />
            <button className="tap pill m-help" onClick={toggleTall} aria-pressed={tall} aria-label={t('mobile.resize')} title={t('mobile.resize')}><Icon name="focus" size={15} /></button>
            {!g.written && <button className="tap pill m-help" onClick={onHelp} aria-label={t('intro.help')} title={t('intro.help')}><Icon name="info" size={17} /></button>}
          </span>
        </div>
        <h1 className="sr-only" tabIndex={-1} data-start>{c.name}</h1>
        <p className="sr-only">{c.mission}</p>
        <BoardText def={bd} world={g.world} frame={g.frame} />
        <Board
          key={`${g.slug}-${g.worldIndex}`}
          def={bd}
          world={g.world}
          frame={g.frame}
          moveMs={Math.round(SPEEDS[g.speed] * 0.8)}
          fx={run.outcome === 'win' ? 'win' : g.frame?.fx ?? ''}
          fxKey={`${run.fi}|${run.outcome}`}
          scale={scale}
          ghost={g.ghost}
          turning={g.turning}
          mood={g.mood}
        />
      </div>

      {/* Bulle repliée sur 2 lignes : on la touche pour tout lire */}
      <div className={`m-bubble${bubbleOpen ? ' open' : ''}`}>
        <Bubble text={sayText} kind={g.sayKind} />
        <button className="m-bubble-btn" onClick={() => setClosedFor(bubbleOpen ? sayText : null)} aria-expanded={bubbleOpen} aria-label={t('mobile.bubble')} />
      </div>

      <div className="m-tabs" role="tablist" aria-label={t('mobile.tabs')} onKeyDown={onTabKey}>
        {tabs.map((tb) => (
          <button key={tb.id} id={`m-tab-${tb.id}`} role="tab" aria-controls="m-panel" tabIndex={tab === tb.id ? 0 : -1} aria-selected={tab === tb.id} className={`m-tab${tab === tb.id ? ' on' : ''}`} onClick={() => setTab(tb.id)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TAB_ICONS[tb.id]} /></svg>
            {tabLabel[tb.id]}
            {tb.badge && <span className="m-tab-badge">{tb.badge}</span>}
          </button>
        ))}
      </div>

      <div className="m-scroll" id="m-panel" role="tabpanel" aria-labelledby={`m-tab-${tab}`} ref={scrollRef}>
        {tab === 'prog' && (
          <div className="m-col">
            <ProgramList prog={g.prog} target={g.target} activeId={g.frame?.active ?? null} busy={running} actions={g.actions} emptyText={t('mobile.emptyText')} trail={g.trail} errId={g.errId} palette={def.palette} conds={def.conds} breakpoints={g.breakpoints} written={g.written} />
            {!g.written && (g.prog.length > 0 || g.canUndo) && (
              <div className="m-edit">
                <UndoRedo g={g} />
                <ClearButton g={g} />
              </div>
            )}
            {g.hintsShown > 0 && <Hints g={g} />}
          </div>
        )}
        {tab === 'mission' && (
          <div className="m-col">
            <div className="m-title">
              {c.concept && <span className="m-badge" style={{ background: c.color }}>{c.num} · {c.concept}</span>}
              <h2>{c.name}</h2>
              <MusicToggle className="m-sound" />
              <SoundToggle className="m-sound" />
            </div>
            <p className="m-mission">{c.mission}</p>
            <ObjectivesCard g={g} />
            <ConceptCard g={g} />
            <Hints g={g} />
            <button className="tap m-cta" onClick={() => setTab('prog')}>
              {t('mobile.toCode')}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
        )}
        {tab === 'mem' && (
          <div className="m-col">
            <MemoryCard g={g} />
            {!g.written && <ConsoleCard g={g} />}
          </div>
        )}
      </div>

      {/* Palette toujours visible au-dessus du pouce : tous les blocs du niveau, sans défilement */}
      {tab === 'prog' && !failed && !running && !g.written && (
        <div className="m-dock">
          {g.target && (
            <div className="m-target">
              <span>{t('mobile.targetPrefix')} <b>{tm(g.targetLabel)}</b></span>
              <button className="tap m-target-end" onClick={() => g.actions.setTarget(null)} disabled={g.busy}>{t('mobile.toEnd')}</button>
            </div>
          )}
          <Palette palette={def.palette} busy={g.busy} onAdd={add} className="m-palette" onHover={g.hoverTurn} />
        </div>
      )}

      <div className="m-actions">
        <button className={`tap m-run${running ? ' stop' : ''}`} data-guide="run" onClick={play}>
          {running
            ? <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="#fff" /></svg>
            : <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z" fill="#14240A" /></svg>}
          {runLabel}
        </button>
        <button className="tap m-act" onClick={g.step} aria-disabled={g.busy} aria-label={t('game.step')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5FD3FF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 5l8 7-8 7z" /><path d="M17 5v14" /></svg>
          {t('mobile.step')}
        </button>
        <button
          className="tap m-act"
          onClick={() => g.setSpeed((g.speed + 1) % SPEEDS.length)}
          aria-label={t('mobile.speedAria', { n: g.speed + 1, speed: t(`game.speeds.${SPEED_KEYS[g.speed]}`) })}
        >
          <span className="m-speed">{g.speed + 1}×</span>
          {t(`game.speeds.${SPEED_KEYS[g.speed]}`)}
        </button>
      </div>

      {failed && (
        <FailOverlay title={run.failTitle} msg={run.msg} partial={run.outcome === 'partial'} onSeeCase={g.seeCase} onHint={g.hintsLeft ? () => { fix(); g.sayHint() } : undefined} onFix={fix} />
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
      {picker && <LevelPicker g={g} onClose={() => setPicker(false)} />}
      <GuideHand g={g} />
    </main>
  )
}
