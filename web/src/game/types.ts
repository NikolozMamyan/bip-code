import type { Msg } from '../i18n/i18n'

export type BlockKind = 'move' | 'left' | 'right' | 'jump' | 'open' | 'setvar' | 'repeat' | 'loopwhile' | 'cond' | 'read' | 'activate' | 'wait' | 'zap' | 'shield' | 'nova' | 'zoe' | 'func' | 'call'
  | 'funcx' | 'callx' | 'ret' | 'getr'
  | 'list' | 'readlist' | 'append' | 'reverse' | 'item' | 'foreach' | 'movex' | 'openx'
  | 'scan' | 'calc' | 'setr' | 'addr' | 'inc' | 'keep' | 'mover'
export type CondKey = 'sigG' | 'sigR' | 'trapA' | 'clearA' | 'notArr' | 'wallA' | 'laserA' | 'droneA' | 'cometA' | 'fitX' | 'gtN' | 'ltN' | 'eqN' | 'gtR' | 'ltR'
/** Opération de « x = x … n » ; « // » est la division entière de Python. */
export type CalcOp = '+' | '-' | '*' | '//'
export type Branch = 'body' | 'then' | 'other'

/** Un bloc du programme. Même format que celui envoyé à l'API (et à l'app Flutter). */
export interface Block {
  id: string
  k: BlockKind
  n?: number
  v?: number
  /** nombres d'une liste écrite par le joueur */
  l?: number[]
  c?: CondKey
  op?: CalcOp
  body?: Block[]
  then?: Block[]
  other?: Block[]
}
export type Program = Block[]

/** Où vont les nouveaux blocs : null = fin du programme. */
export type Target = { id: string; br: Branch } | null

export interface World {
  safe?: 'haut' | 'bas'
  signal?: 'vert' | 'rouge'
  /** pièges sur la ligne de départ (abscisses) */
  traps?: number[]
  /** pièges n'importe où : [x, y] */
  trapsAt?: [number, number][]
  /** code de la porte pour ce tirage (sinon doorCode) */
  code?: number
  /** message du terminal pour ce tirage (sinon celui de la mission) */
  list?: number[]
  /** cibles des comètes pour ce tirage (sinon celles de la mission) */
  cometsAt?: [number, number][]
  /** décalage dans le temps des tourelles et des drones pour ce tirage */
  phase?: number
  /** carte, départ et orientation propres à ce tirage (un même programme doit réussir sur plusieurs cartes) */
  map?: string[]
  start?: [number, number]
  dir?: number
  /** ennemis et escorte propres à ce tirage (avec sa propre carte) */
  drones?: Drone[]
  agents?: LevelDefinition['agents']
}

/**
 * Tourelle (case X de la carte) : tire un rayon dans la direction `dir` (0 droite, 1 bas, 2 gauche, 3 haut).
 * `pattern` se lit une lettre par unité de temps, en boucle : '-' éteinte, '~' en charge (sans danger), '*' tir.
 */
export interface Turret {
  at: [number, number]
  dir: number
  pattern?: string
  phase?: number
}

/**
 * Ennemi : patrouille en ligne droite entre `from` et `to` (aller-retour), une case par unité de temps.
 * drone : 1 tir ; blindé (tank) : 2 tirs ; sentinelle (sentry) : immobile (from), voit ZAP_RANGE cases dans la direction dir.
 */
export interface Drone {
  from: [number, number]
  to: [number, number]
  phase?: number
  kind?: 'tank' | 'sentry'
  dir?: number
}

