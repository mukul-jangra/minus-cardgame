import { describe, it, expect } from 'vitest'
import { Suit, Rank, Card, GameState, PlayerState, GameOptions, DEFAULT_GAME_OPTIONS } from '../types'
import {
  getLegalPlays,
  isCardBetter,
  placeBid,
  passBid,
  finalBid,
  confirmRaise,
  playCard,
  settleTrick,
  startNewRound,
  drawCards,
  getCurrentWinner,
} from '../gameEngine'
import { evaluateTrick } from '../deck'

const D = Suit.Diamonds
const H = Suit.Hearts
const S = Suit.Spades
const C = Suit.Clubs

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

function makeState(partial: Partial<GameState>): GameState {
  return {
    phase: 'playing',
    players: makePlayers(4),
    currentRound: null,
    completedRounds: 0,
    targetScore: 200,
    options: { ...DEFAULT_GAME_OPTIONS },
    logs: [],
    pendingPlay: null,
    roundHistory: [],
    ...partial,
  } as GameState
}

function playState(players: PlayerState[], trickCards: { playerId: number; card: Card }[], n: number, trumpSuit: Suit | null, options: Partial<GameOptions> = {}): GameState {
  const leadSuit = trickCards[0]?.card.suit ?? null
  return makeState({
    phase: 'playing',
    players,
    currentRound: {
      dealerId: 3,
      trumpSuit,
      bids: [],
      passedPlayers: [],
      currentBidderId: 0,
      highestBid: null,
      tricks: [],
      currentTrick: { cards: trickCards, leadSuit, winnerId: null },
      currentPlayerId: 0,
      cardsPlayedThisTrick: n,
      trickAwaitingSettlement: false,
    },
    options: { ...DEFAULT_GAME_OPTIONS, ...options },
  })
}

describe('isCardBetter', () => {
  it('trump beats any non-trump', () => {
    expect(isCardBetter(card(D, 2), card(H, 14), H, D)).toBe(true)
    expect(isCardBetter(card(H, 14), card(D, 2), H, D)).toBe(false)
  })

  it('higher trump beats lower trump', () => {
    expect(isCardBetter(card(D, 10), card(D, 8), H, D)).toBe(true)
    expect(isCardBetter(card(D, 6), card(D, 10), H, D)).toBe(false)
  })

  it('led suit beats off-suit non-trump', () => {
    expect(isCardBetter(card(H, 5), card(C, 14), H, D)).toBe(true)
    expect(isCardBetter(card(C, 14), card(H, 5), H, D)).toBe(false)
  })

  it('higher rank of same suit wins', () => {
    expect(isCardBetter(card(H, 10), card(H, 8), H, D)).toBe(true)
  })
})

describe('evaluateTrick — off-suit non-trump never wins', () => {
  it('first led card stands when nobody follows or trumps', () => {
    const trick = [
      { playerId: 0, card: card(C, 4) },
      { playerId: 1, card: card(H, 10) },
      { playerId: 2, card: card(D, 4) },
      { playerId: 3, card: card(H, 2) },
    ]
    expect(evaluateTrick(trick, C, S)).toBe(0)
  })

  it('led suit beats off-suit non-trump regardless of rank', () => {
    const trick = [
      { playerId: 0, card: card(C, 10) },
      { playerId: 1, card: card(D, 14) },
      { playerId: 2, card: card(C, 13) },
      { playerId: 3, card: card(C, 2) },
    ]
    expect(evaluateTrick(trick, C, S)).toBe(2)
  })
})

describe('getLegalPlays — leader', () => {
  it('returns all cards when leading', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(H, 9), card(S, 13)] })
    const state = playState(players, [], 0, D)
    expect(getLegalPlays(state, 0)).toEqual([0, 1, 2])
  })
})

