import { describe, it, expect } from 'vitest'
import { Suit, Rank, Card, GameState, PlayerState, DEFAULT_GAME_OPTIONS, MIN_BID, MAX_TRICKS } from '../types'
import { getLegalPlays } from '../gameEngine'
import { aiBid, aiFinalBid, aiPlayCard } from '../ai'

function card(suit: Suit, rank: number): Card {
  return { suit, rank: rank as Rank }
}

function makePlayers(count: number, handFor: Record<number, Card[]> = {}): PlayerState[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    name: `P${i}`,
    hand: handFor[i] ?? [],
    bid: null,
    bidTrumpSuit: null,
    tricksWon: 0,
    score: 0,
    isConnected: true,
    isAI: i !== 0,
  }))
}

function stateWith(players: PlayerState[], phase: GameState['phase'], round: GameState['currentRound']): GameState {
  return {
    phase,
    players,
    currentRound: round,
    completedRounds: 0,
    targetScore: 200,
    options: { ...DEFAULT_GAME_OPTIONS },
    logs: [],
    pendingPlay: null,
    roundHistory: [],
  } as GameState
}

const D = Suit.Diamonds
const H = Suit.Hearts
const S = Suit.Spades
const C = Suit.Clubs

describe('aiBid', () => {
  it('returns a bid in the legal range when valid', () => {
    const players = makePlayers(4, {
      1: [card(S, 14), card(S, 13), card(S, 12), card(S, 2), card(H, 14)],
    })
    const state = stateWith(players, 'bidding', {
      dealerId: 0,
      trumpSuit: null,
      bids: [],
      passedPlayers: [],
      currentBidderId: 1,
      highestBid: null,
      tricks: [],
      currentTrick: null,
      currentPlayerId: 0,
      cardsPlayedThisTrick: 0,
    })
    for (let i = 0; i < 20; i++) {
      const bid = aiBid(state, 1)
      if (bid) {
        expect(bid.amount).toBeGreaterThanOrEqual(MIN_BID)
        expect(bid.amount).toBeLessThanOrEqual(MAX_TRICKS)
      }
    }
  })
})

describe('aiFinalBid', () => {
  it('never exceeds max tricks or falls below minimum', () => {
    const players = makePlayers(4, {
      2: [card(S, 14), card(S, 13), card(S, 12), card(S, 11), card(H, 14), card(H, 13), card(H, 12), card(H, 11), card(C, 14), card(C, 13), card(C, 12), card(C, 11), card(D, 14)],
    })
    const state = stateWith(players, 'final_bidding', {
      dealerId: 0,
      trumpSuit: S,
      bids: [],
      passedPlayers: [],
      currentBidderId: 2,
      highestBid: { playerId: 0, amount: 8, trumpSuit: S },
      tricks: [],
      currentTrick: null,
      currentPlayerId: 0,
      cardsPlayedThisTrick: 0,
    })
    const amount = aiFinalBid(state, 2)
    expect(amount).toBeGreaterThanOrEqual(2)
    expect(amount).toBeLessThanOrEqual(MAX_TRICKS)
  })
})

describe('aiPlayCard', () => {
  it('always returns a legal card across varied states', () => {
    const scenarios: { hand: Card[]; trick: { playerId: number; card: Card }[]; n: number }[] = [
      // leading
      { hand: [card(D, 6), card(D, 10), card(H, 9), card(S, 13)], trick: [], n: 0 },
      // follow suit with beating option
      { hand: [card(D, 6), card(D, 10)], trick: [{ playerId: 3, card: card(D, 8) }], n: 1 },
      // trump led: cannot beat, but must still follow trump suit
      { hand: [card(D, 6), card(S, 13)], trick: [{ playerId: 3, card: card(D, 8) }], n: 1 },
      // 2nd player must trump
      { hand: [card(D, 2), card(C, 14)], trick: [{ playerId: 3, card: card(H, 9) }], n: 1 },
      // later player must beat trump winner
      { hand: [card(D, 10), card(C, 14)], trick: [{ playerId: 3, card: card(H, 9) }, { playerId: 1, card: card(D, 8) }], n: 2 },
      // last player, trick full
      { hand: [card(D, 10)], trick: [{ playerId: 3, card: card(D, 8) }, { playerId: 1, card: card(D, 2) }, { playerId: 2, card: card(D, 5) }], n: 3 },
    ]

    for (const sc of scenarios) {
      for (const difficulty of ['easy', 'medium', 'hard'] as const) {
        const players = makePlayers(4, { 0: sc.hand })
        players[0].isAI = true
        const leadSuit = sc.trick[0]?.card.suit ?? null
        const state = stateWith(players, 'playing', {
          dealerId: 3,
          trumpSuit: D,
          bids: [],
          passedPlayers: [],
          currentBidderId: 0,
          highestBid: null,
          tricks: [],
          currentTrick: { cards: sc.trick, leadSuit, winnerId: null },
          currentPlayerId: 0,
          cardsPlayedThisTrick: sc.n,
          trickAwaitingSettlement: false,
        })
        state.options.aiDifficulty = difficulty
        const idx = aiPlayCard(state, 0)
        expect(getLegalPlays(state, 0)).toContain(idx)
      }
    }
  })
})
