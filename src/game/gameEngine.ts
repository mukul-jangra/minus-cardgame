import {
  GameState,
  PlayerState,
  RoundState,
  Card,
  Bid,
  Trick,
  Suit,
  GamePhase,
  RoundResult,
} from './types'
import { createDeck, shuffleDeck, dealCards, sortHand, evaluateTrick } from './deck'

const MAX_LOGS = 60

function capLogs(logs: string[]): string[] {
  if (logs.length <= MAX_LOGS) return logs
  return logs.slice(logs.length - MAX_LOGS)
}
import {
  MIN_BID,
  MIN_FINAL_BID,
  MAX_TRICKS,
  HAND_SIZE_INITIAL,
  HAND_SIZE_TOTAL,
  DEFAULT_TARGET_SCORE,
  DEFAULT_GAME_OPTIONS,
} from './types'

export function createInitialGameState(targetScore = DEFAULT_TARGET_SCORE, numPlayers = 4): GameState {
  const players: PlayerState[] = Array.from({ length: numPlayers }, (_, i) => ({
    id: i,
    name: `Player ${i + 1}`,
    hand: [],
    bid: null,
    bidTrumpSuit: null,
    tricksWon: 0,
    score: 0,
    isConnected: i === 0,
    isAI: i !== 0,
  }))

  return {
    phase: 'waiting',
    players,
    currentRound: null,
    completedRounds: 0,
    targetScore,
    options: { ...DEFAULT_GAME_OPTIONS, numPlayers },
    logs: ['Game created. Waiting for players...'],
    pendingPlay: null,
    roundHistory: [],
  }
}

function getNumPlayers(state: GameState): number {
  return state.players.length
}

function getNextPlayerId(state: GameState, currentId: number): number {
  return (currentId - 1 + getNumPlayers(state)) % getNumPlayers(state)
}

function getDealerRightPlayer(state: GameState, dealerId: number): number {
  return getNextPlayerId(state, dealerId)
}

export function startNewRound(state: GameState): GameState {
  const numPlayers = getNumPlayers(state)
  const deck = shuffleDeck(createDeck())
  const initialHands = dealCards(deck, numPlayers, HAND_SIZE_INITIAL)

  const newPlayers = state.players.map((p, i) => ({
    ...p,
    hand: sortHand(initialHands[i]),
    bid: null,
    bidTrumpSuit: null,
    tricksWon: 0,
  }))

  const dealerId = state.completedRounds % numPlayers

  const newRound: RoundState = {
    dealerId,
    trumpSuit: null,
    bids: [],
    passedPlayers: [],
    currentBidderId: getDealerRightPlayer(state, dealerId),
    highestBid: null,
    tricks: [],
    currentTrick: null,
    currentPlayerId: 0,
    cardsPlayedThisTrick: 0,
    trickAwaitingSettlement: false,
  }

  const fullDeck = deck.slice()
  const remainingCards = fullDeck.slice(numPlayers * HAND_SIZE_INITIAL)

  return {
    ...state,
    phase: 'bidding',
    players: newPlayers,
    currentRound: newRound,
    logs: [
      ...capLogs(state.logs),
      `--- Round ${state.completedRounds + 1} ---`,
      `Dealer: ${newPlayers[dealerId].name}`,
      `Bidding starts with ${newPlayers[newRound.currentBidderId].name}`,
    ],
    _remainingCards: remainingCards,
    _deck: deck,
  } as any
}

