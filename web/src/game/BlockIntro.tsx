import { useEffect, useState } from 'react'
import { Modal } from '../components/Modal'
import { useTrans } from '../i18n/useTrans'
import { BipAvatar } from '../hub/BipAvatar'
import { useAuth } from '../auth/AuthContext'
import { play } from './sfx'


type Cell = '' | 'trap' | 'door' | 'term' | 'wall' | 'exit' | 'gear'
/** Mini-scène animée de chaque bloc : cases, position de départ de Bip, éléments en plus. */
const SCENES: Record<string, { cells: Cell[]; bip: number; box?: boolean; list?: string; name?: 'x' | 'result'; light?: boolean; bubble?: string; beam?: boolean; drone?: boolean; rocket?: boolean; comet?: boolean; agent?: string }> = {
  move: { cells: ['', '', '', 'exit'], bip: 0 },
  left: { cells: ['', '', '', ''], bip: 1 },
  right: { cells: ['', '', '', ''], bip: 1 },
  jump: { cells: ['', 'trap', '', 'exit'], bip: 0 },
  setvar: { cells: ['', '', '', ''], bip: 0, box: true },
  open: { cells: ['', '', 'door', 'exit'], bip: 1, box: true },
  read: { cells: ['', '', 'term', ''], bip: 1, box: true },
  repeat: { cells: ['', '', '', 'exit'], bip: 0 },
  cond: { cells: ['', '', '', ''], bip: 1, light: true },
  loopwhile: { cells: ['', '', '', 'exit'], bip: 0 },
  'c:trapA': { cells: ['', 'trap', '', ''], bip: 0, bubble: '?' },
  'c:clearA': { cells: ['', '', '', ''], bip: 0, bubble: '✓' },
  'c:wallA': { cells: ['', 'wall', '', ''], bip: 0, bubble: '!' },
  activate: { cells: ['', 'gear', '', ''], bip: 0, rocket: true },
  wait: { cells: ['', '', '', 'exit'], bip: 0, beam: true },
  zap: { cells: ['', '', '', ''], bip: 0, drone: true },
  shield: { cells: ['', '', '', 'exit'], bip: 0, comet: true },
  func: { cells: ['', '', '', ''], bip: 0, bubble: '{ }' },
  call: { cells: ['', '', '', 'exit'], bip: 0 },
  nova: { cells: ['', '', '', ''], bip: 0, drone: true, agent: 'nova' },
  zoe: { cells: ['', '', '', ''], bip: 0, drone: true, agent: 'zoe' },
  funcx: { cells: ['', '', '', ''], bip: 0, bubble: 'x' },
  callx: { cells: ['', '', '', 'exit'], bip: 0, list: '3', name: 'x' },
  ret: { cells: ['', '', '', ''], bip: 0, bubble: 'x' },
  getr: { cells: ['', '', '', ''], bip: 3, list: '4', name: 'result' },
  list: { cells: ['', '', '', ''], bip: 3, list: '2 3 1' },
  readlist: { cells: ['', '', 'term', ''], bip: 3, list: '2 3 1' },
  append: { cells: ['', '', '', ''], bip: 3, list: '2 3 +4' },
  reverse: { cells: ['', '', '', ''], bip: 3, list: '3 2 1' },
  item: { cells: ['', '', '', ''], bip: 3, list: '[2] 3 1' },
  foreach: { cells: ['', '', '', 'exit'], bip: 0 },
  movex: { cells: ['', '', '', 'exit'], bip: 0 },
  openx: { cells: ['', '', 'door', 'exit'], bip: 1 },
  'c:fitX': { cells: ['', '', 'door', ''], bip: 1, bubble: '?' },
  scan: { cells: ['', '', '', 'wall'], bip: 0, bubble: '2' },
  calc: { cells: ['', '', '', ''], bip: 3, list: '4 − 1', name: 'x' },
  setr: { cells: ['', '', '', ''], bip: 3, list: '0', name: 'result' },
  addr: { cells: ['', '', '', ''], bip: 3, list: '3 + x', name: 'result' },
  inc: { cells: ['', '', '', ''], bip: 3, list: '2 + 1', name: 'result' },
  keep: { cells: ['', '', '', ''], bip: 3, list: 'x', name: 'result' },
  mover: { cells: ['', '', '', 'exit'], bip: 0 },
  'c:gtN': { cells: ['', '', '', ''], bip: 1, bubble: '>' },
  'c:ltN': { cells: ['', '', '', ''], bip: 1, bubble: '<' },
  'c:eqN': { cells: ['', '', '', ''], bip: 1, bubble: '=' },
  'c:gtR': { cells: ['', '', '', ''], bip: 1, bubble: '>' },
  'c:ltR': { cells: ['', '', '', ''], bip: 1, bubble: '<' },
  'c:laserA': { cells: ['', '', '', 'exit'], bip: 0, beam: true, bubble: '!' },
  'c:droneA': { cells: ['', '', '', ''], bip: 0, drone: true, bubble: '!' },
  'c:cometA': { cells: ['', '', '', 'exit'], bip: 0, comet: true, bubble: '!' },
}

