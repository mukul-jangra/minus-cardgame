import { Card, Suit, Rank } from './types'

export function createDeck(): Card[] {
  const cards: Card[] = []
  for (const suit of Object.values(Suit)) {
    for (const rank of Object.values(Rank).filter((r) => typeof r === 'number')) {
      cards.push({ suit, rank: rank as Rank })
    }
  }
  return cards
}

export function shuffleDeck(deck: Card[]): Card[] {
  const shuffled = [...deck]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export function dealCards(deck: Card[], numPlayers: number, cardsPerPlayer: number): Card[][] {
  const hands: Card[][] = Array.from({ length: numPlayers }, () => [])
  let cardIndex = 0
  for (let i = 0; i < cardsPerPlayer; i++) {
    for (let p = 0; p < numPlayers; p++) {
      hands[p].push(deck[cardIndex])
      cardIndex++
    }
  }
  return hands
}

export function sortHand(hand: Card[]): Card[] {
  const suitOrder: Record<Suit, number> = {
    [Suit.Clubs]: 0,
    [Suit.Diamonds]: 1,
    [Suit.Hearts]: 2,
    [Suit.Spades]: 3,
  }
  return [...hand].sort((a, b) => {
    if (suitOrder[a.suit] !== suitOrder[b.suit]) {
      return suitOrder[a.suit] - suitOrder[b.suit]
    }
    return b.rank - a.rank
  })
}

export function cardToString(card: Card): string {
  const rankLabels: Record<Rank, string> = {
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
  const suitSymbols: Record<Suit, string> = {
    [Suit.Clubs]: '♣',
    [Suit.Diamonds]: '♦',
    [Suit.Hearts]: '♥',
    [Suit.Spades]: '♠',
  }
  return `${rankLabels[card.rank]}${suitSymbols[card.suit]}`
}

export function evaluateTrick(
  cards: { playerId: number; card: Card }[],
  leadSuit: Suit,
  trumpSuit: Suit | null
): number {
  if (!cards || cards.length === 0) return -1
  let winnerId = cards[0].playerId
  let winningCard = cards[0].card

  for (let i = 1; i < cards.length; i++) {
    const { playerId, card } = cards[i]
    const winnerBeats = isCardBetter(card, winningCard, leadSuit, trumpSuit)
    if (winnerBeats) {
      winnerId = playerId
      winningCard = card
    }
  }

  return winnerId
}

function isCardBetter(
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

export function getCardValue(card: Card, leadSuit: Suit, trumpSuit: Suit | null): number {
  let value = card.rank
  if (trumpSuit !== null && card.suit === trumpSuit) {
    value += 100
  }
  if (card.suit === leadSuit) {
    value += 50
  }
  return value
}

export function areSameSuit(card1: Card, card2: Card): boolean {
  return card1.suit === card2.suit
}
