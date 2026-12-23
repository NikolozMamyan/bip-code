import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import type { CompletionResult, Level, Puzzle, WorldInfo } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { logEvent } from '../events'
import { msg, type Msg } from '../i18n/i18n'
import { useTrans } from '../i18n/useTrans'
import { SPEEDS } from './blocks'
import { readCode, readDrafts, writeCode, writeDraft } from './drafts'
import { checkRule, countBlocks, programCost, simulate, starsFor, worldDef } from './engine'
import { blockText, edit, findNode, lineMap, listFor, loopConds, moveNode, newBlock, removeNode, setCond, withIds } from './program'
import type { ProgramActions } from './ProgramEditor'
import { dailyQuery, reviewQuery } from '../hub/useProfile'
import { goTo } from '../hub/useScreen'
import type { BipMood } from '../hub/BipFigure'
import { keepIds, parsePython, swapNames, type PyError, type PyNames } from './pyParse'
import { textOf, toPython } from './python'
import type { Written } from './PythonEditor'
import { play } from './sfx'
import type { SaveState, SayKind } from './StageOverlay'
import { findsOpen, levelOpen, resumePoint, type TrackId } from './tracks'
import type { Block, BlockKind, CalcOp, Frame, Program, Target } from './types'
import { useAdventure } from './useAdventure'

/**
 * Toute la logique du jeu (parcours, niveaux, exécution, sauvegarde), sans rendu :
 * partagée par la mise en page ordinateur et la mise en page mobile.
 * La progression vit sur le serveur (compte ou invité) : il rejoue chaque programme gagnant avant de l'enregistrer.
 */

/** Une mission hors parcours (Infinite, défi du jour…) jouée avec le même écran que l'aventure. */
export interface PuzzleSession {
  puzzle: Puzzle
  title: string
  /** texte du bouton principal après une victoire */
  nextLabel: string
  onNext: () => void
  onBack: () => void
  /** envoi du programme gagnant, quand la mission n'existe pas encore sur le serveur (Créateur) */
  submit?: (program: Program) => Promise<CompletionResult>
  /** signaler la mission d'un autre joueur */
  onReport?: () => Promise<unknown>
  /** vies restantes (Survie) */
  hearts?: number
  onFail?: () => void
  /** Labo : pas d'objectif, donc ni victoire ni échec à l'arrivée ; le programme se garde et se télécharge */
  sandbox?: { save: (program: Program) => Promise<unknown>; download: (program: Program) => void }
}