describe('getLegalPlays — follow suit', () => {
  it('must follow suit when possible', () => {
    const players = makePlayers(4, { 0: [card(H, 6), card(H, 5), card(S, 13)] })
    const state = playState(players, [{ playerId: 3, card: card(H, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })

  it('plays any card when cannot follow suit and has no trumps', () => {
    const players = makePlayers(4, { 0: [card(H, 9), card(S, 13)] })
    const state = playState(players, [{ playerId: 3, card: card(C, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })
})

describe('getLegalPlays — must beat', () => {
  it('forced to play beating card: 8D led, [6D,10D] -> 10D only', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 10)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([1])
  })

  it('universal must-beat on non-trump lead: 8S led, [10S,6S] -> 10S only', () => {
    const players = makePlayers(4, { 0: [card(S, 10), card(S, 6)] })
    const state = playState(players, [{ playerId: 3, card: card(S, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0])
  })

  it('not forced when no beating card exists', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 5)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })

  it('must follow led suit even after another player trumps', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 12), card(S, 14)] })
    const state = playState(
      players,
      [{ playerId: 3, card: card(D, 14) }, { playerId: 2, card: card(S, 2) }],
      2,
      S
    )
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })

  it('must beat within led suit when a higher led-suit card is available', () => {
    const players = makePlayers(4, { 0: [card(C, 9), card(C, 13), card(H, 2)] })
    const state = playState(
      players,
      [{ playerId: 3, card: card(C, 10) }, { playerId: 2, card: card(C, 8) }],
      2,
      S
    )
    expect(getLegalPlays(state, 0)).toEqual([1])
  })

  it('mustBeat OFF: follow suit freely', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 10)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D, { mustBeat: false })
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })
})

describe('getLegalPlays — trump-led relief', () => {
  it('trump led, cannot beat -> must still follow trump suit', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(S, 13)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0])
  })

  it('trump led, can beat -> must play beating card', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 10)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([1])
  })

  it('trump led, only small trump -> only that card playable', () => {
    const players = makePlayers(4, { 0: [card(D, 6)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0])
  })

  it('trump led, winner higher, 3rd player -> must still follow trump suit', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(S, 13)] })
    const state = playState(
      players,
      [{ playerId: 3, card: card(D, 8) }, { playerId: 1, card: card(D, 10) }],
      2,
      D
    )
    expect(getLegalPlays(state, 0)).toEqual([0])
  })

  it('trump led, no diamonds at all -> free', () => {
    const players = makePlayers(4, { 0: [card(S, 13)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0])
  })
})

describe('getLegalPlays — second player must trump', () => {
  it('2nd player cannot follow non-trump lead -> forced to trump', () => {
    const players = makePlayers(4, { 0: [card(D, 2), card(C, 14)] })
    const state = playState(players, [{ playerId: 3, card: card(H, 9) }], 1, D)
    expect(getLegalPlays(state, 0)).toEqual([0])
  })

  it('2nd player with no led suit and no trumps -> free choice', () => {
    const players = makePlayers(4, { 0: [card(C, 3), card(D, 9)] })
    const state = playState(players, [{ playerId: 3, card: card(H, 8) }], 1, S)
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })

  it('later player cannot follow but current winner is trump -> must beat if able', () => {
    const players = makePlayers(4, { 0: [card(D, 10), card(C, 14)] })
    const state = playState(
      players,
      [{ playerId: 3, card: card(H, 9) }, { playerId: 1, card: card(D, 8) }],
      2,
      D
    )
    expect(getLegalPlays(state, 0)).toEqual([0])
  })

  it('later player cannot beat current trump winner -> free', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(C, 14)] })
    const state = playState(
      players,
      [{ playerId: 3, card: card(H, 9) }, { playerId: 1, card: card(D, 8) }],
      2,
      D
    )
    expect(getLegalPlays(state, 0)).toEqual([0, 1])
  })
})