export function placeBid(
  state: GameState,
  playerId: number,
  amount: number,
  trumpSuit: Suit | null
): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'bidding') return state
  if (playerId !== round.currentBidderId) return state

  const player = state.players[playerId]
  if (amount < MIN_BID || amount > MAX_TRICKS) return state
  if (state.options?.bidWithSuit !== false && trumpSuit === null) return state
  if (round.highestBid && amount <= round.highestBid.amount) return state

  const newBid: Bid = { playerId, amount, trumpSuit }
  const newBids = [...round.bids, newBid]

  const newPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, bid: amount, bidTrumpSuit: trumpSuit } : p
  )

  let newHighestBid: Bid | null = [...round.bids, newBid].reduce((max, b) => b.amount > max.amount ? b : max)

  const nextBidderId = getNextPlayerId(state, playerId)
  let finalTrumpSuit = round.trumpSuit

  const allActed = (newBids.length + round.passedPlayers.length) >= getNumPlayers(state)

  if (allActed) {
    finalTrumpSuit = newHighestBid?.trumpSuit ?? null
    const trumpInfo = trumpSuit ? ` with ${trumpSuit}` : ''
    const trumpStr = finalTrumpSuit ? `Trump suit is ${finalTrumpSuit}. ` : 'No trump. '
    const logMsg = `${trumpStr}Highest bid: ${newHighestBid!.amount} by ${newPlayers[newHighestBid!.playerId].name}`
    return {
      ...state,
      phase: 'drawing',
      players: newPlayers,
      currentRound: {
        ...round,
        bids: newBids,
        highestBid: newHighestBid,
        currentBidderId: nextBidderId,
        trumpSuit: finalTrumpSuit,
      },
      logs: [...capLogs(state.logs), `${player.name} bids ${amount}${trumpInfo}`, logMsg],
    } as any
  }

  return {
    ...state,
    players: newPlayers,
    currentRound: {
      ...round,
      bids: newBids,
      highestBid: newHighestBid,
      currentBidderId: nextBidderId,
      trumpSuit: round.trumpSuit,
    },
    logs: [
      ...capLogs(state.logs),
      `${player.name} bids ${amount}${trumpSuit ? ` (${trumpSuit})` : ''}`,
    ],
  } as any
}

export function passBid(state: GameState, playerId: number): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'bidding') return state
  if (playerId !== round.currentBidderId) return state

  const nextBidderId = getNextPlayerId(state, playerId)
  const newPassedPlayers = [...round.passedPlayers, playerId]
  const totalActed = round.bids.length + newPassedPlayers.length

  const allActed = totalActed >= getNumPlayers(state)

  if (allActed) {
    const finalTrumpSuit = round.highestBid ? round.highestBid.trumpSuit : null
    const trumpStr = finalTrumpSuit ? `Trump suit is ${finalTrumpSuit}. ` : 'No trump. '
    const logMsg = round.highestBid
      ? `${trumpStr}Highest bid: ${round.highestBid.amount}`
      : 'No trump this round. All players passed.'

    const playersWithBids = state.players.map((p) => {
      const existingBid = round.bids.find((b) => b.playerId === p.id)
      return {
        ...p,
        bid: existingBid?.amount ?? null,
        bidTrumpSuit: existingBid?.trumpSuit ?? null,
      }
    })

    return {
      ...state,
      phase: 'drawing',
      players: playersWithBids,
      currentRound: {
        ...round,
        passedPlayers: newPassedPlayers,
        currentBidderId: nextBidderId,
        trumpSuit: finalTrumpSuit,
      },
      logs: [...capLogs(state.logs), `${state.players[playerId].name} passes`, logMsg],
    } as any
  }

  return {
    ...state,
    currentRound: {
      ...round,
      passedPlayers: newPassedPlayers,
      currentBidderId: nextBidderId,
    },
    logs: [...capLogs(state.logs), `${state.players[playerId].name} passes`],
  } as any
}

export function drawCards(state: GameState): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'drawing') return state

  const numPlayers = getNumPlayers(state)
  const deck = (state as any)._deck as Card[]
  const startIndex = numPlayers * HAND_SIZE_INITIAL
  const remainingCards = deck.slice(startIndex, startIndex + numPlayers * (HAND_SIZE_TOTAL - HAND_SIZE_INITIAL))
  const additionalCards = dealCards(remainingCards, numPlayers, HAND_SIZE_TOTAL - HAND_SIZE_INITIAL)

  const newPlayers = state.players.map((p, i) => ({
    ...p,
    hand: sortHand([...p.hand, ...additionalCards[i]]),
  }))

  const hasTrumpBid = round.highestBid && round.highestBid.amount >= MIN_BID

  return {
    ...state,
    phase: 'final_bidding',
    players: newPlayers,
    currentRound: {
      ...round,
      bids: [],
      passedPlayers: [],
      currentBidderId: 0,
      highestBid: round.highestBid,
      trumpSuit: hasTrumpBid ? round.highestBid!.trumpSuit : Suit.Spades,
      trickAwaitingSettlement: false,
    },
    _finalBidPlayers: [],
    logs: [...capLogs(state.logs), 'Cards drawn. Final bidding with full hands...'],
  } as any
}

