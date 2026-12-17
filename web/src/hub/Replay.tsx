import { useEffect, useMemo, useState } from 'react'
import type { Puzzle, Solution } from '../api/types'
import { Modal } from '../components/Modal'
import { Board } from '../game/Board'
import { BoardText } from '../game/BoardText'
import { SPEEDS } from '../game/blocks'
import { simulate, worldDef } from '../game/engine'
import { withIds } from '../game/program'
import { toPython } from '../game/python'
import { useFitScale } from '../game/useFitScale'
import { useTrans } from '../i18n/useTrans'
import { Icon, IconButton } from './ui'

const MS = SPEEDS[1]

/** Rejoue le programme d'un joueur sur le plateau, avec la ligne de Python en cours. Rien n'est enregistré. */
export function Replay({ puzzle, solution, onClose }: { puzzle: Puzzle; solution: Solution; onClose: () => void }) {
  const { t } = useTrans()
  const def = puzzle.definition
  const [draw, setDraw] = useState(0)
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const world = def.worlds[draw] ?? {}
  const { frames, lines } = useMemo(() => {
    const program = withIds(solution.program)
    return { frames: simulate(def, program, def.worlds[draw] ?? {}).frames, lines: toPython(program) }
  }, [def, solution.program, draw])
  const frame = frames[Math.min(at, frames.length - 1)]
  const end = at >= frames.length - 1
  const moving = playing && !end

  useEffect(() => {
    if (!moving) return
    const id = setInterval(() => setAt((i) => i + 1), MS)
    return () => clearInterval(id)
  }, [moving])

  const board = worldDef(def, world)
  const { ref, scale } = useFitScale(board.map[0].length, board.map.length, 16, 16)
  const restart = (n: number) => {
    setDraw(n)
    setAt(0)
    setPlaying(true)
  }
  const name = solution.me ? t('hub.you', { name: solution.displayName }) : solution.displayName

  return (
    <Modal className="intro-backdrop" aria-labelledby="replay-title" onClick={(e) => { if (e.target === e.currentTarget) onClose() }} onKeyUp={(e) => { if (e.key === 'Escape') onClose() }}>
      <div className="intro-card replay pop">
        <div className="replay-head">
          <h2 id="replay-title">{name}<small>{t('overlay.blocks', { count: solution.blocks })} · {t('daily.actions', { count: solution.cost })}</small></h2>
          <IconButton icon="close" label={t('common.close')} onClick={onClose} />
        </div>
        {def.worlds.length > 1 && (
          <div className="adm-chips" role="group" aria-label={t('replay.draws')}>
            {def.worlds.map((_, i) => <button key={i} className={`tap adm-chip${i === draw ? ' on' : ''}`} aria-pressed={i === draw} onClick={() => restart(i)}>{t('game.draw', { n: i + 1, total: def.worlds.length })}</button>)}
          </div>
        )}
        <div className="replay-stage" ref={ref}>
          <BoardText def={board} world={world} frame={frame} />
          <Board key={draw} def={board} world={world} frame={frame} moveMs={Math.round(MS * 0.8)} fx={end ? 'win' : frame.fx} fxKey={`${at}`} scale={scale} mood={end ? 'happy' : ''} avatar={solution.avatar} />
        </div>
        <pre className="mono replay-code">
          {lines.map((l, i) => <span key={i} className={l.id !== null && l.id === frame.active && !end ? 'on' : undefined}>{'    '.repeat(l.depth) + l.text}</span>)}
        </pre>
        <div className="replay-tools">
          <button className="hov btn-primary with-ico" onClick={() => (end ? restart(draw) : setPlaying(!playing))}>
            <Icon name={end ? 'repeat' : moving ? 'pause' : 'play'} size={18} />{t(end ? 'replay.again' : moving ? 'replay.pause' : 'replay.play')}
          </button>
          <button className="hov btn-sec with-ico" disabled={end || moving} onClick={() => setAt((i) => i + 1)}><Icon name="steps" size={18} />{t('replay.step')}</button>
        </div>
      </div>
    </Modal>
  )
}
