import { useTrans } from '../i18n/useTrans'
import { AGENTS, beamCells, cellType, dronePos, turretState, watchCells } from './engine'
import type { Frame, LevelDefinition, World } from './types'

/** Le plateau en texte, pour les lecteurs d'écran : un tableau à parcourir case par case, avec ce que l'on voit à l'image. */
export function BoardText({ def, world, frame }: { def: LevelDefinition; world: World; frame: Frame | null }) {
  const { t } = useTrans()
  const time = frame?.t ?? 0
  const bip = { x: frame?.x ?? def.start[0], y: frame?.y ?? def.start[1], dir: t(`board.dir.${frame?.dir ?? def.dir ?? 0}`) }
  const turrets = (def.turrets ?? []).map((tu) => ({ ...tu, state: turretState(tu, time, world) }))
  const beams = new Map(turrets.filter((tu) => tu.state !== '-').flatMap((tu) => beamCells(def, world, tu, frame?.door ?? false).map(([x, y]) => [`${x},${y}`, tu.state] as const)))
  const targets = (world.cometsAt ?? def.cometsAt ?? []).filter(([x, y]) => !frame?.cleared?.includes(`${x},${y}`))
  const alive = (def.drones ?? []).filter((_, i) => !frame?.zapped.includes(i))
  const enemies = new Map(alive.map((d) => [dronePos(d, time, world).join(), d.kind === 'tank' ? 'board.tank' : d.kind === 'sentry' ? 'board.sentry' : 'board.drone']))
  const watched = new Set(alive.filter((d) => d.kind === 'sentry').flatMap((d) => watchCells(def, world, d, frame?.door ?? false).map((c) => c.join())))
  const agents = frame?.agents ?? (def.agents ?? []).map((a) => ({ x: a.at[0], y: a.at[1], on: false, ko: false }))

  const ground = (x: number, y: number): string => {
    const type = cellType(def, world, x, y)
    if (type === 'crystal' && frame?.got[`${x},${y}`]) return t('board.floor')
    if (type === 'door' && frame?.door) return t('board.doorOpen')
    if (type === 'signal') return t(world.signal === 'rouge' ? 'board.signalRed' : 'board.signalGreen')
    if (type === 'term') return t('board.term', { v: (world.list ?? def.list)?.join(' ') ?? world.code ?? def.doorCode ?? '' })
    if ((type === 'gear' || type === 'motor') && frame?.power) return t(`board.${type}On`)
    if (type === 'rocket' && frame?.launched) return t('board.floor')
    if (type === 'pad' && frame?.launched) return t('board.padRocket')
    if (type === 'turret') {
      const tu = turrets.find((u) => u.at[0] === x && u.at[1] === y)
      return t('board.turret', { dir: t(`board.dir.${tu?.dir ?? 0}`), state: t(`board.state.${tu?.state === '*' ? 'fire' : tu?.state === '~' ? 'charge' : 'off'}`) })
    }
    return t(`board.${type}`)
  }
  const cell = (x: number, y: number) => {
    const beam = beams.get(`${x},${y}`)
    return [
      x === bip.x && y === bip.y && t('board.bipHere', { dir: bip.dir }),
      targets.some((c) => c[0] === x && c[1] === y) && t('board.comet'),
      ...agents.map((a, i) => a.x === x && a.y === y && t(a.ko ? 'board.agentKo' : a.on ? 'board.agent' : 'board.agentOff', { name: AGENTS[i] })),
      enemies.has(`${x},${y}`) && t(enemies.get(`${x},${y}`) ?? 'board.drone'),
      watched.has(`${x},${y}`) && t('board.watch'),
      beam && t(beam === '*' ? 'board.beam' : 'board.beamSoon'),
      ground(x, y),
    ].filter(Boolean).join(', ')
  }

  const rows = def.map.map((r, y) => [...r].map((_, x) => cell(x, y)))
  const exits = def.map.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === 'E' ? [t('board.exitAt', { x: x + 1, y: y + 1 })] : [])))
  return (
    <div className="sr-only">
      <table>
        <caption>{[t('board.size', { cols: rows[0].length, rows: rows.length }), t('board.bipAt', { x: bip.x + 1, y: bip.y + 1, dir: bip.dir }), ...exits].join(' ')}</caption>
        <thead>
          <tr><td />{rows[0].map((_, x) => <th key={x} scope="col">{t('board.col', { x: x + 1 })}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, y) => <tr key={y}><th scope="row">{t('board.row', { y: y + 1 })}</th>{r.map((text, x) => <td key={x}>{text}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}
