import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { BipLogo, Star } from '../components/Icons'
import { useReturnFocus } from '../components/focus'
import { Modal } from '../components/Modal'
import type { Msg } from '../i18n/i18n'
import { useTrans } from '../i18n/useTrans'
import { RepairedShip } from '../hub/RepairedShip'
import { BadgeMedal } from '../hub/BadgeMedal'
import { goTo } from '../hub/useScreen'
import { play } from './sfx'
import { Icon, type IconName } from '../hub/ui'
import { WinDetails, WinLinks, type WinInfo } from './WinDetails'

const CONFETTI_COLORS = ['#B6F36B', '#FFD25E', '#5FD3FF', '#FF7E67', '#B9A6FF', '#FFFFFF']
const STAR_DELAY = 200

export type SaveState = 'saving' | 'saved' | 'error' | 'idle'

interface WinProps extends WinInfo {
  stars: number
  blockCount: number
  optimal: number
  learned: string
  /** titre, bouton principal et éventuel message de fin de parcours, déjà traduits */
  title: string
  nextLabel: string
  endText?: string
  /** pièce du vaisseau réparée (fin d'un monde, la première fois) */
  part?: { icon: IconName; name: string }
  /** trouvaille débloquée par cette mission */
  found?: string
  record: boolean
  /** badges gagnés avec cette victoire (calculés par le serveur) */
  newBadges: string[]
  save: SaveState
  saveError: string
  guest: boolean
  onReplay: () => void
  onNext: () => void
  onRetrySave: () => void
  onCreateAccount: () => void
}

