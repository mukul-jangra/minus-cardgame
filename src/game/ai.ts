import {
  Card,
  Suit,
  Rank,
  GameState,
  PlayerState,
  RoundState,
  AIDifficulty,
  MIN_BID,
  MIN_FINAL_BID,
  MAX_TRICKS,
} from './types'
import { getLegalPlays, isValidBid, passBid, playCard, finalBid, confirmRaise, isCardBetter } from './gameEngine'

interface SuitStrength {
  suit: Suit
  cards: Card[]
  highCards: number
  length: number
  estimatedTricks: number
}

function analyzeSuitStrength(cards: Card[], suit: Suit, trumpSuit: Suit | null): SuitStrength {
  const suitCards = cards.filter((c) => c.suit === suit)
  const sorted = [...suitCards].sort((a, b) => b.rank - a.rank)
  let highCards = 0

  for (const card of sorted) {
    if (suit === trumpSuit) {
      if (card.rank >= Rank.King) highCards++
    } else {
      if (card.rank >= Rank.Ace) highCards++
      else if (card.rank >= Rank.King && sorted.length >= 3) highCards++
      else if (card.rank >= Rank.Queen && sorted.length >= 4) highCards++
    }
  }

  let estimatedTricks = 0
  if (suit === trumpSuit) {
    estimatedTricks = Math.min(suitCards.length, highCards + Math.floor(suitCards.length / 2))
  } else {
    estimatedTricks = highCards
  }

  return {
    suit,
    cards: suitCards,
    highCards,
    length: suitCards.length,
    estimatedTricks,
  }
}

function getDifficulty(state: GameState): AIDifficulty {
  return state.options?.aiDifficulty ?? 'medium'
}

export function aiBid(state: GameState, playerId: number): { amount: number; trumpSuit: Suit | null } | null {
  const player = state.players[playerId]
  const round = state.currentRound
  if (!player || !round) return null

  const difficulty = getDifficulty(state)
  const hand = player.hand
  const suitStrengths = Object.values(Suit).map((s) =>
    analyzeSuitStrength(hand, s, null)
  )

  const maxSuit = suitStrengths.reduce((best, curr) =>
    curr.estimatedTricks > best.estimatedTricks ? curr : best
  )

  let estimatedTotalTricks = maxSuit.estimatedTricks
  for (const ss of suitStrengths) {
    if (ss.suit !== maxSuit.suit) {
      estimatedTotalTricks += ss.estimatedTricks * 0.3
    }
  }

  let bidAmount: number

  switch (difficulty) {
    case 'easy':
      bidAmount = Math.round(estimatedTotalTricks * 0.6 + Math.random() * 2)
      if (Math.random() < 0.3) return null
      break
    case 'hard':
      bidAmount = Math.round(estimatedTotalTricks * 1.1)
      break
    default:
      bidAmount = Math.round(estimatedTotalTricks)
  }

  bidAmount = Math.max(MIN_BID, Math.min(bidAmount, MAX_TRICKS))

  if (bidAmount < MIN_BID) return null

  if (!isValidBid(state, playerId, bidAmount)) return null

  return { amount: bidAmount, trumpSuit: maxSuit.suit }
}

export function aiPlayCard(state: GameState, playerId: number): number {
  const legalIndices = getLegalPlays(state, playerId)
  if (legalIndices.length === 0) return 0

  const player = state.players[playerId]
  const round = state.currentRound
  if (!player || !round) return legalIndices[0]

  const difficulty = getDifficulty(state)
  const trumpSuit = round.trumpSuit
  const currentTrick = round.currentTrick

  if (!currentTrick || currentTrick.cards.length === 0) {
    return aiLeadCard(player, trumpSuit, legalIndices, state, difficulty)
  }

  return aiFollowCard(player, round, legalIndices, state, difficulty)
}