export function BlockDemo({ id }: { id: string }) {
  const { user } = useAuth()
  const { t } = useTrans()
  const s = SCENES[id]
  if (!s) return null
  return (
    <div className={`demo demo-${id.replace(':', '-')}`} aria-hidden="true">
      {s.light && <span className="d-light" />}
      {s.box && (
        <span className="d-box">
          <span className="d-box-label">code</span>
          <span className="d-box-val">{id === 'read' ? '58' : '42'}</span>
        </span>
      )}
      {s.list && (
        <span className="d-box">
          <span className="d-box-label">{s.name === 'x' ? 'x' : t(s.name ? 'code.resultName' : 'code.listName')}</span>
          <span className="d-box-val">{s.list}</span>
        </span>
      )}
      <div className="d-row">
        {s.cells.map((c, i) => (
          <span key={i} className={`d-cell${c ? ` d-${c}` : ''}`}>
            {c === 'term' && <span className="d-term-txt">58</span>}
            {c === 'trap' && <span className="d-spikes" />}
            {c === 'gear' && <span className="d-gear-ic">⚙</span>}
          </span>
        ))}
      </div>
      {s.beam && <span className="d-beam" />}
      {s.drone && <span className="d-drone"><i /></span>}
      {s.drone && <span className="d-bolt" />}
      {s.rocket && <span className="d-rocket">🚀</span>}
      {s.agent && <span className={`d-agent ${s.agent}`}><i /></span>}
      {s.comet && <span className="d-shadow" />}
      {s.comet && <span className="d-comet" />}
      {id === 'shield' && <span className="d-shield" />}
      {id === 'read' && <span className="d-token">58</span>}
      {id === 'setvar' && <span className="d-token">42</span>}
      {(id === 'repeat' || id === 'foreach') && (
        <span className="d-count">
          {(id === 'repeat' ? ['1×', '2×', '3×'] : ['x=2', 'x=3', 'x=1']).map((c) => <i key={c}>{c}</i>)}
        </span>
      )}
      <span className="d-bip" style={{ left: s.bip * 48 + 4 }}>
        <span className="d-turn">
          <BipAvatar avatar={user?.avatar ?? 'lime'} size={40} />
          <span className="d-dir" />
        </span>
        {s.bubble && <span className="d-bubble">{s.bubble}</span>}
      </span>
    </div>
  )
}

/** Fenêtre « Nouveau bloc ! » : une carte animée par bloc, avec l'explication et un exemple de code. */
export function BlockIntro({ items, onClose }: { items: string[]; onClose: () => void }) {
  const { t } = useTrans()
  const [i, setI] = useState(0)
  const id = items[Math.min(i, items.length - 1)]
  const isCond = id.startsWith('c:')
  const last = i >= items.length - 1

  useEffect(() => play('whoosh'), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const go = (n: number) => {
    play('tap')
    setI(n)
  }

  return (
    <Modal className="intro-backdrop" aria-labelledby="intro-title">
      <div className="intro-card pop" key={id}>
        <span className="intro-kicker">{t(isCond ? 'intro.newCond' : 'intro.newBlock')}</span>
        <h2 id="intro-title" className="intro-title">{isCond ? t(`code.cond.${id.slice(2)}`, { n: 3 }) : t(`blocks.${id}.label`)}</h2>
        <BlockDemo id={id} />
        <p id="intro-text" className="intro-text">{t(`intro.${id}.text`)}</p>
        <pre className="intro-code"><code>{t(`intro.${id}.code`)}</code></pre>
        {items.length > 1 && (
          <div className="intro-dots" aria-hidden="true">
            {items.map((d, k) => <span key={d} className={k === i ? 'on' : ''} />)}
          </div>
        )}
        <div className="intro-actions">
          {i > 0 ? <button className="hov tap btn-replay" onClick={() => go(i - 1)}>{t('intro.prev')}</button> : <button className="hov tap btn-replay" onClick={onClose}>{t('intro.skip')}</button>}
          <button className="hov tap btn-next" onClick={() => (last ? onClose() : go(i + 1))} autoFocus aria-describedby="intro-title intro-text">
            {last ? t('intro.go') : t('intro.next')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
