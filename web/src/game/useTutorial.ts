import { useMutation, useQueries, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import type { CompletionResult, Level, ProgressResponse } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { msg, type Msg } from '../i18n/i18n'
import { useTrans } from '../i18n/useTrans'
import { SPEEDS } from './blocks'
import { checkRule, countBlocks, simulate, starsFor } from './engine'
import { blockText, edit, findNode, lineMap, listFor, moveNode, newBlock, removeNode } from './program'
import type { ProgramActions } from './ProgramEditor'
import type { BipMood } from '../hub/BipFigure'
import { play } from './sfx'
import type { SaveState, SayKind } from './StageOverlay'
import { levelOpen, TRACKS, trackDone, trackOpen, type TrackId } from './tracks'
import type { Block, BlockKind, Frame, Program, Target } from './types'

/**
 * Toute la logique du jeu (parcours, niveaux, exécution, sauvegarde), sans rendu :
 * partagée par la mise en page ordinateur et la mise en page mobile.
 * La progression vit sur le serveur (compte ou invité) : il rejoue chaque programme gagnant avant de l'enregistrer.
 */

interface RunState {
  frames: Frame[] | null
  log: Msg[]
  fi: number
  running: boolean
  outcome: 'win' | 'fail' | 'partial' | null
  failTitle: Msg | null
  msg: Msg | null
  partialW: number
}
interface Pending {
  ok: boolean
  partial: { j: number; msg: Msg | null } | null
  msg: Msg | null
  count: number
}

const EMPTY: Program = []
const NO_BADGES: string[] = []
const NO_LEVELS: Level[] = []
const IDLE: RunState = { frames: null, log: [], fi: 0, running: false, outcome: null, failTitle: null, msg: null, partialW: 0 }

/** Regroupe les niveaux de chaque parcours (fonction stable : résultat mémorisé par TanStack Query). */
function combineLevels(results: UseQueryResult<{ levels: Level[] }>[]) {
  const allLevels: Partial<Record<TrackId, Level[]>> = {}
  TRACKS.forEach((t, i) => { allLevels[t] = results[i]?.data?.levels ?? NO_LEVELS })
  return {
    allLevels,
    loaded: results.every((r) => r.data),
    isError: results.some((r) => r.isError),
    refetch: () => results.forEach((r) => r.refetch()),
  }
}

function finish(r: RunState, p: Pending | null): RunState {
  if (!p) return { ...r, running: false }
  if (p.ok) return { ...r, running: false, outcome: 'win' }
  if (p.partial) {
    return {
      ...r, running: false, outcome: 'partial', partialW: p.partial.j,
      failTitle: msg('game.partialTitle'),
      msg: msg('game.partialMsg', { reason: p.partial.msg ?? '' }),
    }
  }
  return { ...r, running: false, outcome: 'fail', failTitle: msg('game.failTitle'), msg: p.msg }
}

function advance(r: RunState, p: Pending | null): RunState {
  if (!r.frames) return { ...r, running: false }
  if (r.fi >= r.frames.length - 1) return finish(r, p)
  return { ...r, fi: r.fi + 1 }
}

/** Échecs pour lesquels Bip a une question dédiée (sinon : question générale). */
const COACH_FAILS = ['wall', 'doorClosed', 'void', 'pit', 'trap', 'infinite', 'jumpWall', 'noDoor', 'noVar', 'wrongCode', 'missingCrystals', 'notOnExit', 'emptyMsg', 'tooManyMsg', 'laser', 'drone', 'noGear', 'noDrone']
const pick = (n: number) => Math.floor(Math.random() * n)

/** Ce que Bip dit après un échec : il pose une question pour faire réfléchir, sans donner la solution. */
function coachAfterFail(r: RunState, fails: number, hintsLeft: boolean): Msg {
  const reason = r.outcome === 'partial' ? 'partial' : r.msg?.key.split('.').pop() ?? ''
  const q = msg(`coach.fail.${COACH_FAILS.includes(reason) || reason === 'partial' ? reason : 'other'}`)
  const text = msg('coach.pair', { a: msg(`coach.opener.${pick(4)}`), b: q })
  return fails >= 3 && hintsLeft ? msg('coach.pair', { a: text, b: msg('coach.offerHint', { n: fails }) }) : text
}

const vibrate = (pattern: number | number[]) => {
  if ('vibrate' in navigator) navigator.vibrate(pattern)
}

/** Son de l'image courante de l'animation. */
function frameSound(f: Frame, prev: Frame | undefined) {
  if (f.fx === 'hit') return play(f.say?.key === 'sim.say.caught' ? 'caught' : 'laser')
  if (f.fx === 'activate') return play('engine')
  if (f.fx === 'launch') return play('launch')
  if (f.fx === 'land') return play('land')
  if (f.fx === 'zap') return play('zap')
  if (f.fx === 'bump') return play('bump')
  if (f.fx === 'fall') return play('fall')
  if (f.fx === 'jump') return play('jump')
  if (prev && Object.keys(f.got).length > Object.keys(prev.got).length) return play('crystal')
  if (prev && f.door && !prev.door) return play('door')
  if (f.say?.key === 'sim.say.read') return play('read')
  if (prev && f.dir !== prev.dir) return play('turn')
  if (prev && (f.x !== prev.x || f.y !== prev.y)) play('step')
}

export function useTutorial() {
  const { user } = useAuth()
  const { locale } = useTrans()
  const queryClient = useQueryClient()

  const levelQueries = useQueries({
    queries: TRACKS.map((t) => ({
      queryKey: ['levels', t, locale],
      queryFn: () => api<{ levels: Level[] }>(`/levels?track=${t}`),
      staleTime: Infinity,
      placeholderData: (prev: { levels: Level[] } | undefined) => prev,
    })),
    combine: combineLevels,
  })
  const progressQuery = useQuery({
    queryKey: ['progress', user?.id],
    queryFn: () => api<ProgressResponse>('/me/progress'),
  })
  const { allLevels, loaded: levelsLoaded, isError: levelsError, refetch: refetchLevels } = levelQueries

  const stars = useMemo(() => {
    const m: Record<string, number> = {}
    progressQuery.data?.progress.forEach((p) => { m[p.level] = p.stars })
    return m
  }, [progressQuery.data])

  const [track, setTrack] = useState<TrackId>('tutorial')
  const [L, setL] = useState(0)
  const [progs, setProgs] = useState<Record<string, Program>>({})
  const [targets, setTargets] = useState<Record<string, Target>>({})
  const [worlds, setWorlds] = useState<Record<string, number>>({})
  const [hints, setHints] = useState<Record<string, number>>({})
  const [speed, setSpeed] = useState(1)
  const [run, setRun] = useState<RunState>(IDLE)
  const [save, setSave] = useState<{ state: SaveState; error: string; result: CompletionResult | null }>({ state: 'idle', error: '', result: null })
  /** Incrémenté à chaque changement de niveau (la mise en page mobile ouvre alors l'onglet Mission). */
  const [levelVersion, setLevelVersion] = useState(0)

  /** Aperçu d'un virage : où Bip regardera (survol ou ajout d'un bloc gauche/droite). */
  const [turnPreview, setTurnPreview] = useState<{ turn: -1 | 1; added: boolean } | null>(null)
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pendingRef = useRef<Pending | null>(null)
  const ranRef = useRef(false)
  const initRef = useRef<string | null>(null)
  const submittedRef = useRef<Frame[] | null>(null)
  /** Réplique de Bip quand le joueur bloque (inactif ou échec) ; effacée dès qu'il modifie son programme. */
  const [coach, setCoach] = useState<Msg | null>(null)
  const failsRef = useRef<Record<string, number>>({})

  const levels = allLevels[track] ?? NO_LEVELS

  // À l'arrivée (et après connexion/fusion) : reprise au premier niveau non réussi du dernier parcours ouvert.
  useEffect(() => {
    if (!levelsLoaded || !progressQuery.data) return
    const best: Record<string, Program> = {}
    progressQuery.data.progress.forEach((p) => { best[p.level] = p.bestProgram })
    const key = `${user?.id}`
    if (initRef.current === key) {
      setProgs((prev) => {
        const next = { ...prev }
        Object.entries(best).forEach(([slug, p]) => { if (!next[slug]?.length) next[slug] = p })
        return next
      })
      return
    }
    initRef.current = key
    setProgs(best)
    const done: Record<string, number> = {}
    progressQuery.data.progress.forEach((p) => { done[p.level] = p.stars })
    const open = TRACKS.filter((t) => trackOpen(allLevels, done, t))
    const t = open.find((tr) => !trackDone(allLevels[tr], done)) ?? open[open.length - 1] ?? 'tutorial'
    const firstTodo = (allLevels[t] ?? []).findIndex((l) => !done[l.slug])
    setTrack(t)
    setL(firstTodo === -1 ? 0 : firstTodo)
  }, [levelsLoaded, allLevels, progressQuery.data, user?.id])

  const level = levels[L] as Level | undefined
  const slug = level?.slug ?? ''
  const prog = progs[slug] ?? EMPTY
  const target = targets[slug] ?? null
  const worldIndex = worlds[slug] ?? 0

  // Lecture automatique
  useEffect(() => {
    if (!run.running) return
    const id = setInterval(() => setRun((r) => advance(r, pendingRef.current)), SPEEDS[speed])
    return () => clearInterval(id)
  }, [run.running, speed])

  // Sons de l'animation
  useEffect(() => {
    if (!run.frames || run.fi === 0) return
    frameSound(run.frames[run.fi], run.frames[run.fi - 1])
  }, [run.frames, run.fi])

  // Fin d'exécution : son + vibration
  useEffect(() => {
    if (run.outcome === 'win') {
      play('win')
      vibrate([30, 60, 30])
    } else if (run.outcome === 'fail' || run.outcome === 'partial') {
      play('fail')
      vibrate(120)
    }
  }, [run.outcome])

  // Après un échec : Bip réagit (une question, jamais la réponse)
  const hintsLeft = (hints[slug] ?? 0) < (level?.content.hints.length ?? 0)
  useEffect(() => {
    if (run.outcome !== 'fail' && run.outcome !== 'partial') return
    const fails = (failsRef.current[slug] = (failsRef.current[slug] ?? 0) + 1)
    setCoach(coachAfterFail(run, fails, hintsLeft))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une réplique par échec
  }, [run.outcome])

  const { mutate: submitCompletion } = useMutation({
    mutationFn: (v: { slug: string; program: Program }) =>
      api<CompletionResult>(`/levels/${v.slug}/completions`, { method: 'POST', body: { program: v.program } }),
    onMutate: () => setSave({ state: 'saving', error: '', result: null }),
    onSuccess: (result) => {
      setSave({ state: 'saved', error: '', result })
      queryClient.invalidateQueries({ queryKey: ['progress'] })
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] })
    },
    onError: (e) => setSave({ state: 'error', error: e instanceof Error ? e.message : '', result: null }),
  })

  // Victoire : le serveur rejoue le programme et enregistre le résultat
  useEffect(() => {
    if (run.outcome !== 'win' || !run.frames || submittedRef.current === run.frames) return
    submittedRef.current = run.frames
    submitCompletion({ slug, program: prog })
  }, [run.outcome, run.frames, slug, prog, submitCompletion])

  const resetRun = useCallback(() => {
    pendingRef.current = null
    setRun(IDLE)
    setSave({ state: 'idle', error: '', result: null })
  }, [])

  const status: 'loading' | 'error' | 'ready' =
    levelsError || progressQuery.isError ? 'error' : !level || !progressQuery.data ? 'loading' : 'ready'

  // Joueur inactif : Bip relance la réflexion (15 s, puis toutes les 30 s), puis finit par s'endormir
  const progLen = countBlocks(progs[slug] ?? EMPTY)
  const [sleepy, setSleepy] = useState(false)
  useEffect(() => {
    if (status !== 'ready' || run.frames || run.outcome) return
    let n = 0
    let id: ReturnType<typeof setTimeout>
    const wait = () => {
      id = setTimeout(() => {
        if (!document.hidden) {
          if (n === 2) {
            setSleepy(true)
            setCoach(msg(`coach.idle.sleep.${pick(3)}`))
          } else {
            setCoach(progLen ? msg(`coach.idle.think.${pick(4)}`, { count: progLen }) : msg(`coach.idle.empty.${pick(3)}`))
          }
          n++
        }
        if (n < 3) wait()
      }, n ? 30000 : 15000)
    }
    wait()
    return () => {
      clearTimeout(id)
      setSleepy(false)
    }
  }, [status, slug, progs, run.frames, run.outcome, progLen])
  const retryLoad = () => {
    refetchLevels()
    progressQuery.refetch()
  }

  const def = level?.definition
  const frame = run.frames ? run.frames[Math.min(run.fi, run.frames.length - 1)] : null
  const count = countBlocks(prog)
  const maxBlocks = level?.maxBlocks ?? null
  const over = maxBlocks !== null && count > maxBlocks

  /* ---------- Édition du programme ---------- */
  function editProg(fn: (draft: Program, t: Target) => Target | void) {
    if (run.running) return
    let nextTarget = target
    const next = edit(prog, (d) => {
      const t = fn(d, nextTarget)
      if (t !== undefined) nextTarget = t
    })
    if (nextTarget && !findNode(next, nextTarget.id)) nextTarget = null
    setProgs((p) => ({ ...p, [slug]: next }))
    setTargets((t) => ({ ...t, [slug]: nextTarget }))
    ranRef.current = false
    setCoach(null)
    resetRun()
  }
  const update = (id: string, fn: (b: Block) => void) => editProg((d) => { const n = findNode(d, id); if (n) fn(n) })

  const actions: ProgramActions = {
    add: (k: BlockKind) => {
      play('add')
      if (k === 'left' || k === 'right') {
        clearTimeout(previewTimer.current)
        setTurnPreview({ turn: k === 'left' ? -1 : 1, added: true })
        previewTimer.current = setTimeout(() => setTurnPreview(null), 1400)
      }
      editProg((d, t) => {
        const b = newBlock(k, def?.conds[0])
        listFor(d, t).push(b)
        if (k === 'repeat' || k === 'loopwhile') return { id: b.id, br: 'body' }
        if (k === 'cond') return { id: b.id, br: 'then' }
      })
    },
    remove: (id) => editProg((d) => { removeNode(d, id) }),
    move: (id, dest) => {
      play('add')
      localStorage.setItem('bipcode.guide.drag', '1')
      editProg((d) => { moveNode(d, id, dest) })
    },
    bump: (id, delta) => update(id, (b) => { b.n = Math.max(1, Math.min(9, (b.n ?? 1) + delta)) }),
    setVal: (id, raw) => {
      const v = Number.parseInt(raw, 10)
      update(id, (b) => { b.v = Number.isNaN(v) ? 0 : Math.max(0, Math.min(999, v)) })
    },
    cycle: (id) =>
      update(id, (b) => {
        const opts = b.k === 'loopwhile' ? (['notArr'] as const) : def?.conds ?? []
        b.c = opts[(opts.indexOf(b.c as never) + 1) % opts.length]
      }),
    setTarget: (t) => { if (!run.running) setTargets((all) => ({ ...all, [slug]: t })) },
    clear: () => editProg((d) => { d.splice(0, d.length); return null }),
  }

  /* ---------- Exécution ---------- */
  function prepare(wi = worldIndex): boolean {
    if (!def) return false
    if (!count) {
      setRun({ ...IDLE, outcome: 'fail', failTitle: msg('game.emptyTitle'), msg: msg('game.emptyMsg') })
      return false
    }
    if (maxBlocks !== null && count > maxBlocks) {
      setRun({ ...IDLE, outcome: 'fail', failTitle: msg('game.tooManyTitle'), msg: msg('game.tooManyMsg', { count, max: maxBlocks }) })
      return false
    }
    const res = simulate(def, prog, def.worlds[wi] ?? {})
    let partial: Pending['partial'] = null
    if (res.ok) {
      for (let j = 0; j < def.worlds.length && !partial; j++) {
        if (j === wi) continue
        const r = simulate(def, prog, def.worlds[j])
        if (!r.ok) partial = { j, msg: r.msg }
      }
    }
    pendingRef.current = { ok: res.ok && !partial, partial, msg: res.msg, count }
    setCoach(null)
    ranRef.current = true
    setSave({ state: 'idle', error: '', result: null })
    setRun({ ...IDLE, frames: res.frames, log: res.log })
    return true
  }

  function start() {
    if (run.running) return
    const resume = run.frames && !run.outcome && run.fi < run.frames.length - 1
    if (resume) setRun((r) => ({ ...r, running: true }))
    else if (prepare()) {
      play('run')
      setRun((r) => ({ ...r, running: true }))
    }
  }
  function step() {
    if (run.running) return
    if (!run.frames || run.outcome) prepare()
    else setRun((r) => advance(r, pendingRef.current))
  }
  function reset() {
    if (def && ranRef.current && def.worlds.length > 1) setWorlds((w) => ({ ...w, [slug]: (worldIndex + 1) % def.worlds.length }))
    ranRef.current = false
    resetRun()
  }
  function seeCase() {
    setWorlds((w) => ({ ...w, [slug]: run.partialW }))
    if (prepare(run.partialW)) setRun((r) => ({ ...r, running: true }))
  }
  function open(t: TrackId, i: number) {
    ranRef.current = false
    setCoach(null)
    resetRun()
    setTrack(t)
    setL(i)
    setLevelVersion((v) => v + 1)
  }
  const isOpen = (t: TrackId, i: number) => !!user?.admin || levelOpen(allLevels, stars, t, i)
  function goLevel(i: number, t: TrackId = track) {
    if (isOpen(t, i)) open(t, i)
  }

  const trackIndex = TRACKS.indexOf(track)
  const nextTrack = TRACKS[trackIndex + 1] as TrackId | undefined
  const isLast = L === levels.length - 1
  /** Après une victoire : niveau suivant, ou premier niveau du parcours suivant si celui-ci est fini. */
  function next() {
    if (!isLast) return open(track, L + 1)
    // Le niveau qui vient d'être gagné compte, même si la progression n'est pas encore relue
    const done = levels.every((l, i) => i === L || stars[l.slug])
    if (nextTrack && done && (allLevels[nextTrack]?.length ?? 0) > 0) open(nextTrack, 0)
    else open(track, 0)
  }
  function showHint() {
    if (!level) return
    setHints((h) => ({ ...h, [slug]: Math.min(level.content.hints.length, (h[slug] ?? 0) + 1) }))
  }

  function hoverTurn(k: BlockKind | null) {
    clearTimeout(previewTimer.current)
    setTurnPreview(k === 'left' || k === 'right' ? { turn: k === 'left' ? -1 : 1, added: false } : null)
  }

  /* ---------- Données dérivées pour l'affichage ---------- */
  const lines = lineMap(prog)
  const activeBlock = frame?.active ? findNode(prog, frame.active) : null
  let say: Msg = msg('literal', { text: level?.content.intro ?? '' })
  let sayKind: SayKind = 'talk'
  if (coach && (run.outcome || !run.frames)) {
    say = coach
    sayKind = 'coach'
  } else if (frame?.say) {
    say = frame.say
    sayKind = 'run'
  } else if (activeBlock) {
    say = msg('game.lineSay', { line: lines.get(activeBlock.id) ?? 0, code: blockText(activeBlock) })
    sayKind = 'run'
  }

  const targetNode = target ? findNode(prog, target.id) : null
  const targetLabel: Msg = target && targetNode
    ? msg('program.targetIn', {
        code: blockText(targetNode),
        suffix: target.br === 'then' ? msg('program.targetThen') : target.br === 'other' ? msg('program.targetElse') : '',
      })
    : msg('program.targetEnd')

  const mem = frame
    ? [
        ...Object.entries(frame.vars).map(([name, val]) => ({ name, val: String(val), tag: '#FFD25E', kind: 'game.kindVariable' })),
        ...Object.entries(frame.loops).map(([name, val]) => ({ name, val: String(val), tag: '#B9A6FF', kind: 'game.kindLoop' })),
      ]
    : []
  const logLines = frame ? run.log.slice(0, frame.logLen).slice(-60) : []
  const won = !!stars[slug]
  const checks = level ? level.content.checks.map((c) => ({ t: c.t, ok: checkRule(c.rule, prog, won) })) : []
  // Bip « fantôme » à la fin du programme actuel, avec la flèche du virage
  let ghost: { x: number; y: number; from: number; to: number } | null = null
  if (turnPreview && def && !run.frames) {
    const end = simulate(def, prog, def.worlds[worldIndex] ?? {}).frames.at(-1)
    if (end) {
      const base = end.dir * 90
      ghost = turnPreview.added
        ? { x: end.x, y: end.y, from: base - turnPreview.turn * 90, to: base }
        : { x: end.x, y: end.y, from: base, to: base + turnPreview.turn * 90 }
    }
  }
  // Virage en cours pendant l'exécution (pour la flèche courbe sur le plateau)
  const prevFrame = run.frames && run.fi > 0 ? run.frames[run.fi - 1] : null
  const turning = frame && prevFrame && frame.dir !== prevFrame.dir ? ((frame.dir - prevFrame.dir + 4) % 4 === 1 ? 1 : -1) : 0
  const totalStars = levels.reduce((n, l) => n + (stars[l.slug] ?? 0), 0)

  const win = {
    titleKey: isLast ? `tracks.${track}.doneTitle` : 'overlay.levelDone',
    nextKey: !isLast ? 'overlay.next' : nextTrack ? `tracks.${nextTrack}.start` : 'overlay.review',
    endKey: isLast ? `tracks.${track}.doneText` : undefined,
    record: !!save.result?.newBest && !save.result.firstCompletion,
    newBadges: save.result?.newBadges ?? NO_BADGES,
  }

  // Blocs déjà passés pendant l'exécution, et bloc fautif en cas d'échec
  const trail = useMemo(() => new Set(run.frames?.slice(0, run.fi + 1).map((f) => f.active).filter((x): x is string => !!x)), [run.frames, run.fi])
  const errId = run.outcome === 'fail' ? frame?.active ?? null : null

  // Humeur de Bip sur le plateau : il danse, s'énerve ou s'endort
  const mood: BipMood = run.outcome === 'win' ? 'happy' : run.outcome === 'fail' || run.outcome === 'partial' ? 'angry' : sleepy ? 'sleep' : ''

  return {
    status, retryLoad, win, trail, errId, mood,
    track, allLevels, levels, L, level, def, slug, stars, totalStars, isOpen,
    prog, target, targetLabel, count, over, maxBlocks,
    world: def?.worlds[worldIndex] ?? {}, worldIndex,
    frame, run, busy: run.running, say, sayKind, mem, logLines, checks,
    hintsShown: hints[slug] ?? 0, showHint,
    ghost, turning, hoverTurn,
    speed, setSpeed, start, step, reset, seeCase, goLevel, next, levelVersion,
    actions,
    save,
    winStars: level ? starsFor(count, level.optimalBlocks) : 0,
    isLast, nextTrack,
    retrySave: () => submitCompletion({ slug, program: prog }),
  }
}

export type Tutorial = ReturnType<typeof useTutorial>
