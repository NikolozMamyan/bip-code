import type { IconName } from '../hub/ui'
import type { LevelContent, LevelDefinition, Program } from '../game/types'

export interface User {
  id: string
  displayName: string
  email: string | null
  guest: boolean
  /** Compte de test : tous les niveaux sont ouverts. */
  admin?: boolean
  avatar: string
  createdAt: string
  registeredAt: string | null
  tutorialCompletedAt: string | null
}

export interface Tokens {
  tokenType: 'Bearer'
  accessToken: string
  expiresIn: number
  accessExpiresAt: string
  refreshToken: string
  refreshExpiresAt: string
}

export interface AuthResponse {
  user: User
  tokens: Tokens | null
  mergedLevels?: number
  upgradedFromGuest?: boolean
}

export interface Level {
  slug: string
  track: string
  position: number
  optimalBlocks: number
  maxBlocks: number | null
  definition: LevelDefinition
  content: LevelContent
}

export interface LevelProgress {
  level: string
  stars: number
  bestBlockCount: number
  bestProgram: Program
  completions: number
  firstCompletedAt: string
  updatedAt: string
}

export interface ProgressResponse {
  progress: LevelProgress[]
  totalStars: number
  tutorialCompletedAt: string | null
}

/** Un monde de l'aventure, décrit par l'API : en ajouter un ne demande aucun changement ici. */
export interface WorldInfo {
  id: string
  requires: string | null
  color: string
  scene: string
  difficulty: number
  skills: string[]
  missions: number
  name: string
  tag: string
  brand: string
  locked: string
  start: string
  doneTitle: string
  doneText: string
  /** pièce du vaisseau réparée en finissant ce monde : icône et nom */
  part: IconName
  partName: string
  /** ce que dit Bip en arrivant */
  story: string[]
}

export interface ReviewReason {
  id: 'draws' | 'errors' | 'hints' | 'skill' | 'shorter' | 'old' | 'prepare'
  n: number
  /** mission à préparer (raison « prepare ») */
  for?: string
}

export interface Review {
  items: { level: string; track: string; stars: number; skill: string | null; reasons: ReviewReason[] }[]
  /** prochain jour utile, s'il n'y a rien à revoir */
  next: string | null
  /** missions réussies : 0 = pas encore d'historique */
  done: number
}

export type Feature = 'daily' | 'expeditions' | 'infinite' | 'arena' | 'lab' | 'creator' | 'home' | 'review' | 'founder_interest' | 'payments' | 'education'

export interface GameConfig {
  features: Record<Feature, boolean>
  worlds: WorldInfo[]
}

/** Mission hors parcours : même forme qu'un niveau, `slug` est son code. */
export interface Puzzle extends Level {
  source: 'infinite' | 'daily' | 'level' | 'creator' | 'lab'
  mode: string | null
  family: string | null
  difficulty: number
  author?: string | null
  result: { stars: number; blocks: number; cost: number; program: Program; completions: number } | null
}

export interface XpLevel {
  total: number
  level: number
  into: number
  needed: number
}

export interface Streak {
  current: number
  best: number
  today: boolean
  restLeft: number
  week: number
  goal: number
}

export interface Expedition {
  id: string
  week: string
  endsAt: string
  objectives: { tag: string; current: number; target: number }[]
  completed: boolean
  justCompleted?: boolean
  reward: number
  name?: string
}

export interface Rewards {
  xp: XpLevel & { gained: number; levelUp: boolean }
  items: { kind: string; amount: number }[]
  streak: Streak
  expedition: Expedition | null
}

export interface Progression {
  xp: XpLevel
  streak: Streak & { days: string[] }
  expedition: Expedition | null
  monthly: { month: string; current: number; target: number; completed: boolean; reward: number; name: string; story: string } | null
  expeditionHistory: { week: string; amount: number; at: string }[]
}

export interface DailyChallenge {
  day: string
  tier: 'beginner' | 'intermediate' | 'advanced'
  code: string
  name: string
  concept: string
  color: string
  difficulty: number
  done: { stars: number; blocks: number } | null
  reward?: number
  players?: number
}

export interface InfiniteOverview {
  families: { id: string; color: string; concept: string; learned: boolean; difficulty: number; solved: number }[]
  solved: number
  unfinished: string | null
  survival: { best: number; active: { score: number } | null }
}

export interface SurvivalState {
  score: number
  best: number
  active: boolean
  puzzle: Puzzle | null
}

export interface PuzzleRanking {
  entries: { rank: number; displayName: string; avatar: string; guest: boolean; blocks: number; cost: number; me: boolean }[]
  total: number
  me: { rank: number; blocks: number; cost: number } | null
}

export interface CompletionResult {
  rewards?: Rewards
  newBadges: string[]
  stars: number
  blockCount: number
  firstCompletion: boolean
  newBest: boolean
  trackCompleted?: boolean
  totalStars?: number
}

export interface Violation {
  field: string
  message: string
}