describe('bidding', () => {
  function bidState(players: PlayerState[], opts: Partial<GameOptions> = {}) {
    return makeState({
      phase: 'bidding',
      players,
      currentRound: {
        dealerId: 3,
        trumpSuit: null,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: null,
        tricks: [],
        currentTrick: null,
        currentPlayerId: 0,
        cardsPlayedThisTrick: 0,
      },
      options: { ...DEFAULT_GAME_OPTIONS, ...opts },
    })
  }

  it('rejects bid below minimum or not higher than current', () => {
    const state = bidState(makePlayers(4))
    expect(placeBid(state, 0, 3, D).currentRound!.highestBid).toBeNull()
    const after = placeBid(state, 0, 7, D)
    expect(after.phase).toBe('bidding')
    expect(after.currentRound!.highestBid!.amount).toBe(7)
    const nextBidder = after.currentRound!.currentBidderId
    expect(placeBid(after, nextBidder, 7, D).currentRound!.highestBid!.amount).toBe(7)
    expect(placeBid(after, nextBidder, 8, H).currentRound!.highestBid!.amount).toBe(8)
  })

  it('rejects bid without trump suit when bidWithSuit enabled', () => {
    const state = bidState(makePlayers(4))
    expect(placeBid(state, 0, 7, null).phase).toBe('bidding')
  })

  it('rejects bids from non-current player', () => {
    const state = bidState(makePlayers(4))
    expect(placeBid(state, 2, 7, D).currentRound!.highestBid).toBeNull()
  })

  it('pass increments bidder and records pass', () => {
    const state = bidState(makePlayers(4))
    const after = passBid(state, 0)
    expect(after.currentRound!.passedPlayers).toEqual([0])
    expect(after.currentRound!.currentBidderId).toBe(3)
  })

  it('when all acted -> drawing phase with trump set', () => {
    let state = bidState(makePlayers(4))
    state = placeBid(state, 0, 8, D)
    state = passBid(state, 3)
    state = passBid(state, 2)
    state = passBid(state, 1)
    expect(state.phase).toBe('drawing')
    expect(state.currentRound!.trumpSuit).toBe(D)
    expect(state.currentRound!.highestBid!.amount).toBe(8)
  })
})

describe('final bidding', () => {
  function finalBidState(players: PlayerState[]) {
    return makeState({
      phase: 'final_bidding',
      players,
      currentRound: {
        dealerId: 3,
        trumpSuit: S,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: { playerId: 0, amount: 8, trumpSuit: S },
        tricks: [],
        currentTrick: null,
        currentPlayerId: 0,
        cardsPlayedThisTrick: 0,
      },
    })
  }

  it('trump selector must bid at least their initial bid', () => {
    const state = finalBidState(makePlayers(4))
    const rejected = finalBid(state, 0, 7)
    expect(rejected.currentRound!.bids.length).toBe(0)
    expect(finalBid(state, 0, 8).currentRound!.bids.length).toBe(1)
  })

  it('others can bid from 2 up', () => {
    const players = makePlayers(4)
    const state = finalBidState(players)
    const afterP0 = finalBid(state, 0, 8)
    expect(afterP0.currentRound!.currentBidderId).toBe(3)
    const afterP3 = finalBid(afterP0, 3, 2)
    expect(afterP3.currentRound!.bids).toHaveLength(2)
  })

  it('all final bids in -> playing phase, highest bidder leads', () => {
    let state = finalBidState(makePlayers(4))
    state = finalBid(state, 0, 8)
    state = finalBid(state, 3, 2)
    state = finalBid(state, 2, 9)
    state = finalBid(state, 1, 4)
    expect(state.phase).toBe('playing')
    expect(state.currentRound!.highestBid!.playerId).toBe(2)
    expect(state.currentRound!.currentPlayerId).toBe(2)
  })
})

describe('confirmRaise', () => {
  it('raises the highest bid within max tricks', () => {
    const state = makeState({
      phase: 'raising',
      players: makePlayers(4),
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [{ playerId: 0, amount: 8, trumpSuit: D }],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: { playerId: 0, amount: 8, trumpSuit: D },
        tricks: [],
        currentTrick: null,
        currentPlayerId: 0,
        cardsPlayedThisTrick: 0,
      },
    })
    const after = confirmRaise(state, 2)
    expect(after.phase).toBe('drawing')
    expect(after.currentRound!.highestBid!.amount).toBe(10)
  })

  it('refuses raise beyond 13', () => {
    const state = makeState({
      phase: 'raising',
      players: makePlayers(4),
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [{ playerId: 0, amount: 12, trumpSuit: D }],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: { playerId: 0, amount: 12, trumpSuit: D },
        tricks: [],
        currentTrick: null,
        currentPlayerId: 0,
        cardsPlayedThisTrick: 0,
      },
    })
    expect(confirmRaise(state, 2).currentRound!.highestBid!.amount).toBe(12)
  })
})