interface RunState {
  frames: Frame[] | null
  log: Msg[]
  fi: number
  running: boolean
  /** arrêté sur un point d'arrêt, juste avant le bloc suivant */
  held?: boolean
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
const NO_WORLDS: WorldInfo[] = []
const NO_HISTORY: { past: Program[]; future: Program[] } = { past: [], future: [] }
const UNDO_MAX = 50
/** repère de la liste dans l'historique des valeurs */
const LIST = '[]'
const OPS: CalcOp[] = ['+', '-', '*', '//']
const IDLE: RunState = { frames: null, log: [], fi: 0, running: false, outcome: null, failTitle: null, msg: null, partialW: 0 }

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

/** @param stops blocs avec point d'arrêt : l'exécution se met en pause juste avant */
function advance(r: RunState, p: Pending | null, stops?: Set<string>): RunState {
  if (!r.frames) return { ...r, running: false }
  if (r.fi >= r.frames.length - 1) return finish(r, p)
  const here = r.frames[r.fi].active
  const next = r.frames[r.fi + 1].active
  if (r.running && !r.held && next && next !== here && stops?.has(next)) return { ...r, running: false, held: true }
  const to = { ...r, fi: r.fi + 1, held: false }
  // Bip est sur la sortie : la victoire commence tout de suite, sans attendre un pas de plus
  return p?.ok && to.fi === r.frames.length - 1 ? finish(to, p) : to
}

/** Échecs pour lesquels Bip a une question dédiée (sinon : question générale). */
const COACH_FAILS = ['wall', 'doorClosed', 'void', 'pit', 'trap', 'infinite', 'jumpWall', 'noDoor', 'noVar', 'wrongCode', 'missingCrystals', 'notOnExit', 'emptyMsg', 'tooManyMsg', 'laser', 'drone', 'comet', 'noGear', 'noDrone', 'noFunc', 'noList', 'noX', 'badIndex', 'wrongKey', 'noResult', 'tooBig', 'needArg', 'extraArg', 'noReturn', 'strayReturn', 'noAgent', 'sentry']
/** Mondes où Bip a ses propres réactions (le tutoriel garde les phrases générales). */
const WORLD_OPENERS: TrackId[] = ['world1', 'world2', 'echo', 'cargo', 'zenith', 'dedale']
const pick = (n: number) => Math.floor(Math.random() * n)

/** Ce que Bip dit après un échec : il pose une question pour faire réfléchir, sans donner la solution. */
function coachAfterFail(r: RunState, fails: number, hintsLeft: boolean, world: TrackId | null): Msg {
  const reason = r.outcome === 'partial' ? 'partial' : r.msg?.key.split('.').pop() ?? ''
  const q = msg(`coach.fail.${COACH_FAILS.includes(reason) || reason === 'partial' ? reason : 'other'}`)
  // Une fois sur trois environ, Bip commente avec les mots du monde où il se trouve
  const i = pick(world && WORLD_OPENERS.includes(world) ? 6 : 4)
  const text = msg('coach.pair', { a: msg(i < 4 ? `coach.opener.${i}` : `coach.world.${world}.${i - 4}`), b: q })
  return fails >= 3 && hintsLeft ? msg('coach.pair', { a: text, b: msg('coach.offerHint', { n: fails }) }) : text
}

const vibrate = (pattern: number | number[]) => {
  if ('vibrate' in navigator) navigator.vibrate(pattern)
}

/** Son de l'image courante de l'animation. */
function frameSound(f: Frame, prev: Frame | undefined) {
  if (f.fx === 'hit') return play(f.say?.key === 'sim.say.caught' ? 'caught' : f.say?.key === 'sim.say.comet' ? 'comet' : 'laser')
  if (f.fx === 'shield') {
    play('shield')
    if (f.say?.key === 'sim.say.shielded') play('comet')
    return
  }
  if (f.fx === 'activate') return play('engine')
  if (f.fx === 'launch') return play('launch')
  if (f.fx === 'land') return play('land')
  if (f.fx === 'zap') return play('zap')
  // Escorte : un tir d'agent, ou un agent mis KO
  if (f.shots?.length) play('zap')
  if (prev && f.agents?.some((a, i) => a.ko && !prev.agents?.[i]?.ko)) play('caught')
  if (f.fx === 'bump') return play('bump')
  if (f.fx === 'fall') return play('fall')
  if (f.fx === 'jump') return play('jump')
  if (prev && Object.keys(f.got).length > Object.keys(prev.got).length) return play('crystal')
  if (prev && f.door && !prev.door) return play('door')
  if (f.say?.key === 'sim.say.read') return play('read')
  if (prev && f.dir !== prev.dir) return play('turn')
  if (prev && (f.x !== prev.x || f.y !== prev.y)) play('step')
}

/** Mission à écrire : le texte gardé sur l'appareil, sinon la solution enregistrée, sinon le code de départ. */
const openingCode = (puzzle: Puzzle, userId: string) =>
  readCode(userId, puzzle.slug) ?? (puzzle.result ? textOf(puzzle.result.program) : puzzle.content.code ?? '')

/** Programme affiché à l'ouverture d'un puzzle : brouillon, sinon meilleure solution, sinon programme à corriger. */
function openingProgram(puzzle: Puzzle, userId: string): Program {
  if (puzzle.content.code !== undefined) {
    const res = parsePython(openingCode(puzzle, userId), { ...puzzle.definition, free: true })
    return res.ok ? keepIds(res.prog, EMPTY) : EMPTY
  }
  return withIds(readDrafts(userId)[puzzle.slug] ?? puzzle.result?.program ?? puzzle.definition.starter ?? EMPTY)
}

/** Mission demandée par la carte ou la révision (#play/slug) ; `review` : on repart d'un programme vide. */
export interface StartAt {
  slug: string
  review: boolean
}

/** @param session mission hors parcours ; l'écran est alors remonté (key) à chaque nouveau puzzle */
export function useTutorial(session?: PuzzleSession, startAt?: StartAt) {
  const { user } = useAuth()
  const { t, locale } = useTrans()
  const queryClient = useQueryClient()
  const userId = user?.id ?? ''
  const puzzle = session?.puzzle
  const mode = puzzle ? (puzzle.source === 'level' ? 'arena' : puzzle.source) : 'adventure'

  const adventure = useAdventure(!puzzle)
  const { allLevels, loaded: levelsLoaded, tracks, config } = adventure
  const [puzzleStars, setPuzzleStars] = useState(puzzle?.result?.stars ?? 0)
  const stars = useMemo<Record<string, number>>(() => (puzzle ? { [puzzle.slug]: puzzleStars } : adventure.stars), [puzzle, puzzleStars, adventure.stars])

  const [track, setTrack] = useState<TrackId>(puzzle?.track ?? 'tutorial')
  const [L, setL] = useState(0)
  const [progs, setProgs] = useState<Record<string, Program>>(() => (puzzle ? { [puzzle.slug]: openingProgram(puzzle, userId) } : {}))
  const [history, setHistory] = useState<Record<string, { past: Program[]; future: Program[] }>>({})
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
  const [breakpoints, setBreakpoints] = useState<Set<string>>(() => new Set())
  /** dernière modification faite en Python (pour les statistiques) */
  const pythonRef = useRef(false)
  const initRef = useRef<string | null>(null)
  /** mission demandée à l'ouverture, retenue même si l'adresse change ensuite */
  const [asked] = useState(startAt)
  const submittedRef = useRef<Frame[] | null>(null)
  /** Réplique de Bip quand le joueur bloque (inactif ou échec) ; effacée dès qu'il modifie son programme. */
  const [coach, setCoach] = useState<Msg | null>(null)
  const failsRef = useRef<Record<string, number>>({})

  /** mission à écrire en Python : dernier texte, son erreur éventuelle et les noms choisis par le joueur */
  const isWritten = puzzle?.content.code !== undefined
  const [code, setCode] = useState<{ text: string; error: PyError | null; names: PyNames }>(() => ({ text: puzzle && isWritten ? openingCode(puzzle, userId) : '', error: null, names: {} }))

  const levels: Level[] = useMemo(() => (puzzle ? [puzzle] : allLevels[track] ?? NO_LEVELS), [puzzle, allLevels, track])

  // À l'arrivée (et après connexion/fusion) : reprise au premier niveau non réussi du dernier parcours ouvert.
  useEffect(() => {
    if (!levelsLoaded || !adventure.progress) return
    const best: Record<string, Program> = {}
    adventure.progress.progress.forEach((p) => { best[p.level] = p.bestProgram })
    const key = `${user?.id}`
    if (initRef.current === key) {
      setProgs((prev) => {
        const next = { ...prev }
        Object.entries(best).forEach(([slug, p]) => { if (!next[slug]?.length && !(asked?.review && slug === asked.slug)) next[slug] = p })
        return next
      })
      return
    }
    initRef.current = key
    const opening = { ...best, ...readDrafts(key) }
    let old: typeof history = {}
    let at: { track: TrackId; index: number } = resumePoint(tracks, allLevels, adventure.stars)
    const wanted = tracks.map((track) => ({ track, index: (allLevels[track] ?? []).findIndex((l) => l.slug === asked?.slug) })).find((w) => w.index >= 0)
    if (asked && wanted && levelOpen(allLevels, adventure.stars, wanted.track, wanted.index)) {
      at = wanted
      // Révision : sans l'ancienne solution sous les yeux ; « annuler » la fait revenir
      if (asked.review && opening[asked.slug]?.length) {
        old = { [asked.slug]: { past: [opening[asked.slug]], future: [] } }
        // Mission à réparer : on repart du programme cassé
        if (allLevels[wanted.track]?.[wanted.index]?.definition.starter) delete opening[asked.slug]
        else opening[asked.slug] = EMPTY
      }
    }
    setProgs(opening)
    setHistory(old)
    setTrack(at.track)
    setL(at.index)
  }, [levelsLoaded, allLevels, tracks, adventure.progress, adventure.stars, user?.id, asked])

  const level = levels[L] as Level | undefined
  const slug = level?.slug ?? ''
  // Missions « Répare le programme » : tant que le joueur n'y a pas touché, le programme cassé (identifiants stables)
  const starters = useMemo(() => {
    const all: Record<string, Program> = {}
    Object.values(allLevels).forEach((ls) => ls?.forEach((l) => { if (l.definition.starter) all[l.slug] = withIds(l.definition.starter) }))
    return all
  }, [allLevels])
  const prog = progs[slug] ?? starters[slug] ?? EMPTY
  const target = targets[slug] ?? null
  const worldIndex = worlds[slug] ?? 0

  // Lecture automatique
  useEffect(() => {
    if (!run.running) return
    const id = setInterval(() => setRun((r) => advance(r, pendingRef.current, breakpoints)), SPEEDS[speed])
    return () => clearInterval(id)
  }, [run.running, speed, breakpoints])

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
    logEvent('program_failed', { mode, ref: slug, detail: run.outcome === 'partial' ? 'partial' : (run.msg?.key.split('.').pop() ?? 'other').slice(0, 40), value: fails })
    session?.onFail?.()
    setCoach(coachAfterFail(run, fails, hintsLeft, puzzle ? null : track))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une réplique par échec
  }, [run.outcome])

  const { mutate: submitCompletion } = useMutation({
    mutationFn: (v: { slug: string; program: Program }) =>
      session?.submit?.(v.program) ?? api<CompletionResult>(`/${puzzle ? 'puzzles' : 'levels'}/${v.slug}/completions`, { method: 'POST', body: { program: v.program } }),
    onMutate: () => setSave({ state: 'saving', error: '', result: null }),
    onSuccess: (result, v) => {
      setSave({ state: 'saved', error: '', result })
      writeDraft(userId, v.slug, null)
      if (puzzle) setPuzzleStars((n) => Math.max(n, result.stars))
      for (const key of ['daily', 'review', 'leaderboard', 'infinite', 'courses', 'puzzle', 'ranking', 'duel', 'duels', 'board', 'save-ask']) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
      // L'accueil est relu pendant la fête : sinon il montrerait d'abord l'ancien niveau et les modes encore fermés
      for (const key of ['progress', 'profile', 'progression', 'ship']) queryClient.invalidateQueries({ queryKey: [key], refetchType: 'all' })
      if (config?.features.daily) queryClient.prefetchQuery(dailyQuery(user?.id, locale))
      if (config?.features.review) queryClient.prefetchQuery(reviewQuery(user?.id))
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
    puzzle ? 'ready' : adventure.isError ? 'error' : !level || !adventure.progress ? 'loading' : 'ready'

  // Mesure : mission ouverte, et abandon si elle a été essayée sans être réussie
  const triedRef = useRef(false)
  useEffect(() => {
    if (status !== 'ready' || !slug) return
    triedRef.current = false
    logEvent('level_started', { mode, ref: slug })
    return () => { if (triedRef.current) logEvent('level_abandoned', { mode, ref: slug }) }
  }, [status, slug, mode])
  useEffect(() => { if (run.outcome === 'win') triedRef.current = false }, [run.outcome])

  // Joueur inactif : Bip relance la réflexion (15 s, puis toutes les 30 s), puis finit par s'endormir
  const progLen = countBlocks(prog)
  const [sleepy, setSleepy] = useState(false)
  useEffect(() => {
    if (status !== 'ready' || run.frames || run.outcome) return
    let n = 0
    let id: ReturnType<typeof setTimeout>
    const wait = () => {
      id = setTimeout(() => {
        // Ni onglet caché, ni présentation ou histoire ouverte par-dessus le jeu
        if (!document.hidden && !document.querySelector('[aria-modal="true"], .loading-screen')) {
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
  const retryLoad = adventure.refetch

  const def = level?.definition
  const frame = useMemo(() => {
    if (!run.frames) return null
    const now = run.frames[Math.min(run.fi, run.frames.length - 1)]
    return run.held && run.frames[run.fi + 1] ? { ...now, say: null, active: run.frames[run.fi + 1].active } : now
  }, [run.frames, run.fi, run.held])
  const count = countBlocks(prog)
  const maxBlocks = level?.maxBlocks ?? null
  const over = maxBlocks !== null && count > maxBlocks

  /* ---------- Édition du programme ---------- */
  const past = history[slug]?.past.length ?? 0
  const future = history[slug]?.future.length ?? 0
  function travel(way: 'undo' | 'redo') {
    const { past, future } = history[slug] ?? NO_HISTORY
    const to = way === 'undo' ? past.at(-1) : future[0]
    if (run.running || !to || isWritten) return
    setHistory((h) => ({ ...h, [slug]: way === 'undo' ? { past: past.slice(0, -1), future: [prog, ...future] } : { past: [...past, prog], future: future.slice(1) } }))
    setProgs((p) => ({ ...p, [slug]: to }))
    setTargets((all) => ({ ...all, [slug]: null }))
    writeDraft(userId, slug, to)
    ranRef.current = false
    setCoach(null)
    resetRun()
  }
  function editProg(fn: (draft: Program, t: Target) => Target | void) {
    if (run.running) return
    pythonRef.current = false
    let nextTarget = target
    const next = edit(prog, (d) => {
      const t = fn(d, nextTarget)
      if (t !== undefined) nextTarget = t
    })
    if (nextTarget && !findNode(next, nextTarget.id)) nextTarget = null
    setHistory((h) => ({ ...h, [slug]: { past: [...(h[slug]?.past ?? []), prog].slice(-UNDO_MAX), future: [] } }))
    setProgs((p) => ({ ...p, [slug]: next }))
    setTargets((t) => ({ ...t, [slug]: nextTarget }))
    writeDraft(userId, slug, next)
    ranRef.current = false
    setCoach(null)
    resetRun()
  }
  const update = (id: string, fn: (b: Block) => void) => editProg((d) => { const n = findNode(d, id); if (n) fn(n) })

  const actions: ProgramActions = {
    add: (k: BlockKind) => {
      if (run.running) return
      play('add')
      if (k === 'left' || k === 'right') {
        clearTimeout(previewTimer.current)
        setTurnPreview({ turn: k === 'left' ? -1 : 1, added: true })
        previewTimer.current = setTimeout(() => setTurnPreview(null), 1400)
      }
      editProg((d, t) => {
        const b = newBlock(k, def?.conds[0])
        listFor(d, t).push(b)
        if (k === 'repeat' || k === 'loopwhile' || k === 'func' || k === 'funcx' || k === 'foreach') return { id: b.id, br: 'body' }
        if (k === 'cond') return { id: b.id, br: 'then' }
      })
    },
    remove: (id) => editProg((d) => { removeNode(d, id) }),
    move: (id, dest) => {
      play('add')
      localStorage.setItem('bipcode.guide.drag', '1')
      editProg((d) => { moveNode(d, id, dest) })
    },
    bump: (id, delta) => update(id, (b) => {
      // Les cases d'une liste se comptent à partir de 0
      if (b.k === 'item') b.v = Math.max(0, Math.min(8, (b.v ?? 0) + delta))
      else if (b.k === 'setr') b.v = Math.max(0, Math.min(9, (b.v ?? 0) + delta))
      else if (b.k === 'cond' || b.k === 'loopwhile') b.n = Math.max(0, Math.min(9, (b.n ?? 0) + delta))
      else b.n = Math.max(1, Math.min(9, (b.n ?? 1) + delta))
    }),
    setList: (id, l) => update(id, (b) => { b.l = l }),
    setVal: (id, v) => update(id, (b) => { b.v = v }),
    cycle: (id) =>
      update(id, (b) => {
        if (b.k === 'calc') { b.op = OPS[(OPS.indexOf(b.op ?? '+') + 1) % OPS.length]; return }
        const opts = b.k === 'loopwhile' ? loopConds(def?.conds ?? []) : def?.conds ?? []
        setCond(b, opts[(opts.indexOf(b.c as never) + 1) % opts.length])
      }),
    setTarget: (t) => { if (!run.running) setTargets((all) => ({ ...all, [slug]: t })) },
    clear: () => { if (prog.length) editProg((d) => { d.splice(0, d.length); return null }) },
    replace: (next) => {
      editProg((d) => { d.splice(0, d.length, ...next); return null })
      pythonRef.current = true
    },
    toggleBreakpoint: (id) => setBreakpoints((all) => {
      const next = new Set(all)
      if (!next.delete(id)) next.add(id)
      return next
    }),
  }

  /* ---------- Exécution ---------- */
  function prepare(wi = worldIndex): boolean {
    if (!def) return false
    // Comme en vrai : une erreur d'écriture, et rien ne se lance
    if (code.error) {
      setRun({ ...IDLE, outcome: 'fail', failTitle: msg('py.failTitle', { n: code.error.line }), msg: code.error.msg })
      return false
    }
    if (!count) {
      setRun({ ...IDLE, outcome: 'fail', failTitle: msg('game.emptyTitle'), msg: msg('game.emptyMsg') })
      return false
    }
    if (maxBlocks !== null && count > maxBlocks) {
      setRun({ ...IDLE, outcome: 'fail', failTitle: msg('game.tooManyTitle'), msg: msg(isWritten ? 'game.tooManyLines' : 'game.tooManyMsg', { count, max: maxBlocks }) })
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
    const free = session?.sandbox && (res.ok || ['sim.fail.notOnExit', 'sim.fail.missingCrystals'].includes(res.msg?.key ?? ''))
    pendingRef.current = free ? null : { ok: res.ok && !partial, partial, msg: res.msg, count }
    setCoach(null)
    ranRef.current = true
    triedRef.current = true
    logEvent(pythonRef.current ? 'python_program_executed' : 'program_executed', { mode, ref: slug, value: count })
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
  const isOpen = (t: TrackId, i: number) => !!puzzle || !!user?.admin || levelOpen(allLevels, stars, t, i)
  function goLevel(i: number, t: TrackId = track) {
    if (isOpen(t, i)) open(t, i)
  }

  const nextTrack = puzzle ? undefined : tracks[tracks.indexOf(track) + 1] as TrackId | undefined
  const world = config?.worlds.find((w) => w.id === track)
  const isLast = L === levels.length - 1
  const reviewing = !!asked?.review && slug === asked.slug
  /** Après une victoire : niveau suivant, ou premier niveau du parcours suivant si celui-ci est fini. */
  function next() {
    if (session) return session.onNext()
    if (reviewing) return goTo('review')
    if (!isLast) return open(track, L + 1)
    // Le niveau qui vient d'être gagné compte, même si la progression n'est pas encore relue
    const done = levels.every((l, i) => i === L || stars[l.slug])
    if (nextTrack && done && (allLevels[nextTrack]?.length ?? 0) > 0) open(nextTrack, 0)
    else open(track, 0)
  }
  function showHint() {
    if (!level) return
    const n = Math.min(level.content.hints.length, (hints[slug] ?? 0) + 1)
    logEvent('hint_used', { mode, ref: slug, value: n })
    setHints((h) => ({ ...h, [slug]: n }))
    return level.content.hints[n - 1]
  }
  /** Indice demandé depuis l'échec : Bip le dit, sans changer d'onglet. */
  function sayHint() {
    const text = showHint()
    if (text) setCoach(msg('literal', { text }))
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
    // En Python, les lignes ne se comptent pas comme les blocs : la ligne est déjà surlignée, Bip dit juste le code
    say = isWritten || localStorage.getItem('bipcode.view') === 'python'
      ? msg('literal', { text: swapNames(toPython([activeBlock])[0].text, code.names) })
      : msg('game.lineSay', { line: lines.get(activeBlock.id) ?? 0, code: blockText(activeBlock) })
    sayKind = 'run'
  }

  const targetNode = target ? findNode(prog, target.id) : null
  const targetLabel: Msg = target && targetNode
    ? msg('program.targetIn', {
        code: blockText(targetNode),
        suffix: target.br === 'then' ? msg('program.targetThen') : target.br === 'other' ? msg('program.targetElse') : '',
      })
    : msg('program.targetEnd')

  // Valeurs successives de chaque boîte depuis le début de l'exécution
  const trace = useMemo(() => {
    const m: Record<string, string[]> = {}
    run.frames?.slice(0, run.fi + 1).forEach((f) => {
      Object.entries({ ...f.vars, ...f.loops, ...(f.list && { [LIST]: `[${f.list.join(', ')}]` }) }).forEach(([name, v]) => {
        const list = (m[name] ??= [])
        if (list.at(-1) !== String(v)) list.push(String(v))
      })
    })
    return m
  }, [run.frames, run.fi])
  const box = (tag: string, kind: string) => ([name, val]: [string, string | number]) => ({ name: isWritten ? code.names[name as 'x'] ?? name : name === 'result' ? t('code.resultName') : name, val: String(val), tag, kind, before: (trace[name] ?? []).slice(-6, -1) })
  const mem = frame
    ? [...(frame.list ? [{ ...box('#FFD25E', 'game.kindList')([LIST, `[${frame.list.join(', ')}]`]), name: isWritten ? code.names.numbers ?? 'numbers' : t('code.listName') }] : []), ...Object.entries(frame.vars).map(box('#FFD25E', 'game.kindVariable')), ...Object.entries(frame.loops).map(box('#B9A6FF', 'game.kindLoop'))]
    : []
  const logLines = frame ? run.log.slice(0, frame.logLen).slice(-60) : []
  // La réussite compte tout de suite, sans attendre la progression relue du serveur
  const won = !!stars[slug] || run.outcome === 'win'
  // Objectif bonus : la dernière exécution gagnée a aussi neutralisé tous les ennemis
  const last = run.outcome === 'win' ? run.frames?.at(-1) : undefined
  const foes = def ? worldDef(def, def.worlds[worldIndex] ?? {}).drones ?? [] : []
  const allDown = !!last && foes.length > 0 && last.zapped.length === foes.length
  const checks = level ? level.content.checks.map((c) => ({ t: c.t, ok: checkRule(c.rule, prog, won, allDown) })) : []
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

  const endOfTrack = !puzzle && !reviewing && isLast
  const nextWorld = config?.worlds.find((w) => w.id === nextTrack)
  const previousBest = puzzle ? puzzle.result?.blocks : adventure.progress?.progress.find((p) => p.level === slug)?.bestBlockCount
  // Première réussite : connue tout de suite, pour que la carte de victoire ne grandisse pas à la réponse du serveur
  const fresh = !puzzle && !reviewing && (save.result ? save.result.firstCompletion : !stars[slug])
  const done = levels.filter((l) => stars[l.slug] || l.slug === slug).length
  const found = fresh && findsOpen(done, levels.length) > findsOpen(done - 1, levels.length) ? world?.finds?.[findsOpen(done, levels.length) - 1] : undefined
  const win = {
    title: (endOfTrack && world?.doneTitle) || t('overlay.levelDone'),
    nextLabel: session ? session.nextLabel : reviewing ? t('review.back') : !isLast ? t('overlay.next') : nextWorld?.start ?? t('overlay.review'),
    endText: endOfTrack ? world?.doneText : undefined,
    part: endOfTrack && world?.part && fresh ? { icon: world.part, name: world.partName } : undefined,
    found,
    record: !!save.result?.newBest && !save.result.firstCompletion,
    newBadges: save.result?.newBadges ?? NO_BADGES,
    rewards: save.result?.rewards ?? null,
    objectives: `${checks.filter((c) => c.ok).length}/${checks.length}`,
    scenarios: def?.worlds.length ?? 1,
    actions: run.outcome === 'win' && def ? programCost(def, prog) : 0,
    best: Math.min(previousBest ?? count, count),
    challenge: !config?.features.arena || puzzle?.source === 'daily' || puzzle?.source === 'course' || session?.submit ? null : puzzle ? { puzzle: puzzle.slug } : { level: slug },
    written: isWritten,
    shareName: puzzle?.source === 'daily' ? session?.title ?? '' : level?.content.name ?? '',
  }

  // Blocs déjà passés pendant l'exécution, et bloc fautif en cas d'échec
  const trail = useMemo(() => new Set(run.frames?.slice(0, run.fi + 1).map((f) => f.active).filter((x): x is string => !!x)), [run.frames, run.fi])
  const errId = run.outcome === 'fail' ? frame?.active ?? null : null

  // Humeur de Bip sur le plateau : il danse, s'énerve ou s'endort
  const mood: BipMood = run.outcome === 'win' ? 'happy' : run.outcome === 'fail' || run.outcome === 'partial' ? 'angry' : sleepy ? 'sleep' : ''

  const written: Written | undefined = puzzle && isWritten ? {
    text: code.text,
    start: puzzle.content.code ?? '',
    onText: (text, error, names) => {
      // Le texte change sans changer le programme (faute de frappe, commentaire) : l'ancien résultat s'efface aussi
      if (text !== code.text) {
        writeCode(userId, puzzle.slug, text)
        if (run.outcome) resetRun()
      }
      setCode({ text, error, names })
    },
  } : undefined

  return {
    written,
    status, retryLoad, win, trail, errId, mood,
    session, mode, track, tracks, worlds: config?.worlds ?? NO_WORLDS, scene: puzzle?.track ?? world?.scene ?? track, brand: world?.brand ?? '', worldInfo: world,
    allLevels, levels, L, level, def, slug, stars, totalStars, isOpen,
    undo: () => travel('undo'), redo: () => travel('redo'), canUndo: past > 0 && !run.running && !isWritten, canRedo: future > 0 && !run.running && !isWritten,
    prog, breakpoints, target, targetLabel, count, over, maxBlocks,
    world: def?.worlds[worldIndex] ?? {}, worldIndex,
    /** définition telle que jouée dans ce tirage (carte et départ propres au tirage) */
    boardDef: def && worldDef(def, def.worlds[worldIndex] ?? {}),
    frame, run, busy: run.running, say, sayKind, mem, logLines, checks,
    hintsShown: hints[slug] ?? 0, hintsLeft, showHint, sayHint,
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
