import { create } from 'zustand'
import {
  GameState,
  GameOptions,
  Suit,
  Card,
  HAND_SIZE_INITIAL,
  DEFAULT_TARGET_SCORE,
  DEFAULT_GAME_OPTIONS,
  PLAYER_COLORS,
} from '../game/types'
import {
  createInitialGameState,
  startNewRound,
  placeBid,
  passBid,
  drawCards,
  finalBid,
  confirmRaise,
  playCard,
  settleTrick,
} from '../game/gameEngine'
import { processAITurn, processAIRaise, aiPlayCard, aiThinkingDelay } from '../game/ai'
import { db } from '../networking/firebaseConfig'
import { publishGameState } from '../networking/gameSync'
import { schedule, clearTrackedIds, clearOne } from '../utils/timers'

type GameMode = 'offline' | 'online'

interface GameStore extends GameState {
  mode: GameMode
  playerId: number
  roomCode: string | null
  isHost: boolean
  closed: boolean
  gameId: string
  initGame: (targetScore?: number, numPlayers?: number) => void
  setOnlineState: (mode: GameMode, playerId: number, roomCode: string, isHost: boolean) => void
  setFullState: (state: Partial<GameState>) => void
  setHand: (playerId: number, hand: Card[]) => void
  setClosed: (closed: boolean) => void
  setOptions: (options: Partial<GameOptions>) => void
  setPlayerName: (playerId: number, name: string) => void
  setPlayerHuman: (playerId: number) => void
  startGame: () => void
  handleBid: (amount: number, trumpSuit: Suit | null) => void
  handlePass: () => void
  handleFinalBid: (amount: number) => void
  handlePlayCard: (cardIndex: number) => void
  resolvePlay: () => void
  handleRaise: (raiseBy: number) => void
  nextRound: () => void
  resetGame: () => void
  replacePlayerWithAI: (playerId: number) => void
  restorePlayerFromAI: (playerId: number) => void
}

let _roundEndTimer: ReturnType<typeof setTimeout> | null = null
let _gameStarted = false

const TRICK_SETTLE_DELAY = 1800

function newGameId(): string {
  return `${Date.now().toString(36)}_${Math.floor(Math.random() * 100000).toString(36)}`
}