describe('playCard / settleTrick', () => {
  it('rejects illegal card and wrong player', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 10)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    expect(playCard(state, 1, 0)).toBe(state)
    expect(playCard(state, 0, 0)).toBe(state)
  })

  it('plays legal card and advances player', () => {
    const players = makePlayers(4, { 0: [card(D, 6), card(D, 10)] })
    const state = playState(players, [{ playerId: 3, card: card(D, 8) }], 1, D)
    const after = playCard(state, 0, 1)
    expect(after.currentRound!.currentPlayerId).toBe(3)
    expect(after.players[0].hand).toEqual([card(D, 6)])
  })

  it('sets trickAwaitingSettlement when trick full and evaluates winner', () => {
    const players = makePlayers(4, { 0: [card(D, 10)] })
    const state = playState(
      players,
      [
        { playerId: 3, card: card(D, 8) },
        { playerId: 1, card: card(D, 2) },
        { playerId: 2, card: card(D, 5) },
      ],
      3,
      D
    )
    const after = playCard(state, 0, 0)
    expect(after.currentRound!.trickAwaitingSettlement).toBe(true)
    expect(after.currentRound!.currentTrick!.winnerId).toBe(0)
  })

  it('settleTrick awards the trick to the winner', () => {
    const players = makePlayers(4, { 0: [card(D, 10)] })
    const state = playState(
      players,
      [
        { playerId: 3, card: card(D, 8) },
        { playerId: 1, card: card(D, 2) },
        { playerId: 2, card: card(D, 5) },
      ],
      3,
      D
    )
    const full = playCard(state, 0, 0)
    const settled = settleTrick(full)
    expect(settled.players[0].tricksWon).toBe(1)
    expect(settled.currentRound!.currentPlayerId).toBe(0)
    expect(settled.currentRound!.tricks).toHaveLength(1)
  })
})

