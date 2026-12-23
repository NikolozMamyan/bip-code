import type { IconName } from '../hub/ui'
import type { Block, LevelContent, LevelDefinition, Program } from '../game/types'

export interface User {
  id: string
  displayName: string
  email: string | null
  /** Adresse confirmée par le lien reçu par e-mail. */
  emailVerified?: boolean
  /** Accepte les e-mails d'animation (rappels, monde terminé). */
  newsOptIn?: boolean
  /** Accepte les alertes de jeu par e-mail (défi, ami, aide). */
  alertsOptIn?: boolean
  /** compte qui n'a jamais accepté les e-mails de Bip : on peut le lui proposer */
  newsAsk?: boolean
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
  /** trouvailles de Bip, débloquées au fil des missions */
  finds: string[]
}

export interface ReviewReason {
  id: 'draws' | 'errors' | 'hints' | 'skill' | 'shorter' | 'old' | 'prepare'
  n: number
  /** mission à préparer (raison « prepare ») */
  for?: string
}

export interface Review {
  items: { level: string; track: string; stars: number; skill: string | null; reasons: ReviewReason[]; /** famille d'Infinite pour un exercice neuf */ exercise: string | null }[]
  /** prochain jour utile, s'il n'y a rien à revoir */
  next: string | null
  /** missions réussies : 0 = pas encore d'historique */
  done: number
}

export type Feature = 'daily' | 'expeditions' | 'infinite' | 'arena' | 'lab' | 'creator' | 'home' | 'review' | 'founder_interest' | 'payments' | 'parents' | 'education' | 'courses' | 'emails'

export interface GameConfig {
  features: Record<Feature, boolean>
  worlds: WorldInfo[]
}

/** Mission hors parcours : même forme qu'un niveau, `slug` est son code. */
export interface Puzzle extends Level {
  source: 'infinite' | 'daily' | 'level' | 'creator' | 'lab' | 'course'
  mode: string | null
  family: string | null
  difficulty: number
  author?: string | null
  /** mission d'un parcours : la suivante, s'il en reste une */
  course?: { id: string; name: string; num: number; total: number; next: string | null }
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
  crystals: number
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
  kind: 'skill' | 'milestone' | 'final'
  earned: boolean
  earnedAt: string | null
  progress: { current: number; target: number }
  /** `worlds` : seulement dans le certificat final, à la place des missions */
  certificate?: { levels: { slug: string; stars: number }[]; worlds?: { id: string; stars: number; maxStars: number }[]; stars: number; maxStars: number }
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
  founder: boolean
  invite: { code: string; invited: number; active: number }
  avatars: { id: string; badge: string | null; unlocked: boolean }[]
}