export interface LevelDefinition {
  map: string[]
  start: [number, number]
  /** orientation de départ (0 droite, 1 bas, 2 gauche, 3 haut) ; 0 par défaut */
  dir?: number
  doorCode?: number
  /** message lu par read_list() */
  list?: number[]
  palette: BlockKind[]
  conds: CondKey[]
  worlds: World[]
  /** parcours à terminer avant de pouvoir jouer ce niveau (premier niveau d'un monde) */
  requires?: string
  turrets?: Turret[]
  drones?: Drone[]
  /** Cibles des comètes : quand Bip s'arrête sur l'une d'elles, une comète tombe à l'action suivante. Seul bouclier() la renvoie. */
  cometsAt?: [number, number][]
  /** Escorte de Bip (Nova, puis Zoé), placée derrière lui : elle marche dans ses pas et obéit à nova.attaquer()… */
  agents?: { at: [number, number]; dir?: number }[]
  /** programme de départ à corriger (mode débogage) */
  starter?: Program
}

export type CheckRule =
  | { type: 'has'; block: BlockKind }
  | { type: 'varEquals'; value: number }
  | { type: 'condBranches'; options: { c: CondKey; then: BlockKind; other: BlockKind }[] }
  | { type: 'loopBody'; loop: 'repeat' | 'loopwhile' | 'foreach'; minLength?: number; contains: BlockKind[] }
  | { type: 'won' }
  /** objectif bonus : mission réussie avec tous les ennemis neutralisés */
  | { type: 'allDown' }
  | { type: 'maxBlocks'; max: number }

export interface LevelContent {
  num: string
  concept: string
  name: string
  sector: string
  color: string
  intro: string
  mission: string
  conceptTitle: string
  conceptText: string
  example: { t: string; d: number }[]
  learned: string
  hints: string[]
  /** mission à écrire en Python (sans blocs) : code affiché au départ, avec ou sans erreurs */
  code?: string
  checks: { t: string; rule: CheckRule }[]
  /** main guide du niveau, une étape après l'autre */
  guide?: GuideStep[]
}

/**
 * Un geste de la main guide. `at` repère un bloc : son rang dans le programme, puis branche et rang dans cette branche…
 * ([2, 'body', 0] : premier bloc dans le 3e bloc). `add` : y ajouter ce bloc ; `set` : y régler le nombre (n), la valeur (v),
 * la condition (c), le signe (op) ou la liste (l) à `value` ; `run` : lancer. `t` vide : phrase par défaut.
 */
export interface GuideStep {
  t: string
  at?: (number | Branch)[]
  add?: BlockKind
  set?: 'n' | 'v' | 'c' | 'op' | 'l'
  value?: number | CondKey | CalcOp | number[]
  run?: boolean
}

export type CellType = 'void' | 'wall' | 'term' | 'exit' | 'door' | 'crystal' | 'signal' | 'pit' | 'trap' | 'floor'
  | 'gear' | 'motor' | 'turret' | 'rocket' | 'pad'
export type Fx = '' | 'bump' | 'fall' | 'jump' | 'win' | 'hit' | 'zap' | 'shield' | 'activate' | 'launch' | 'land'

export interface Frame {
  x: number
  y: number
  dir: number
  rot: number
  door: boolean
  got: Record<string, true>
  vars: Record<string, number>
  list: number[] | null
  loops: Record<string, string | number>
  logLen: number
  active: string | null
  fx: Fx
  say: Msg | null
  /** temps du monde (une unité par action de Bip) : position des drones et état des tourelles */
  t: number
  /** roue dentée activée : le moteur tourne, la fusée peut décoller */
  power: boolean
  launched: boolean
  /** drones neutralisés (indices dans definition.drones) */
  zapped: number[]
  /** case où un drone vient d'exploser */
  boom: [number, number] | null
  /** cibles de comète déjà éteintes par le bouclier (« x,y ») */
  cleared?: string[]
  /** l'escorte de Bip */
  agents?: AgentPose[]
  /** blindés touchés une fois */
  hurt?: number[]
  /** tirs des agents pendant cette image : agent, case visée */
  shots?: { from: number; at: [number, number] }[]
}

export interface AgentPose {
  x: number
  y: number
  dir: number
  rot: number
  /** activé : suit Bip et tire ; éteint : immobile, ignoré des ennemis */
  on: boolean
  ko: boolean
}

export interface SimResult {
  frames: Frame[]
  log: Msg[]
  ok: boolean
  msg: Msg | null
}