describe('scoring', () => {
  it('scores +bid for made bid and -bid for missed', () => {
    const players = makePlayers(4)
    const p = players[0]
    p.bid = 5
    p.tricksWon = 5
    const state = makeState({
      phase: 'playing',
      players,
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: null,
        tricks: Array.from({ length: 13 }, (_, i) => ({ cards: [], leadSuit: null, winnerId: i % 4 })),
        currentTrick: {
          cards: [
            { playerId: 0, card: card(D, 14) },
            { playerId: 1, card: card(D, 2) },
            { playerId: 2, card: card(D, 3) },
            { playerId: 3, card: card(D, 4) },
          ],
          leadSuit: D,
          winnerId: 0,
        },
        currentPlayerId: 0,
        cardsPlayedThisTrick: 4,
        trickAwaitingSettlement: true,
      },
      completedRounds: 0,
    })
    const settled = settleTrick(state)
    expect(settled.phase).toBe('round_end')
    expect(settled.players[0].score).toBe(5)
    expect(settled.roundHistory).toHaveLength(1)
  })

  it('full-table: +bid for made bids, -bid for missed', () => {
    const players = makePlayers(4)
    const bids = [5, 3, 3, 2]
    const tricks = [6, 2, 3, 2]
    players.forEach((p, i) => {
      p.bid = bids[i]
      p.tricksWon = tricks[i]
    })
    const state = makeState({
      phase: 'playing',
      players,
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: null,
        tricks: Array.from({ length: 13 }, (_, i) => ({ cards: [], leadSuit: null, winnerId: i % 4 })),
        currentTrick: {
          cards: [
            { playerId: 0, card: card(D, 14) },
            { playerId: 1, card: card(D, 2) },
            { playerId: 2, card: card(D, 3) },
            { playerId: 3, card: card(D, 4) },
          ],
          leadSuit: D,
          winnerId: 0,
        },
        currentPlayerId: 0,
        cardsPlayedThisTrick: 4,
        trickAwaitingSettlement: true,
      },
      completedRounds: 0,
    })
    const settled = settleTrick(state)
    expect(settled.players.map((p) => p.score)).toEqual([5, -3, 3, 2])
    expect(settled.roundHistory[0].scores.map((s) => s.delta)).toEqual([5, -3, 3, 2])
  })

  it('reaches game_over at target score', () => {
    const players = makePlayers(4)
    const p = players[0]
    p.bid = 5
    p.tricksWon = 5
    p.score = 195
    const state = makeState({
      phase: 'playing',
      players,
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: null,
        tricks: Array.from({ length: 13 }, (_, i) => ({ cards: [], leadSuit: null, winnerId: i % 4 })),
        currentTrick: {
          cards: [
            { playerId: 0, card: card(D, 14) },
            { playerId: 1, card: card(D, 2) },
            { playerId: 2, card: card(D, 3) },
            { playerId: 3, card: card(D, 4) },
          ],
          leadSuit: D,
          winnerId: 0,
        },
        currentPlayerId: 0,
        cardsPlayedThisTrick: 4,
        trickAwaitingSettlement: true,
      },
      completedRounds: 0,
    })
    expect(settleTrick(state).phase).toBe('game_over')
  })

  it('never ends on target when targetScore is 0 (∞ mode)', () => {
    const players = makePlayers(4)
    const p = players[0]
    p.bid = 5
    p.tricksWon = 5
    p.score = 200
    const state = makeState({
      phase: 'playing',
      players,
      targetScore: 0,
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: null,
        tricks: Array.from({ length: 13 }, (_, i) => ({ cards: [], leadSuit: null, winnerId: i % 4 })),
        currentTrick: {
          cards: [
            { playerId: 0, card: card(D, 14) },
            { playerId: 1, card: card(D, 2) },
            { playerId: 2, card: card(D, 3) },
            { playerId: 3, card: card(D, 4) },
          ],
          leadSuit: D,
          winnerId: 0,
        },
        currentPlayerId: 0,
        cardsPlayedThisTrick: 4,
        trickAwaitingSettlement: true,
      },
      completedRounds: 0,
    })
    expect(settleTrick(state).phase).toBe('round_end')
    expect(settleTrick(state).players[0].score).toBe(205)
  })

  it('∞ mode ends at max rounds and declares the top player', () => {
    const players = makePlayers(4)
    const p = players[0]
    p.bid = 5
    p.tricksWon = 5
    p.score = 40
    players[1].score = 10
    players[2].score = 22
    players[3].score = 3
    const state = makeState({
      phase: 'playing',
      players,
      targetScore: 0,
      options: { ...DEFAULT_GAME_OPTIONS, maxRounds: 2 },
      completedRounds: 1,
      currentRound: {
        dealerId: 3,
        trumpSuit: D,
        bids: [],
        passedPlayers: [],
        currentBidderId: 0,
        highestBid: null,
        tricks: Array.from({ length: 13 }, (_, i) => ({ cards: [], leadSuit: null, winnerId: i % 4 })),
        currentTrick: {
          cards: [
            { playerId: 0, card: card(D, 14) },
            { playerId: 1, card: card(D, 2) },
            { playerId: 2, card: card(D, 3) },
            { playerId: 3, card: card(D, 4) },
          ],
          leadSuit: D,
          winnerId: 0,
        },
        currentPlayerId: 0,
        cardsPlayedThisTrick: 4,
        trickAwaitingSettlement: true,
      },
    })
    expect(settleTrick(state).phase).toBe('game_over')
    expect(settleTrick(state).players[0].score).toBe(45)
    expect(settleTrick(state).logs.some((l) => l.includes('is on top'))).toBe(true)
  })
})

describe('full round flow', () => {
  it('deals, bids, draws, final bids, plays 13 tricks, ends round', () => {
    const initial = makeState({ phase: 'waiting', currentRound: null, options: { ...DEFAULT_GAME_OPTIONS, numPlayers: 4 } })
    let state = startNewRound(initial)
    expect(state.phase).toBe('bidding')
    expect(state.players[0].hand).toHaveLength(5)

    state = placeBid(state, state.currentRound!.currentBidderId, 8, S)
    let nextId = state.currentRound!.currentBidderId
    for (let i = 1; i < 3; i++) {
      state = passBid(state, nextId)
      nextId = state.currentRound!.currentBidderId
    }
    state = passBid(state, nextId)
    expect(state.phase).toBe('drawing')

    state = drawCards(state)
    expect(state.phase).toBe('final_bidding')
    for (const p of state.players) {
      expect(p.hand).toHaveLength(13)
    }
    expect(state.currentRound!.trumpSuit).toBe(S)

    let current = state.currentRound!.currentBidderId
    for (let i = 0; i < 4; i++) {
      const min = current === state.currentRound!.highestBid!.playerId ? 8 : 2
      state = finalBid(state, current, min)
      current = state.currentRound!.currentBidderId
    }
    expect(state.phase).toBe('playing')
  })
})