export interface Badge {
  id: string
  kind: 'skill' | 'milestone'
  earned: boolean
  earnedAt: string | null
  progress: { current: number; target: number }
  certificate?: { levels: { slug: string; stars: number }[]; stars: number; maxStars: number }
}

export interface Profile {
  user: User
  stats: {
    stars: number
    maxStars: number
    levelsDone: number
    levelsTotal: number
    perfectLevels: number
    playerLevel: number
    xp: XpLevel
    streak: Streak
    badges: number
    rank: number | null
    players: number
  }
  badges: Badge[]
  invite: { code: string; invited: number; active: number }
  avatars: { id: string; badge: string | null; unlocked: boolean }[]
}

export interface LeaderboardEntry {
  rank: number
  displayName: string
  avatar: string
  guest: boolean
  stars: number
  levels: number
  playerLevel: number
  badges: number
  me: boolean
}

export interface Leaderboard {
  players: LeaderboardEntry[]
  me: { rank: number | null; stars: number; playerLevel: number }
  total: number
}

export interface FunnelCounts {
  visitors: number
  players: number
  played: number
  registered: number
}

export type VisitorStatus = 'prospect' | 'player' | 'registered'

export interface AdminStats {
  days: number
  totals: FunnelCounts
  sources: (FunnelCounts & { source: string })[]
  daily: (FunnelCounts & { day: string })[]
  visitors: {
    source: string
    medium: string | null
    campaign: string | null
    referrer: string | null
    device: 'mobile' | 'tablet' | 'desktop'
    sessions: number
    firstSeenAt: string
    lastSeenAt: string
    status: VisitorStatus
    displayName: string | null
    registeredAt: string | null
    levels: number
    stars: number
  }[]
}

export interface AdminInsights {
  trackedSince: string | null
  retention: { week: string; size: number; days: Record<number, { eligible: number; returned: number }> }[]
  modes: { mode: string; players: number; wins: number }[]
  missions: { mode: string; ref: string; started: number; completed: number; fails: number; hints: number; abandoned: number }[]
  failures: { reason: string; total: number }[]
  founderInterest: number
}

export interface AdminFlags {
  flags: { name: Feature; enabled: boolean; ready: boolean }[]
  log: { admin: string | null; action: string; target: string; detail: string | null; at: string }[]
}

/* ---------- Arène et Créateur ---------- */

export interface Duel {
  code: string
  owner: string | null
  mine: boolean
  joined: boolean
  createdAt: string
  puzzles: { code: string; name: string; concept: string; color: string; done: { stars: number; blocks: number } | null }[]
  players: { displayName: string; avatar: string; guest: boolean; solved: number; blocks: number; cost: number; rank: number | null; me: boolean }[]
}

export interface DuelSummary {
  code: string
  owner: string | null
  mine: boolean
  missions: number
  players: number
  finished: number
  rank: number | null
  createdAt: string
}

export interface Solution { displayName: string; avatar: string; blocks: number; cost: number; program: Program; me: boolean }

export interface Friend { id: number; displayName: string; avatar: string }
export interface Friends { code: string; friends: Friend[]; received: Friend[]; sent: number }

export interface BoardEntry { rank: number; displayName: string; avatar: string; guest: boolean; score: number; me: boolean }
export interface Board { entries: BoardEntry[]; me: BoardEntry | null }

export interface Creation {
  code: string
  name: string
  author: string | null
  status: 'private' | 'pending' | 'public' | 'hidden'
  blocks: number
  players: number
  reports: number
}

/* ---------- Labo, vaisseau, certificats, offres, classes ---------- */

export interface Project { code: string; name: string; terrain: 'room' | 'maze' | 'vault'; program: Program; updatedAt: string }

export interface ShipItem { id: string; slot: string; icon: string; name: string; unlocked: boolean; unlock: { badge?: string; level?: number } | null }
export interface Ship { slots: string[]; items: ShipItem[]; layout: Record<string, string> }

export interface PublicCertificate { code: string; badge: string; player: string; earnedAt: string | null; stars: number; maxStars: number }

export interface Offers {
  onSale: boolean
  plans: string[]
  interested: boolean
  offers: { id: string; price: number; currency: string; period: 'month' | 'year' | 'once' | null; name: string; items: string[] }[]
}

export interface School { id: number; name: string; seats: number; endsAt: string | null; open: boolean; used: number; teachers: number }
export interface ClassOverview {
  schools: School[]
  teaching: { code: string; name: string; school: string; students: number }[]
  learning: { code: string; name: string; alias: string; assignments: { level: string; stars: number | null }[] }[]
}
export interface ClassReport {
  code: string
  name: string
  school: string
  open: boolean
  assignments: string[]
  students: { id: number; alias: string; levels: number; stars: number; lastDay: string | null; assigned: (number | null)[] }[]
}

export interface AdminEvent { month: string; goal: number; reward: number; texts: Record<'fr' | 'en', { name: string; story: string }> }