export function confirmRaise(state: GameState, raiseBy: number): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'raising') return state
  if (!round.highestBid) return state
  const winnerId = round.highestBid.playerId

  const newAmount = round.highestBid.amount + raiseBy
  if (newAmount > MAX_TRICKS) return state

  const newPlayers = state.players.map((p) =>
    p.id === winnerId && raiseBy > 0 ? { ...p, bid: newAmount } : p
  )

  const newBids = round.bids.map((b) =>
    b.playerId === winnerId && raiseBy > 0 ? { ...b, amount: newAmount } : b
  )

  const newHighestBid: Bid = { ...round.highestBid, amount: newAmount }

  const logMsg = raiseBy > 0
    ? `${state.players[winnerId].name} raises bid to ${newAmount}`
    : `${state.players[winnerId].name} keeps bid at ${round.highestBid.amount}`

  return {
    ...state,
    phase: 'drawing',
    players: newPlayers,
    currentRound: {
      ...round,
      bids: newBids,
      highestBid: newHighestBid,
    },
    logs: [...capLogs(state.logs), logMsg],
  } as any
}

export function finalBid(state: GameState, playerId: number, amount: number): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'final_bidding') return state
  if (playerId !== round.currentBidderId) return state

  const trumpSelectorId = round.highestBid?.playerId
  const isTrumpSelector = trumpSelectorId === playerId
  const minBid = isTrumpSelector ? Math.max(MIN_BID, round.highestBid!.amount) : MIN_FINAL_BID
  if (amount < minBid || amount > MAX_TRICKS) return state

  const newBid: Bid = { playerId, amount, trumpSuit: round.trumpSuit }
  const newBids = [...round.bids, newBid]

  const newPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, bid: amount, bidTrumpSuit: round.trumpSuit } : p
  )

  const nextBidderId = getNextPlayerId(state, playerId)
  const finalBidPlayers = [...((state as any)._finalBidPlayers ?? []), playerId]

  if (finalBidPlayers.length >= getNumPlayers(state)) {
    const newHighestBid = newBids.reduce((max, b) => b.amount > max.amount ? b : max)
    const highestBidder = newHighestBid.playerId

    return {
      ...state,
      phase: 'playing',
      players: newPlayers,
      currentRound: {
        ...round,
        bids: newBids,
        highestBid: newHighestBid,
        currentBidderId: nextBidderId,
        currentPlayerId: highestBidder,
        currentTrick: {
          cards: [],
          leadSuit: null,
          winnerId: null,
        },
        cardsPlayedThisTrick: 0,
      },
      logs: [...capLogs(state.logs), `${state.players[playerId].name} bids ${amount}`, 'All final bids in. Starting play...'],
    } as any
  }

  return {
    ...state,
    players: newPlayers,
    currentRound: {
      ...round,
      bids: newBids,
      currentBidderId: nextBidderId,
    },
    _finalBidPlayers: finalBidPlayers,
    logs: [...capLogs(state.logs), `${state.players[playerId].name} final bids ${amount}`],
  } as any
}

export function playCard(state: GameState, playerId: number, cardIndex: number): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'playing') return state
  if (round.trickAwaitingSettlement) return state
  if (playerId !== round.currentPlayerId) return state

  const player = state.players[playerId]
  if (cardIndex < 0 || cardIndex >= player.hand.length) return state

  const card = player.hand[cardIndex]

  if (!getLegalPlays(state, playerId).includes(cardIndex)) return state

  const newHand = player.hand.filter((_, i) => i !== cardIndex)
  const newTrickCards = [
    ...(round.currentTrick?.cards ?? []),
    { playerId, card },
  ]

  const newPlayers = state.players.map((p) =>
    p.id === playerId ? { ...p, hand: newHand } : p
  )

  const cardsPlayedThisTrick = round.cardsPlayedThisTrick + 1
  let currentTrick: Trick | null = round.currentTrick
    ? {
        ...round.currentTrick,
        cards: newTrickCards,
        leadSuit: round.currentTrick.cards.length === 0 ? card.suit : round.currentTrick.leadSuit,
        winnerId: null,
      }
    : {
        cards: newTrickCards,
        leadSuit: card.suit,
        winnerId: null,
      }

  let updatedRound: RoundState
  let resultingPlayers = newPlayers

  if (cardsPlayedThisTrick >= getNumPlayers(state)) {
    const winnerId = evaluateTrick(
      newTrickCards,
      currentTrick.leadSuit!,
      round.trumpSuit
    )

    return {
      ...state,
      players: newPlayers,
      currentRound: {
        ...round,
        currentTrick: {
          ...currentTrick,
          winnerId,
        },
        cardsPlayedThisTrick,
        trickAwaitingSettlement: true,
      },
      logs: [
        ...capLogs(state.logs),
        `${player.name} plays ${card.suit} ${card.rank}`,
      ],
    } as any
  } else {
    updatedRound = {
      ...round,
      currentTrick,
      currentPlayerId: getNextPlayerId(state, playerId),
      cardsPlayedThisTrick,
    }
  }

  return {
    ...state,
    players: resultingPlayers,
    currentRound: updatedRound,
    logs: [
      ...capLogs(state.logs),
      `${player.name} plays ${card.suit} ${card.rank}`,
    ],
  } as any
}