function aiLeadCard(
  player: PlayerState,
  trumpSuit: Suit | null,
  legalIndices: number[],
  state: GameState,
  difficulty: AIDifficulty
): number {
  const hand = player.hand
  const legalCards = legalIndices.map((i) => ({ index: i, card: hand[i] }))
  const round = state.currentRound

  const nonTrumpCards = legalCards.filter(({ card }) => card.suit !== trumpSuit)
  const trumpCards = legalCards.filter(({ card }) => card.suit === trumpSuit)

  switch (difficulty) {
    case 'easy':
      return legalIndices[Math.floor(Math.random() * legalIndices.length)]

    case 'hard': {
      const tricksWon = player.tricksWon
      const bid = player.bid ?? 0

      if (tricksWon >= bid && nonTrumpCards.length > 0) {
        const weakNonTrump = nonTrumpCards.sort((a, b) => a.card.rank - b.card.rank)
        return weakNonTrump[0].index
      }

      if (nonTrumpCards.length > 0) {
        const strongCards = nonTrumpCards.filter(({ card }) => card.rank >= Rank.Ace)
        if (strongCards.length > 0) return strongCards[0].index

        const kingCards = nonTrumpCards.filter(({ card }) => card.rank === Rank.King)
        if (kingCards.length > 0 && nonTrumpCards.length >= 3) return kingCards[0].index
      }

      if (trumpCards.length > 0 && tricksWon < bid) {
        return trumpCards.sort((a, b) => a.card.rank - b.card.rank)[0].index
      }

      const weakCards = nonTrumpCards.sort((a, b) => a.card.rank - b.card.rank)
      if (weakCards.length > 0) return weakCards[0].index
      break
    }

    default: {
      if (nonTrumpCards.length > 0) {
        const strongCards = nonTrumpCards.filter(({ card }) => card.rank >= Rank.Ace)
        if (strongCards.length > 0) return strongCards[0].index
      }

      const weakCards = nonTrumpCards.sort((a, b) => a.card.rank - b.card.rank)
      if (weakCards.length > 0) return weakCards[0].index

      if (trumpCards.length > 0) {
        return trumpCards.sort((a, b) => a.card.rank - b.card.rank)[0].index
      }
    }
  }

  return legalIndices[0]
}

function aiFollowCard(
  player: PlayerState,
  round: RoundState,
  legalIndices: number[],
  state: GameState,
  difficulty: AIDifficulty
): number {
  const hand = player.hand
  const trick = round.currentTrick!
  const trumpSuit = round.trumpSuit
  const leadSuit = trick.leadSuit!
  const legalCards = legalIndices.map((i) => ({ index: i, card: hand[i] }))

  let bestCard = trick.cards[0].card
  let bestPlayerId = trick.cards[0].playerId

  for (let i = 1; i < trick.cards.length; i++) {
    const c = trick.cards[i]
    if (isCardBetter(c.card, bestCard, leadSuit, trumpSuit)) {
      bestCard = c.card
      bestPlayerId = c.playerId
    }
  }

  const needToWin = bestPlayerId !== player.id
  const tricksWon = player.tricksWon
  const bid = player.bid ?? 0

  switch (difficulty) {
    case 'easy':
      return legalCards.sort((a, b) => a.card.rank - b.card.rank)[0].index

    case 'hard': {
      if (needToWin) {
        const winningCards = legalCards.filter(({ card }) =>
          isCardBetter(card, bestCard, leadSuit, trumpSuit)
        ).sort((a, b) => a.card.rank - b.card.rank)

        if (winningCards.length > 0) {
          if (tricksWon >= bid) {
            return winningCards[0].index
          }

          const lowWinners = winningCards.filter(({ card }) => card.rank <= Rank.Jack)
          if (lowWinners.length > 0) return lowWinners[0].index

          if (winningCards[0].card.rank === Rank.Ace) {
            return winningCards[0].card.suit === trumpSuit ? winningCards[0].index : winningCards[0].index
          }

          return winningCards[0].index
        }

        const sorted = legalCards.sort((a, b) => a.card.rank - b.card.rank)
        return sorted[0].index
      }

      const sorted = legalCards.sort((a, b) => a.card.rank - b.card.rank)
      return sorted[0].index
    }

    default: {
      if (needToWin) {
        const winningCards = legalCards.filter(({ card }) =>
          isCardBetter(card, bestCard, leadSuit, trumpSuit)
        ).sort((a, b) => a.card.rank - b.card.rank)

        if (winningCards.length > 0) return winningCards[0].index
      }

      return legalCards.sort((a, b) => a.card.rank - b.card.rank)[0].index
    }
  }
}

export function aiPassBid(state: GameState, playerId: number): boolean {
  return aiBid(state, playerId) === null
}

