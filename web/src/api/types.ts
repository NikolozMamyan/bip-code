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

export interface CompletionResult {
  newBadges: string[]
  stars: number
  blockCount: number
  firstCompletion: boolean
  newBest: boolean
  trackCompleted: boolean
  totalStars: number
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