export function settleTrick(state: GameState): GameState {
  const round = state.currentRound
  if (!round || state.phase !== 'playing' || !round.trickAwaitingSettlement) return state
  const currentTrick = round.currentTrick
  if (!currentTrick || currentTrick.cards.length < getNumPlayers(state)) return state

  const winnerId = currentTrick.winnerId
  if (winnerId === null) return state

  const newTricks = [
    ...round.tricks,
    { ...currentTrick, winnerId },
  ]

  const resultingPlayers = state.players.map((p) =>
    p.id === winnerId ? { ...p, tricksWon: p.tricksWon + 1 } : p
  )

  const tricksPlayed = newTricks.length

  if (tricksPlayed >= MAX_TRICKS) {
    return scoreRound({
      ...state,
      players: resultingPlayers,
      currentRound: {
        ...round,
        tricks: newTricks,
        currentTrick: null,
        cardsPlayedThisTrick: 0,
        trickAwaitingSettlement: false,
      },
      phase: 'round_end',
    } as any)
  }

  return {
    ...state,
    players: resultingPlayers,
    currentRound: {
      ...round,
      tricks: newTricks,
      currentTrick: {
        cards: [],
        leadSuit: null,
        winnerId: null,
      },
      currentPlayerId: winnerId,
      cardsPlayedThisTrick: 0,
      trickAwaitingSettlement: false,
    },
    logs: [
      ...capLogs(state.logs),
      `${state.players[winnerId].name} wins the trick`,
    ],
  } as any
}

function scoreRound(state: GameState): GameState {
  const newPlayers = state.players.map((p) => {
    if (p.bid === null) return p

    let scoreDelta: number
    if (p.tricksWon >= p.bid) {
      scoreDelta = p.bid
    } else {
      scoreDelta = -p.bid
    }

    return {
      ...p,
      score: p.score + scoreDelta,
    }
  })

  const roundResult: RoundResult = {
    roundNumber: state.completedRounds + 1,
    scores: newPlayers.map((p) => ({
      playerId: p.id,
      bid: p.bid,
      tricksWon: p.tricksWon,
      delta: p.bid !== null ? (p.tricksWon >= p.bid ? p.bid : -p.bid) : 0,
    })),
    tricks: (state.currentRound?.tricks ?? []).map((t) => ({
      winnerId: t.winnerId ?? -1,
      cards: t.cards,
    })),
  }

  const logs = [
    ...capLogs(state.logs),
    '--- Round Scores ---',
    ...newPlayers.map(
      (p) =>
        `${p.name}: bid ${p.bid}, took ${p.tricksWon}, score ${p.bid !== null ? (p.tricksWon >= p.bid ? `+${p.bid}` : `-${p.bid}`) : '0'} → total ${p.score}`
    ),
  ]

  const leader = newPlayers.reduce((best, p) => (p.score > best.score ? p : best))
  const targetReached = state.targetScore > 0
  const winner = targetReached ? newPlayers.find((p) => p.score >= state.targetScore) : undefined
  const maxRounds = state.options?.maxRounds ?? 0
  const roundsLimitReached = maxRounds > 0 && (state.completedRounds + 1) >= maxRounds

  if (winner || roundsLimitReached) {
    const winMsg = winner
      ? `${winner.name} wins with ${winner.score} points!`
      : `All ${maxRounds} rounds done — ${leader.name} is on top with ${leader.score} points!`
    return {
      ...state,
      phase: 'game_over',
      players: newPlayers,
      completedRounds: state.completedRounds + 1,
      logs: [...logs, winMsg],
      roundHistory: [...state.roundHistory, roundResult],
    } as any
  }

  return {
    ...state,
    phase: 'round_end',
    players: newPlayers,
    currentRound: null,
    completedRounds: state.completedRounds + 1,
    logs,
    roundHistory: [...state.roundHistory, roundResult],
  } as any
}

