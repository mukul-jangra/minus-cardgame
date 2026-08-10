export enum Suit {
  Clubs = 'clubs',
  Diamonds = 'diamonds',
  Hearts = 'hearts',
  Spades = 'spades',
}

export enum Rank {
  Two = 2,
  Three = 3,
  Four = 4,
  Five = 5,
  Six = 6,
  Seven = 7,
  Eight = 8,
  Nine = 9,
  Ten = 10,
  Jack = 11,
  Queen = 12,
  King = 13,
  Ace = 14,
}

export interface Card {
  suit: Suit
  rank: Rank
}

export interface Trick {
  cards: { playerId: number; card: Card }[]
  leadSuit: Suit | null
  winnerId: number | null
}

export interface Bid {
  playerId: number
  amount: number
  trumpSuit: Suit | null
}

export type GamePhase =
  | 'waiting'
  | 'dealing_initial'
  | 'bidding'
  | 'raising'
  | 'drawing'
  | 'final_bidding'
  | 'playing'
  | 'round_end'
  | 'game_over'

export interface PlayerState {
  id: number
  name: string
  hand: Card[]
  bid: number | null
  bidTrumpSuit: Suit | null
  tricksWon: number
  score: number
  isConnected: boolean
  isAI: boolean
  uid?: string
  photoURL?: string | null
  replacedByAI?: boolean
}

export interface RoundState {
  dealerId: number
  trumpSuit: Suit | null
  bids: Bid[]
  passedPlayers: number[]
  currentBidderId: number
  highestBid: Bid | null
  tricks: Trick[]
  currentTrick: Trick | null
  currentPlayerId: number
  cardsPlayedThisTrick: number
  trickAwaitingSettlement?: boolean
}

export type AIDifficulty = 'easy' | 'medium' | 'hard'

export interface GameOptions {
  mustBeat: boolean
  bidWithSuit: boolean
  maxRounds: number
  numPlayers: number
  aiDifficulty: AIDifficulty
}

export const DEFAULT_GAME_OPTIONS: GameOptions = {
  mustBeat: true,
  bidWithSuit: true,
  maxRounds: 0,
  numPlayers: 4,
  aiDifficulty: 'medium',
}

export interface TrickResult {
  winnerId: number
  cards: { playerId: number; card: Card }[]
}

export interface RoundResult {
  roundNumber: number
  scores: { playerId: number; bid: number | null; tricksWon: number; delta: number }[]
  tricks: TrickResult[]
}

export interface GameState {
  phase: GamePhase
  players: PlayerState[]
  currentRound: RoundState | null
  completedRounds: number
  targetScore: number
  options: GameOptions
  logs: string[]
  pendingPlay: { card: Card; playerId: number } | null
  roundHistory: RoundResult[]
}

export interface GameAction {
  type: string
  payload: any
}

export const SUIT_SYMBOLS: Record<Suit, string> = {
  [Suit.Clubs]: '♣',
  [Suit.Diamonds]: '♦',
  [Suit.Hearts]: '♥',
  [Suit.Spades]: '♠',
}

export const SUIT_COLORS: Record<Suit, string> = {
  [Suit.Clubs]: '#1a1a1a',
  [Suit.Diamonds]: '#e74c3c',
  [Suit.Hearts]: '#e74c3c',
  [Suit.Spades]: '#1a1a1a',
}

export const RANK_LABELS: Record<Rank, string> = {
  [Rank.Two]: '2',
  [Rank.Three]: '3',
  [Rank.Four]: '4',
  [Rank.Five]: '5',
  [Rank.Six]: '6',
  [Rank.Seven]: '7',
  [Rank.Eight]: '8',
  [Rank.Nine]: '9',
  [Rank.Ten]: '10',
  [Rank.Jack]: 'J',
  [Rank.Queen]: 'Q',
  [Rank.King]: 'K',
  [Rank.Ace]: 'A',
}

export const PLAYER_COLORS = ['#3498db', '#e74c3c', '#2ecc71', '#f39c12']

export const MIN_BID = 5
export const MIN_FINAL_BID = 2
export const MAX_TRICKS = 13
export const HAND_SIZE_INITIAL = 5
export const HAND_SIZE_TOTAL = 13
export const DEFAULT_TARGET_SCORE = 21
export const TARGET_SCORE_OPTIONS = [11, 21, 31, 0] as const