export function aiFinalBid(state: GameState, playerId: number): number {
  const player = state.players[playerId]
  if (!player) return MIN_BID

  const difficulty = getDifficulty(state)
  const round = state.currentRound
  const trumpSelectorId = round?.highestBid?.playerId
  const isTrumpSelector = trumpSelectorId === playerId
  const minBid = isTrumpSelector ? Math.max(MIN_BID, round!.highestBid!.amount) : MIN_FINAL_BID

  const suitStrengths = Object.values(Suit).map((s) =>
    analyzeSuitStrength(player.hand, s, round?.trumpSuit ?? null)
  )

  let estimatedTricks = 0
  for (const ss of suitStrengths) {
    estimatedTricks += ss.estimatedTricks
  }
  const strongSuits = suitStrengths.filter((ss) => ss.estimatedTricks >= 2).length
  estimatedTricks = Math.round(estimatedTricks * 0.5 + strongSuits * 0.5)

  let bidAmount: number
  switch (difficulty) {
    case 'easy':
      bidAmount = Math.round(estimatedTricks * 0.7)
      break
    case 'hard':
      bidAmount = Math.round(estimatedTricks * 1.05)
      break
    default:
      bidAmount = estimatedTricks
  }

  return Math.max(minBid, Math.min(bidAmount, MAX_TRICKS))
}

export function aiRaiseBid(state: GameState): number {
  const round = state.currentRound
  if (!round || !round.highestBid) return 0
  const playerId = round.highestBid.playerId
  const player = state.players[playerId]
  if (!player) return 0

  const difficulty = getDifficulty(state)
  const hand = player.hand
  const trumpSuit = round.trumpSuit
  const suitStrengths = Object.values(Suit).map((s) =>
    analyzeSuitStrength(hand, s, null)
  )
  const strongSuits = suitStrengths.filter((ss) => ss.estimatedTricks >= 2).length
  const totalEst = Math.round(suitStrengths.reduce((s, ss) => s + ss.estimatedTricks, 0) * 0.5 + strongSuits * 0.5)

  const currentBid = round.highestBid.amount
  const maxRaise = Math.min(MAX_TRICKS - currentBid, 3)
  if (maxRaise <= 0) return 0

  switch (difficulty) {
    case 'easy':
      return Math.random() < 0.3 ? Math.min(maxRaise, 1) : 0
    case 'hard':
      if (totalEst > currentBid + 2) return Math.min(maxRaise, 2)
      if (totalEst > currentBid) return 1
      return 0
    default:
      if (totalEst > currentBid + 2) return Math.min(maxRaise, 2)
      if (totalEst > currentBid) return 1
      return 0
  }
}

export function aiThinkingDelay(state: GameState): number {
  const difficulty = state.options?.aiDifficulty ?? 'medium'
  const base = difficulty === 'easy' ? 600 : difficulty === 'hard' ? 1300 : 900
  const variance = Math.round(Math.random() * 300)
  if (state.phase === 'playing') {
    return difficulty === 'easy' ? 450 : difficulty === 'hard' ? 900 : 650
  }
  return base + variance
}

export function processAITurn(state: GameState): GameState {  const round = state.currentRound
  if (!round) return state

  const currentId = state.phase === 'bidding' || state.phase === 'final_bidding'
    ? round.currentBidderId
    : round.currentPlayerId
  const currentPlayer = state.players[currentId]
  if (!currentPlayer || !currentPlayer.isAI) return state

  if (state.phase === 'bidding') {
    return passBid(state, currentPlayer.id)
  }

  if (state.phase === 'final_bidding') {
    const amount = aiFinalBid(state, currentPlayer.id)
    return finalBid(state, currentPlayer.id, amount)
  }

  if (state.phase === 'playing') {
    const cardIndex = aiPlayCard(state, currentPlayer.id)
    return playCard(state, currentPlayer.id, cardIndex)
  }

  return state
}

export function processAIRaise(state: GameState): GameState {
  if (state.phase !== 'raising' || !state.currentRound?.highestBid) return state
  const winnerId = state.currentRound.highestBid.playerId
  const player = state.players[winnerId]
  if (!player || !player.isAI) return state

  const raiseBy = aiRaiseBid(state)
  return confirmRaise(state, raiseBy)
}