export interface LeaderboardEntry {
  id: number
  /** on peut lui proposer un duel (son réglage le permet) */
  challenge: boolean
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

/** Fiche publique d'un joueur (communauté). */
export interface PlayerCard {
  id: number
  displayName: string
  avatar: string
  guest: boolean
  me: boolean
  since: string
  playerLevel: number
  stars: number
  levelsDone: number
  perfectLevels: number
  rank: number | null
  streak: { current: number; best: number }
  badges: string[]
  duels: { wins: number; losses: number; draws: number }
  friend: 'none' | 'pending' | 'friend'
  challenge: boolean
  /** il peut m'aider sur la mission où je bloque */
  help: { level: string; title: string } | null
}

export interface HelpHint { level: string; title: string; block: Block; helper: string }

type Who = { displayName: string; avatar: string }
/** Alertes de l'accueil : aide demandée (friendId : sa demande d'ami à accepter) ou reçue, défis de duel sans réponse. */
export type Alert =
  | { kind: 'helpAsked'; id: number; from: Who; title: string; friendId: number | null }
  | { kind: 'helpGiven'; id: number; from: Who; title: string; block: Block }
  | { kind: 'duelPostponed'; code: string; from: Who | null }
  | { kind: 'duelWaiting'; code: string; from: Who | null }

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
  online: number
  /** Robots probables d'avant la détection automatique, encore comptés */
  oldBots: number
  visitors: {
    id: number
    /** Pourquoi il n'est pas compté ; null s'il l'est */
    state: 'me' | 'hidden' | 'bot' | null
    admin: boolean
    online: boolean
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
  sources: { source: string; visitors: number; players: number; won: number; tutorial: number; registered: number; daily: number; world1: number; adventure: number; eligible7: number; back7: number }[]
  modes: { mode: string; opened: number; players: number; wins: number; again: number; registered: number }[]
  missions: { mode: string; ref: string; started: number; completed: number; fails: number; hints: number; abandoned: number }[]
  failures: { reason: string; total: number }[]
  founderInterest: number
}

/** Écran admin « Missions » : chaque mission, qui la joue et combien d'essais */
export interface AdminMissionPlayer { name: string; registered: boolean; won: boolean; stars: number; runs: number; fails: number; last: string }
export interface AdminMission { slug: string; num: string; name: string; guide: boolean | null; playing: number; won: number; players: AdminMissionPlayer[] }
export interface AdminMissions { tracks: { track: string; name: string; levels: AdminMission[] }[] }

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

/** Duel coup par coup : un bloc par tour, chacun son Bip sur la même carte. */
/** Bloc du duel : avancer peut finir par un virage (t) */
export type DuelBlock = Block & { t?: 'left' | 'right' }
export interface VersusMove { p: 0 | 1; b: DuelBlock }
/** Image du plateau : Bips [x, y, direction, vies], porteur de chaque cristal (null : sur la carte), drones [x, y] (null : zappé). */
export interface DuelSnap { b: [[number, number, number, number], [number, number, number, number]]; g: (0 | 1 | null)[]; dr: ([number, number] | null)[] }
/** Une image d'un coup : effet, joueur qui joue, case visée, Bip touché (v), Bip renvoyé à sa base (tp). */
export interface DuelFrame extends DuelSnap { fx: 'turn' | 'step' | 'bump' | 'gem' | 'drone' | 'home' | 'zap' | 'boom' | 'hit' | 'tick' | ''; who: 0 | 1; at?: [number, number]; v?: 0 | 1; tp?: 0 | 1 }
export type DuelEvent = ['gem' | 'bump' | 'drone' | 'miss' | 'zapDrone' | 'hit' | 'steal', 0 | 1]
/** bot : Bip-Bot, adversaire robot présenté comme tel */
export interface VersusPlayer { displayName: string; avatar: string; me: boolean; online: boolean; bot: boolean }
export type VersusEnding = 'ko' | 'gems' | 'limit' | 'forfeit' | 'timeout' | 'cancel' | 'declined'
export type ChallengeFrom = 'everyone' | 'friends' | 'nobody'
export interface Versus {
  code: string
  status: 'open' | 'playing' | 'done'
  /** ma place (0 : j'ai lancé le duel et je joue en premier), null si je regarde sans jouer */
  seat: 0 | 1 | null
  turn: 0 | 1
  /** 0 ou 1 : ce joueur a gagné ; 2 : match nul */
  winner: 0 | 1 | 2 | null
  ending: VersusEnding | null
  /** grille (« # » mur, « G » cristal), bases [x, y, direction] des joueurs 0 et 1, places des cristaux */
  map: { id: string; name: string; color: string; grid: string[]; bases: [number, number, number][]; gems: [number, number][] }
  state: DuelSnap
  /** les deux derniers coups, image par image, pour les animer */
  replay: { n: number; p: 0 | 1; b: DuelBlock; frames: DuelFrame[]; events: DuelEvent[] }[]
  lives: number
  zapRange: number
  maxMove: number
  maxTurns: number
  players: [VersusPlayer | null, VersusPlayer | null]
  moves: VersusMove[]
  deadline: string | null
  createdAt: string
}
export interface VersusSummary {
  code: string
  status: Versus['status']
  map: string
  color: string
  opponent: { displayName: string; avatar: string; bot: boolean } | null
  myTurn: boolean
  /** on me défie : à accepter ou refuser */
  invited: boolean
  result: 'win' | 'lose' | 'draw' | 'declined' | null
  moves: number
  updatedAt: string
}

export interface Solution { displayName: string; avatar: string; blocks: number; cost: number; program: Program; me: boolean }

export interface Friend { id: number; displayName: string; avatar: string }
export interface Friends { code: string; friends: Friend[]; received: Friend[]; sent: number }

/** `challenge` : on peut le défier en duel coup par coup (son réglage le permet). */
export interface BoardEntry { id: number; challenge: boolean; rank: number; displayName: string; avatar: string; guest: boolean; score: number; me: boolean }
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

export interface CollectionSummary { code: string; name: string; missions: number }
export interface Collection {
  code: string
  name: string
  author: string
  mine: boolean
  missions: { code: string; name: string; author: string | null; stars: number | null }[]
}

interface ContestEntry { code: string; name: string; author: string; status: Creation['status'] }
export interface Contest {
  id: number
  name: string
  story: string
  state: 'soon' | 'open' | 'closed'
  needs: string[]
  startsOn: string
  endsOn: string
  reward: number
  winner: string | null
  entries: ContestEntry[]
  mine: ContestEntry | null
}
export interface AdminContest extends Contest { texts: Record<'fr' | 'en', { name: string; story: string }> }

/* ---------- Labo, vaisseau, certificats, offres, classes ---------- */

export interface Project { code: string; name: string; terrain: 'room' | 'maze' | 'vault' | 'depot'; program: Program; updatedAt: string }

export type ShipSlot = 'skin' | 'trail'
/** `world` : le skin s'offre en finissant ce monde */
export interface ShipItem { id: string; slot: ShipSlot; name: string; unlocked: boolean; unlock: { badge?: string; level?: number; world?: string; crystals?: number; plan?: string } | null }
export interface Ship { slots: ShipSlot[]; items: ShipItem[]; layout: Partial<Record<ShipSlot, string>>; crystals: number }

export interface PublicCertificate { code: string; badge: string; player: string; earnedAt: string | null; stars: number; maxStars: number }

export interface PublicPortfolio {
  player: string
  avatar: string
  level: number
  stars: number
  maxStars: number
  missions: number
  missionsTotal: number
  certificates: { badge: string; earnedAt: string | null; stars: number; maxStars: number; code: string | null }[]
  creations: { code: string; name: string; players: number }[]
  records: { streak: number; infinite: number; survival: number }
}

export interface Offers {
  onSale: boolean
  /** clé Stripe de test : aucun vrai paiement */
  test: boolean
  plans: string[]
  subscription: { offer: string | null; endsAt: string | null; cancelled: boolean } | null
  interested: boolean
  founders: string[]
  offers: Offer[]
}
/** `soon` : promis mais pas encore prêt, montré à part */
export interface Offer { id: string; plan: string; price: number; currency: string; period: 'month' | 'year' | 'once' | null; name: string; items: string[]; soon: string[] }

/** Parcours de l'offre Famille. `access` : le joueur a l'offre ; `open` : mission jouable maintenant. */
export interface Course {
  id: string
  color: string
  written: boolean
  free: number
  avatar: string | null
  access: boolean
  name: string
  text: string
  done: string
  missions: { code: string; name: string; concept: string; stars: number; paid: boolean; open: boolean }[]
}

export interface FamilyChild {
  /** 0 : le compte du parent lui-même */
  id: number
  name: string
  avatar: string
  missions: number
  missionsTotal: number
  stars: number
  level: number
  lastDay: string | null
  /** offre Famille seulement */
  detail: {
    days: { day: string; played: boolean }[]
    newMissions: number
    worlds: { id: string; name: string; color: string; done: number; total: number }[]
    skills: string[]
    skillsTotal: number
    review: { level: string; skill: string | null; reasons: ReviewReason[] }[]
    lastMission: string | null
  } | null
}
export interface Family {
  detailed: boolean
  max: number
  maxFamily: number
  code: string | null
  children: FamilyChild[]
  followedBy: { id: number; name: string; alias: string }[]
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
  /** classe créée par ce joueur : lui seul compose l'équipe */
  mine: boolean
  teacher: string
  colleagues: { id: number; name: string; me: boolean }[]
  assignments: string[]
  students: { id: number; alias: string; levels: number; stars: number; lastDay: string | null; assigned: (number | null)[] }[]
}

export interface AdminEvent { month: string; goal: number; reward: number; texts: Record<'fr' | 'en', { name: string; story: string }> }

/** « Quoi de neuf » : nouvelle écrite par un admin */
export interface NewsPost {
  id: number
  texts: Record<'fr' | 'en', { title: string; body: string; button: string }>
  hero: string
  screen: string
  status: 'draft' | 'sending' | 'done' | 'stopped'
  publishedAt: string | null
  sent: number
}

/** Alertes envoyées à l'admin ; `max` : plafond par jour */
export interface PlayerAlertSettings { email: string; onRegister: boolean; onPlay: boolean; max: number }

export interface AdminNews {
  posts: NewsPost[]
  /** joueurs qui recevraient une nouvelle publiée maintenant */
  audience: number
  heroes: string[]
  screens: string[]
  /** e-mails partis sur 30 jours, par type */
  kinds: Record<string, number>
}