export const useGameStore = create<GameStore>((set, get) => ({
  ...createInitialGameState(DEFAULT_TARGET_SCORE),
  mode: 'offline',
  playerId: 0,
  roomCode: null,
  isHost: true,
  closed: false,
  gameId: '',

  setOnlineState: (mode, playerId, roomCode, isHost) => {
    _gameStarted = false
    set({ mode, playerId, roomCode, isHost } as any)
  },

  setFullState: (state) => {
    set({ ...state, mode: get().mode, playerId: get().playerId, roomCode: get().roomCode, isHost: get().isHost } as any)
  },

  setHand: (playerId, hand) => {
    set((state) => ({
      players: state.players.map((p) =>
        p.id === playerId ? { ...p, hand } : p
      ),
    }))
  },

  setClosed: (closed) => {
    set({ closed } as any)
  },

  initGame: (targetScore, numPlayers = 4) => {
    set({ ...createInitialGameState(targetScore ?? DEFAULT_TARGET_SCORE, numPlayers), mode: 'offline', playerId: 0, roomCode: null, isHost: true, options: { ...DEFAULT_GAME_OPTIONS, numPlayers }, closed: false, gameId: newGameId() } as any)
  },

  setOptions: (options) => {
    set((state) => {
      const newOptions = { ...state.options, ...options }
      const newNumPlayers = newOptions.numPlayers ?? state.options.numPlayers ?? 4
      if (newNumPlayers !== state.players.length && state.phase === 'waiting') {
        const fresh = createInitialGameState(state.targetScore, newNumPlayers)
        return {
          ...fresh,
          mode: state.mode,
          playerId: state.playerId,
          roomCode: state.roomCode,
          isHost: state.isHost,
          options: newOptions,
        }
      }
      return { options: newOptions }
    })
  },

  setPlayerName: (playerId, name) => {
    set((state) => ({
      players: state.players.map((p) =>
        p.id === playerId ? { ...p, name } : p
      ),
    }))
  },

  setPlayerHuman: (playerId) => {
    set((state) => ({
      players: state.players.map((p) =>
        p.id === playerId ? { ...p, isAI: false, isConnected: true } : p
      ),
    }))
  },

  startGame: () => {
    if (_gameStarted) return
    _gameStarted = true
    const state = get()
    const newState = startNewRound(state)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    schedule(() => processAITurns(), 500)
  },

  handleBid: (amount, trumpSuit) => {
    const state = get()
    if (state.phase !== 'bidding') return
    const currentPlayerId = state.currentRound?.currentBidderId ?? -1
    const currentPlayer = state.players[currentPlayerId]
    if (!currentPlayer || currentPlayer.isAI) return
    const newState = placeBid(state as GameState, currentPlayer.id, amount, trumpSuit)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    if (newState.phase === 'bidding') {
      schedule(() => processAITurns(), 500)
    } else if (newState.phase === 'raising') {
      schedule(() => processAITurns(), 500)
    } else if (newState.phase === 'drawing') {
      schedule(() => {
        const s = get()
        const dealtState = drawCards(s as GameState)
        set({ ...dealtState, pendingPlay: null } as GameStore)
        if (s.isHost) {
          publishGameState(db, s.roomCode!, { ...dealtState, pendingPlay: null } as GameState)
        }
        if (dealtState.phase === 'playing' || dealtState.phase === 'final_bidding') {
          schedule(() => processAITurns(), 500)
        }
      }, 300)
    }
  },

  handlePass: () => {
    const state = get()
    if (state.phase !== 'bidding') return
    const currentPlayerId = state.currentRound?.currentBidderId ?? -1
    const currentPlayer = state.players[currentPlayerId]
    if (!currentPlayer || currentPlayer.isAI) return
    const newState = passBid(state as GameState, currentPlayer.id)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    if (newState.phase === 'bidding') {
      schedule(() => processAITurns(), 500)
    } else if (newState.phase === 'raising') {
      schedule(() => processAITurns(), 500)
    } else if (newState.phase === 'drawing') {
      schedule(() => {
        const s = get()
        const dealtState = drawCards(s as GameState)
        set({ ...dealtState, pendingPlay: null } as GameStore)
        if (s.isHost) {
          publishGameState(db, s.roomCode!, { ...dealtState, pendingPlay: null } as GameState)
        }
        if (dealtState.phase === 'playing' || dealtState.phase === 'final_bidding') {
          schedule(() => processAITurns(), 500)
        }
      }, 300)
    }
  },

  handleFinalBid: (amount) => {
    const state = get()
    if (state.phase !== 'final_bidding') return
    const currentPlayerId = state.currentRound?.currentBidderId ?? -1
    if (currentPlayerId !== state.playerId) return
    const newState = finalBid(state as GameState, state.playerId, amount)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    if (newState.phase === 'final_bidding') {
      schedule(() => processAITurns(), 500)
    } else if (newState.phase === 'playing') {
      if (newState.currentRound?.currentPlayerId !== state.playerId) {
        schedule(() => processAITurns(), 500)
      }
    }
  },

  handlePlayCard: (cardIndex) => {
    const state = get()
    if (state.phase !== 'playing') return
    if (state.currentRound?.trickAwaitingSettlement) return
    const currentPlayerId = state.currentRound?.currentPlayerId ?? -1
    if (currentPlayerId !== state.playerId) return
    const player = state.players[state.playerId]
    if (cardIndex < 0 || cardIndex >= player.hand.length) return
    const card = player.hand[cardIndex]
    set({ pendingPlay: { card, playerId: state.playerId } })
  },

  resolvePlay: () => {
    const state = get()
    if (!state.pendingPlay) return

    if (state.mode === 'online' && !state.isHost) {
      set({ pendingPlay: null })
      return
    }

    const { playerId, card: pendingCard } = state.pendingPlay
    const player = state.players[playerId]
    const cardIndex = player.hand.findIndex(
      (c) => c.suit === pendingCard.suit && c.rank === pendingCard.rank
    )
    if (cardIndex === -1) {
      set({ pendingPlay: null })
      return
    }
    const newState = playCard(state, playerId, cardIndex)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    if (newState !== state && newState.currentRound?.trickAwaitingSettlement) {
      scheduleTrickSettle(newState)
    } else if (newState.phase === 'playing' || newState.phase === 'bidding' || newState.phase === 'final_bidding') {
      schedule(() => processAITurns(), 500)
    }
  },

  handleRaise: (raiseBy) => {
    const state = get()
    if (state.phase !== 'raising') return
    const newState = confirmRaise(state as GameState, raiseBy)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    if (newState.phase === 'drawing') {
      schedule(() => {
        const s = get()
        const dealtState = drawCards(s as GameState)
        set({ ...dealtState, pendingPlay: null } as GameStore)
        if (s.isHost) {
          publishGameState(db, s.roomCode!, { ...dealtState, pendingPlay: null } as GameState)
        }
        if (dealtState.phase === 'playing') {
          schedule(() => processAITurns(), 500)
        }
      }, 300)
    }
  },

  nextRound: () => {
    _gameStarted = false
    if (_roundEndTimer) {
      clearTimeout(_roundEndTimer)
      _roundEndTimer = null
    }
    const state = get()
    const newState = startNewRound(state)
    set({ ...newState, pendingPlay: null } as GameStore)
    if (state.isHost) {
      publishGameState(db, state.roomCode!, { ...newState, pendingPlay: null } as GameState)
    }
    schedule(() => processAITurns(), 500)
  },

  resetGame: () => {
    _gameStarted = false
    if (_roundEndTimer) {
      clearOne(_roundEndTimer)
      _roundEndTimer = null
    }
    clearTrackedIds()
    const s = get()
    const numPlayers = s.options?.numPlayers ?? 4
    set({ ...createInitialGameState(DEFAULT_TARGET_SCORE, numPlayers), mode: 'offline', playerId: 0, roomCode: null, isHost: true, closed: false, gameId: newGameId() } as any)
  },

  replacePlayerWithAI: (playerId) => {
    const state = get()
    set((s) => ({
      players: s.players.map((p) =>
        p.id === playerId ? { ...p, isAI: true, isConnected: true, replacedByAI: true } : p
      ),
    }) as any)
    const after = get()
    if (after.isHost) {
      publishGameState(db, after.roomCode!, after as GameState)
    }
    schedule(() => processAITurns(), 500)
  },

  restorePlayerFromAI: (playerId) => {
    set((s) => ({
      players: s.players.map((p) =>
        p.id === playerId ? { ...p, isAI: false, isConnected: true, replacedByAI: false } : p
      ),
    }) as any)
    const after = get()
    if (after.isHost && after.roomCode) {
      publishGameState(db, after.roomCode!, after as GameState)
    }
  },
}))