/** Écran de victoire : rayons, étoiles qui tombent une à une (avec son), confettis. */
export function WinOverlay(p: WinProps) {
  const { t } = useTrans()
  const stat = p.stars === 3 ? t(p.written ? 'overlay.linePerfect' : 'overlay.statPerfect', { count: p.blockCount }) : t(p.written ? 'overlay.lineOptimal' : 'overlay.statOptimal', { count: p.blockCount, optimal: p.optimal })

  useEffect(() => {
    const ids = [0, 1, 2].filter((i) => i < p.stars).map((i) => setTimeout(() => play('star', i), 150 + i * STAR_DELAY))
    return () => ids.forEach(clearTimeout)
  }, [p.stars])

  const badgeCount = p.newBadges.length
  useEffect(() => {
    if (!badgeCount) return
    const id = setTimeout(() => play('badge'), 300 + 3 * STAR_DELAY)
    return () => clearTimeout(id)
  }, [badgeCount])

  const confetti = useMemo(
    () => Array.from({ length: 46 }, (_, q) => ({
      left: (q * 37 + 11) % 100,
      color: CONFETTI_COLORS[q % CONFETTI_COLORS.length],
      delay: ((q * 7) % 14) / 10,
      dur: 2.2 + ((q * 13) % 10) / 10,
      dx: ((q * 29) % 120) - 60,
      round: q % 3 === 0,
    })),
    [],
  )

  return (
    <Modal className="win" aria-labelledby="win-title" aria-describedby="win-stat win-text">
      <div className="win-rays" aria-hidden="true" />
      {confetti.map((c, q) => (
        <span
          key={q}
          className={`conf${c.round ? ' round' : ''}`}
          style={{ left: `${c.left}%`, background: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, '--dx': `${c.dx}px` } as CSSProperties}
        />
      ))}
      <div className="win-scroll">
      <div className="win-card pop">
        <div className="win-bip fx-win" aria-hidden="true"><BipLogo size={44} /></div>
        <div className="win-stars" role="img" aria-label={t('overlay.starsAria', { count: p.stars })}>
          {[0, 1, 2].map((i) => {
            const on = i < p.stars
            return (
              <span key={i} className={`win-star${on ? ' on' : ''}${i === 1 ? ' mid' : ''}`} style={{ animationDelay: `${0.1 + i * STAR_DELAY / 1000}s` }}>
                <Star on={on} size={i === 1 ? 62 : 46} />
                {on && <span className="star-burst" style={{ animationDelay: `${0.22 + i * STAR_DELAY / 1000}s` }} />}
              </span>
            )
          })}
        </div>
        <h2 id="win-title" className="win-title">{p.title}</h2>
        {p.record && <span className="win-record pop">{t('overlay.record')}</span>}
        <span id="win-text" className="win-text">{p.learned}</span>
        <span id="win-stat" className="win-stat">{stat}</span>
        <WinDetails info={p} saving={p.save === 'saving'} />

        {p.save === 'error' && (
          <span className="save-note save-error" role="alert">
            {p.saveError}{' '}
            <button className="link-btn" onClick={p.onRetrySave}>{t('common.retry')}</button>
          </span>
        )}
        {p.save !== 'error' && p.guest && (
          <button className="tap guest-nudge" onClick={p.onCreateAccount}>
            <Icon name="lock" size={20} />
            <span><b>{t('overlay.guestNudgeCta')}</b><small>{t('overlay.guestNudge')}</small></span>
          </button>
        )}
        {badgeCount > 0 && (
          <div className="win-badges">
            <span className="win-badges-title">{t('overlay.newBadges', { count: badgeCount })}</span>
            <div className="win-badges-list">
              {p.newBadges.map((id, i) => (
                <button key={id} className="tap win-badge" style={{ animationDelay: `${0.6 + i * 0.15}s` }} onClick={() => goTo('profile')}>
                  <BadgeMedal id={id} earned size={46} />
                  <span>{t(`badges.${id}.name`)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {p.part && <RepairedShip part={p.part.icon} />}
        {p.part && <span className="win-part pop"><Icon name={p.part.icon} size={26} /><span><small>{t('story.repaired')}</small><b>{p.part.name}</b></span></span>}
        {p.found && <span className="win-find"><Icon name="spark" size={22} /><span><small>{t('story.found')}</small>{p.found}</span></span>}
        {p.endText && <span className="win-text win-end">{p.endText}</span>}

        <div className="win-actions">
          <WinLinks info={p} stars={p.stars} blockCount={p.blockCount} />
          <button className="tap win-act" onClick={p.onReplay}><Icon name="repeat" size={20} />{t(p.stars < 3 ? 'overlay.optimize' : 'overlay.replay')}</button>
          <button className="hov tap btn-next" onClick={p.onNext}>
            {p.nextLabel}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14240A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
      </div>
    </Modal>
  )
}

interface FailProps {
  title: Msg | null
  msg: Msg | null
  partial: boolean
  onSeeCase: () => void
  /** téléphone : les indices sont dans un autre onglet, on les propose ici */
  onHint?: () => void
  onFix: () => void
}

export function FailOverlay({ title, msg, partial, onSeeCase, onHint, onFix }: FailProps) {
  const { t, tm } = useTrans()
  const fixRef = useRef<HTMLButtonElement>(null)
  useReturnFocus()
  // Le clavier va au bouton « Corriger », sauf si le joueur est en train d'écrire son programme
  useEffect(() => {
    if (!document.activeElement?.matches('input, textarea')) fixRef.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className="fail pop" role="alert">
      <span className="fail-icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2A1010" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M12 8v5" />
          <path d="M12 17h.01" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      </span>
      <div className="fail-body">
        <span className="fail-title">{title && tm(title)}</span>
        <span className="fail-msg">{msg && tm(msg)}</span>
      </div>
      <div className="fail-actions">
        {partial && <button className="hov btn-case" onClick={onSeeCase}>{t('overlay.seeCase')}</button>}
        {onHint && <button className="hov btn-case btn-ask" onClick={onHint}>{t('overlay.hint')}</button>}
        <button ref={fixRef} className="hov btn-fix" onClick={onFix}>{t('overlay.fix')}</button>
      </div>
    </div>
  )
}

/** 'run' : pendant l'exécution (texte immédiat, silencieux) ; 'talk' : Bip parle ; 'coach' : Bip réfléchit puis parle. */
export type SayKind = 'run' | 'talk' | 'coach'

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Texte tapé lettre par lettre avec le « blabla » de Bip ; remonté (key) à chaque nouveau texte. */
function Typed({ text, think }: { text: string; think: boolean }) {
  const [shown, setShown] = useState(REDUCED ? text.length : 0)
  const [thinking, setThinking] = useState(think && !REDUCED)
  // Bip attend que l'écran de chargement soit parti pour parler
  const [ready, setReady] = useState(() => !document.querySelector('.loading-screen'))

  useEffect(() => {
    if (ready) return
    const id = setInterval(() => { if (!document.querySelector('.loading-screen')) setReady(true) }, 200)
    return () => clearInterval(id)
  }, [ready])

  useEffect(() => {
    if (!thinking || !ready) return
    play('think')
    const id = setTimeout(() => setThinking(false), 900)
    return () => clearTimeout(id)
  }, [thinking, ready])

  useEffect(() => {
    if (!ready || thinking || shown >= text.length) return
    const id = setTimeout(() => {
      const c = text.charCodeAt(shown)
      if (shown % 3 === 0 && /\S/.test(text[shown])) play('blip', c)
      setShown((n) => n + 1)
    }, 24)
    return () => clearTimeout(id)
  }, [ready, thinking, shown, text])

  if (thinking) return <span className="bubble-dots" aria-hidden="true"><i /><i /><i /></span>
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, shown)}</span>
    </>
  )
}

/** Pendant l'exécution, la bulle change trop vite pour être lue à voix haute : GameVoice s'en charge au pas à pas. */
export function Bubble({ text, kind = 'run' }: { text: string; kind?: SayKind }) {
  return (
    <div className={`bubble${kind === 'coach' ? ' coach' : ''}`} aria-live={kind === 'run' ? 'off' : 'polite'}>
      <span className="bubble-avatar">
        <svg width="30" height="30" viewBox="0 0 60 60" aria-hidden="true">
          <rect x="8" y="14" width="44" height="32" rx="12" fill="#1B1840" />
          <circle className="bubble-eye" cx="23" cy="30" r="4.5" fill="#B6F36B" />
          <circle className="bubble-eye" cx="37" cy="30" r="4.5" fill="#B6F36B" />
        </svg>
      </span>
      <div className="bubble-text">
        {kind === 'run' ? text : <Typed key={text} text={text} think={kind === 'coach'} />}
      </div>
    </div>
  )
}