export function isValidBid(state: GameState, playerId: number, amount: number): boolean {
  const round = state.currentRound
  if (!round || state.phase !== 'bidding') return false
  if (playerId !== round.currentBidderId) return false
  if (amount < MIN_BID || amount > MAX_TRICKS) return false
  if (round.highestBid && amount <= round.highestBid.amount) return false
  return true
}

export function isCardBetter(
  challenger: Card,
  currentWinner: Card,
  leadSuit: Suit,
  trumpSuit: Suit | null
): boolean {
  const challengerIsTrump = trumpSuit !== null && challenger.suit === trumpSuit
  const winnerIsTrump = trumpSuit !== null && currentWinner.suit === trumpSuit

  if (challengerIsTrump && !winnerIsTrump) return true
  if (!challengerIsTrump && winnerIsTrump) return false

  if (challenger.suit === leadSuit && currentWinner.suit !== leadSuit && !winnerIsTrump) return true
  if (challenger.suit !== leadSuit && currentWinner.suit === leadSuit) return false

  if (challenger.suit === currentWinner.suit) {
    return challenger.rank > currentWinner.rank
  }

  return false
}

export function getCurrentWinner(trickCards: { playerId: number; card: Card }[], leadSuit: Suit, trumpSuit: Suit | null): { playerId: number; card: Card } | null {
  if (!trickCards || trickCards.length === 0) return null
  let winner = trickCards[0]
  for (let i = 1; i < trickCards.length; i++) {
    if (isCardBetter(trickCards[i].card, winner.card, leadSuit, trumpSuit)) {
      winner = trickCards[i]
    }
  }
  return winner
}

export function getLegalPlays(state: GameState, playerId: number): number[] {
  const round = state.currentRound
  const player = state.players[playerId]
  if (!round || !player || state.phase !== 'playing') return []
  if (round.trickAwaitingSettlement) return []

  if (!round.currentTrick || !round.currentTrick.cards || round.currentTrick.cards.length === 0) {
    return player.hand.map((_, i) => i)
  }

  const leadSuit = round.currentTrick.leadSuit!
  let legal = player.hand
    .map((c, i) => ({ card: c, index: i }))
    .filter(({ card }) => card.suit === leadSuit)

  if (legal.length === 0) {
    legal = player.hand.map((c, i) => ({ card: c, index: i }))

    if (round.trumpSuit !== null && round.currentTrick.cards.length > 0) {
      const isSecondPlayer = round.cardsPlayedThisTrick === 1

      if (isSecondPlayer) {
        const trumps = legal.filter(({ card }) => card.suit === round.trumpSuit)
        if (trumps.length > 0) {
          return trumps.map(({ index }) => index)
        }
      } else {
        const currentBest = getCurrentWinner(round.currentTrick.cards, leadSuit, round.trumpSuit)
        if (currentBest && currentBest.card.suit === round.trumpSuit) {
          const beatingTrumps = legal.filter(({ card }) =>
            card.suit === round.trumpSuit &&
            isCardBetter(card, currentBest.card, leadSuit, round.trumpSuit)
          )
          if (beatingTrumps.length > 0) {
            return beatingTrumps.map(({ index }) => index)
          }
        }
      }
    }
  }

  if (state.options?.mustBeat) {
    const winner = getCurrentWinner(round.currentTrick.cards, leadSuit, round.trumpSuit)
    if (winner) {
      const beating = legal.filter(({ card }) =>
        isCardBetter(card, winner.card, leadSuit, round.trumpSuit)
      )
      if (beating.length > 0) {
        return beating.map(({ index }) => index)
      }
    }
  }

  return legal.map(({ index }) => index)
}

declare module './types' {
  interface GameState {
    _remainingCards?: Card[]
    _deck?: Card[]
    _finalBidPlayers?: number[]
  }
}