function processAITurns() {
  const state = useGameStore.getState()
  if (state.pendingPlay) return
  if (state.mode === 'online' && !state.isHost) return
  const round = state.currentRound
  if (!round) return

  const turnPlayerId = getAITurnId(state)
  if (turnPlayerId === -1) return
  const turnPlayer = state.players[turnPlayerId]
  if (!turnPlayer || !turnPlayer.isAI) return

  schedule(() => runAIStep(), aiThinkingDelay(state))
}

function scheduleTrickSettle(state: GameState) {
  schedule(() => {
    const s = useGameStore.getState()
    if (s.phase !== 'playing' || !s.currentRound?.trickAwaitingSettlement) return
    const settled = settleTrick(s as GameState)
    useGameStore.setState({ ...settled, pendingPlay: null } as GameStore)
    const after = useGameStore.getState()
    if (after.isHost && after.roomCode) {
      publishGameState(db, after.roomCode!, after as GameState)
    }
    if (settled.phase === 'playing') {
      schedule(() => processAITurns(), 300)
    }
  }, TRICK_SETTLE_DELAY)
}

function getAITurnId(state: GameState): number {
  const round = state.currentRound
  if (!round) return -1
  if (state.phase === 'bidding' || state.phase === 'final_bidding') {
    return round.currentBidderId
  }
  if (state.phase === 'raising') {
    return round.highestBid?.playerId ?? -1
  }
  if (state.phase === 'playing') {
    if (round.trickAwaitingSettlement) return -1
    return round.currentPlayerId
  }
  return -1
}

function runAIStep() {
  const state = useGameStore.getState()
  if (state.pendingPlay) return
  if (state.mode === 'online' && !state.isHost) return
  const round = state.currentRound
  if (!round) return

  const turnPlayerId = getAITurnId(state)
  if (turnPlayerId === -1) return
  const turnPlayer = state.players[turnPlayerId]
  if (!turnPlayer || !turnPlayer.isAI) return

  if (state.phase === 'bidding' || state.phase === 'final_bidding') {
    const next = processAITurn(state)
    if (next === state) return
    useGameStore.setState({ ...next, pendingPlay: null } as GameStore)
    publishAfterAI()
    continueAfterAIStep(next)
  } else if (state.phase === 'raising') {
    const result = processAIRaise(state)
    if (result === state) return
    useGameStore.setState({ ...result, pendingPlay: null } as GameStore)
    publishAfterAI()
    continueAfterAIStep(result)
  } else if (state.phase === 'playing') {
    const cardIndex = aiPlayCard(state, turnPlayerId)
    const card = state.players[turnPlayerId].hand[cardIndex]
    useGameStore.setState({ pendingPlay: { card, playerId: turnPlayerId } })
  }
}

function continueAfterAIStep(next: GameState) {
  if (next.phase === 'drawing') {
    schedule(() => {
      const s = useGameStore.getState()
      const dealtState = drawCards(s as GameState)
      useGameStore.setState({ ...dealtState, pendingPlay: null } as GameStore)
      publishAfterAI()
      if (dealtState.phase === 'playing' || dealtState.phase === 'final_bidding') {
        schedule(() => processAITurns(), 300)
      }
    }, 300)
  } else if (next.phase === 'bidding' || next.phase === 'final_bidding' || next.phase === 'raising' || next.phase === 'playing') {
    schedule(() => processAITurns(), 60)
  }
}

function publishAfterAI() {
  const state = useGameStore.getState()
  if (state.mode === 'online' && state.isHost) {
    publishGameState(db, state.roomCode!, state as GameState)
  }
}
