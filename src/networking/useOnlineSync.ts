import { useEffect, useRef, useState } from 'react'
import { get, ref, set, remove } from 'firebase/database'
import { db } from './firebaseConfig'
import {
  publishGameState,
  publishAction,
  subscribeActions,
  subscribeGameState,
  subscribeHand,
  subscribeHostId,
  subscribeRoomClosed,
  cleanupActions,
  cleanupChat,
  isLanRoom,
  RemoteAction,
} from './gameSync'
import { useGameStore } from '../store/gameStore'
import { useAuthStore } from '../store/authStore'
import {
  GameState,
  PlayerState,
  Card,
  DEFAULT_TARGET_SCORE,
} from '../game/types'
import {
  placeBid,
  passBid,
  drawCards,
  finalBid,
  confirmRaise,
  playCard,
  settleTrick,
  startNewRound,
} from '../game/gameEngine'
import { processAITurn, processAIRaise, aiPlayCard, aiThinkingDelay } from '../game/ai'
import { RoomPlayer, RoomPlayerEntry, subscribePlayersWithUid, loadRoomOptions } from './roomService'
import { schedule } from '../utils/timers'

const TRICK_SETTLE_DELAY = 1800
const HOST_CLAIM_DELAY = 8000
const IDLE_REPLACE_TIMEOUT = 45000

export function useOnlineSync(roomCode: string | undefined, playerId: number | undefined, isHost: boolean | undefined) {
  const processingRef = useRef(false)
  const actionQueueRef = useRef<{ action: RemoteAction; key: string }[]>([])
  const [liveIsHost, setLiveIsHost] = useState<boolean>(!!isHost)
  const effectiveIsHost = liveIsHost && !!isHost

  const [idleInfo, setIdleInfo] = useState<{ playerId: number | null; remaining: number | null }>({
    playerId: null,
    remaining: null,
  })

  useEffect(() => {
    if (!roomCode || playerId === undefined || isHost === undefined) return
    if (isLanRoom(roomCode)) return
    const store = useGameStore.getState()
    store.setOnlineState('online', playerId, roomCode, effectiveIsHost)

    if (effectiveIsHost) {
      let disposed = false
      let cleanupFn: (() => void) | null = null

      ;(async () => {
        cleanupActions(db, roomCode).catch(() => {})
        await hostInitializeGame(roomCode, playerId)
        if (disposed) return

        const unsubPlayers = subscribePlayersWithUid(db, roomCode, (entries) => {
          syncPlayerPresence(entries)
        })

        const unsubActions = subscribeActions(db, roomCode, (action, key) => {
          actionQueueRef.current.push({ action, key })
          drainActionQueue(actionQueueRef, processingRef, roomCode)
        })

        const unsubClosed = subscribeRoomClosed(db, roomCode, (closed) => {
          if (closed) useGameStore.getState().setClosed(true)
        })

        cleanupFn = () => {
          unsubPlayers()
          unsubActions()
          unsubClosed()
        }
      })()

      return () => {
        disposed = true
        cleanupFn?.()
      }
    } else {
      const unsubPlayers = subscribePlayersWithUid(db, roomCode, (entries) => {
        syncPlayerPresence(entries)
      })

      const unsubGame = subscribeGameState(db, roomCode, (rawSharedState) => {
        const sharedState = normalizeSharedState(rawSharedState)
        const store = useGameStore.getState()
        const safePlayers = (store.players ?? []).map((p, i) => {
          const shared = sharedState.players?.[i]
          return {
            ...p,
            ...(shared ? shared : {}),
            hand: p.hand ?? [],
          }
        })
        useGameStore.setState({
          ...sharedState,
          players: safePlayers,
          mode: 'online',
          playerId,
          roomCode,
          isHost: false,
        } as any)
      }, () => {
        useGameStore.getState().setClosed(true)
      })

      const unsubClosedClient = subscribeRoomClosed(db, roomCode, (closed) => {
        if (closed) useGameStore.getState().setClosed(true)
      })

      const myUid = useAuthStore.getState().user?.uid
      let unsubHand = () => {}
      if (myUid) {
        unsubHand = subscribeHand(db, roomCode, myUid, (hand) => {
          useGameStore.setState((s) => ({
            players: s.players.map((p) =>
              p.id === playerId ? { ...p, hand } : p
            ),
          }))
        })
      }

      let fallbackAttempts = 0
      let retryTimer: ReturnType<typeof setTimeout> | null = null
      const pollGame = async () => {
        const s = useGameStore.getState()
        if (s.phase !== 'waiting' || s.currentRound) {
          if (retryTimer) {
            clearTimeout(retryTimer)
            retryTimer = null
          }
          return
        }
        fallbackAttempts++
        try {
          const snap = await get(ref(db, `rooms/${roomCode}/game`))
          if (snap.exists()) {
            const sharedState = normalizeSharedState(snap.val())
            const store = useGameStore.getState()
            const merged = {
              ...sharedState,
              players: store.players.map((p, i) => ({
                ...p,
                ...(sharedState.players?.[i] ? { ...p, ...sharedState.players[i], hand: p.hand } : {}),
              })),
            }
            useGameStore.setState({ ...merged, mode: 'online', playerId, roomCode, isHost: false } as any)
            return
          }
        } catch (e) {
          console.error('Fallback game state read failed:', e)
        }
        if (fallbackAttempts < 8) {
          retryTimer = schedule(() => pollGame(), 2000)
        }
      }
      const fallbackTimer = schedule(() => pollGame(), 1500)

      return () => {
        unsubGame()
        unsubHand()
        unsubPlayers()
        unsubClosedClient()
        clearTimeout(fallbackTimer)
        if (retryTimer) clearTimeout(retryTimer)
      }
    }
  }, [roomCode, playerId, isHost, effectiveIsHost])

  useEffect(() => {
    if (!roomCode) return
    if (isLanRoom(roomCode)) return
    const myUid = useAuthStore.getState().user?.uid
    if (!myUid) return

    let lastEntries: RoomPlayerEntry[] = []
    let claimTimer: ReturnType<typeof setTimeout> | null = null

    const maybeScheduleClaim = () => {
      if (claimTimer) return
      get(ref(db, `rooms/${roomCode}/hostId`)).then((snap) => {
        const currentHost = snap.exists() ? snap.val() : null
        if (currentHost === myUid) return
        const hostEntry = lastEntries.find((e) => e.uid === currentHost)
        const hostGone = !currentHost || !hostEntry
        const hostOffline = hostEntry && !hostEntry.player.isConnected
        if (!hostGone && !hostOffline) return
        get(ref(db, `rooms/${roomCode}/status`)).then((sSnap) => {
          const status = sSnap.exists() ? sSnap.val() : null
          if (status !== 'playing') return
          const candidates = lastEntries
            .filter((e) => e.player.isConnected && e.uid !== currentHost)
            .sort((a, b) => a.player.id - b.player.id)
          if (candidates[0]?.uid !== myUid) return
          claimTimer = setTimeout(() => {
            get(ref(db, `rooms/${roomCode}/hostId`)).then((snap2) => {
              claimTimer = null
              const now = snap2.exists() ? snap2.val() : null
              if (now === myUid) return
              const stillHostGone = lastEntries.find((e) => e.uid === now) === undefined ||
                lastEntries.find((e) => e.uid === now)?.player.isConnected === false
              if (!stillHostGone) return
              set(ref(db, `rooms/${roomCode}/hostId`), myUid).catch(() => {})
            })
          }, HOST_CLAIM_DELAY)
        })
      })
    }

    const unsubHost = subscribeHostId(db, roomCode, (hostId) => {
      if (hostId === myUid) {
        if (claimTimer) {
          clearTimeout(claimTimer)
          claimTimer = null
        }
        setLiveIsHost(true)
      } else if (effectiveIsHost && isHost === true) {
        setLiveIsHost(false)
      }
    })

    const unsubPlayers = subscribePlayersWithUid(db, roomCode, (entries) => {
      lastEntries = entries
      maybeScheduleClaim()
    })

    return () => {
      if (claimTimer) clearTimeout(claimTimer)
      unsubHost()
      unsubPlayers()
    }
  }, [roomCode, effectiveIsHost, isHost])

  useEffect(() => {
    if (!effectiveIsHost || !roomCode) return
    let timer: ReturnType<typeof setTimeout> | null = null
    let ticker: ReturnType<typeof setInterval> | null = null

    const clear = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      if (ticker) {
        clearInterval(ticker)
        ticker = null
      }
      setIdleInfo({ playerId: null, remaining: null })
    }

    const arm = (s: any) => {
      clear()
      const actor = getTurnActorId(s)
      if (actor === null) return
      const p = s.players?.[actor]
      if (!p || p.isAI || actor === s.playerId || s.pendingPlay) return

      const deadline = Date.now() + IDLE_REPLACE_TIMEOUT
      setIdleInfo({ playerId: actor, remaining: Math.round(IDLE_REPLACE_TIMEOUT / 1000) })
      ticker = setInterval(() => {
        setIdleInfo({ playerId: actor, remaining: Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) })
      }, 1000)
      timer = setTimeout(() => {
        timer = null
        if (ticker) {
          clearInterval(ticker)
          ticker = null
        }
        const cur = useGameStore.getState()
        if (getTurnActorId(cur) !== actor) return
        const player = cur.players?.[actor]
        if (!player || player.isAI || cur.pendingPlay) return
        console.log(`[online] Player ${player.name} idle — replacing with AI`)
        useGameStore.getState().replacePlayerWithAI(actor)
        setIdleInfo({ playerId: null, remaining: null })
      }, IDLE_REPLACE_TIMEOUT)
    }

    const unsub = useGameStore.subscribe(arm)
    arm(useGameStore.getState())
    return () => {
      unsub()
      clear()
    }
  }, [effectiveIsHost, roomCode])

  return { idlePlayerId: idleInfo.playerId, idleRemaining: idleInfo.remaining }
}

export function getTurnActorId(state: any): number | null {
  const r = state?.currentRound
  if (!r || state?.pendingPlay) return null
  if (state?.phase === 'bidding' || state?.phase === 'final_bidding') {
    return r.currentBidderId ?? null
  }
  if (state?.phase === 'raising') {
    return r.highestBid?.playerId ?? null
  }
  if (state?.phase === 'playing') {
    if (r.trickAwaitingSettlement) return null
    return r.currentPlayerId ?? null
  }
  return null
}

export function normalizeSharedState(sharedState: any) {
  const round = sharedState?.currentRound
  const normalizedRound = round
    ? {
        ...round,
        bids: Array.isArray(round.bids) ? round.bids : [],
        passedPlayers: Array.isArray(round.passedPlayers) ? round.passedPlayers : [],
        tricks: Array.isArray(round.tricks) ? round.tricks : [],
        currentTrick: round.currentTrick
          ? { ...round.currentTrick, winnerId: round.currentTrick.winnerId ?? null }
          : null,
        trumpSuit: round.trumpSuit ?? null,
        highestBid: round.highestBid ?? null,
      }
    : round
  return {
    ...sharedState,
    currentRound: normalizedRound,
    players: Array.isArray(sharedState?.players) ? sharedState.players : [],
    roundHistory: Array.isArray(sharedState?.roundHistory) ? sharedState.roundHistory : [],
  }
}

function syncPlayerPresence(entries: RoomPlayerEntry[]) {
  const store = useGameStore.getState()
  const wasPaused = store.players
    .some((p) => !p.isAI && !p.isConnected && p.id !== store.playerId)

  const players = store.players.map((p, i) => {
    const entry = entries.find((e) => e.player.id === i)
    if (entry) {
      const wasReplaced = p.replacedByAI === true
      return {
        ...p,
        name: entry.player.name,
        isConnected: entry.player.isConnected,
        isAI: wasReplaced,
        uid: entry.uid,
        photoURL: entry.player.photoURL ?? null,
      } as any
    }
    return { ...p, isConnected: true, isAI: true, photoURL: null } as any
  })

  useGameStore.setState({ players } as any)

  const after = useGameStore.getState()
  const nowPaused = players.some((p) => !p.isAI && !p.isConnected && p.id !== after.playerId)

  if (!wasPaused && nowPaused && after.isHost && after.roomCode) {
    publishGameState(db, after.roomCode, after as GameState).catch(() => {})
  }
}

async function drainActionQueue(
  actionQueueRef: { current: { action: RemoteAction; key: string }[] },
  processingRef: { current: boolean },
  roomCode: string
) {
  if (processingRef.current) return
  while (actionQueueRef.current.length > 0 && !processingRef.current) {
    const item = actionQueueRef.current.shift()!
    processingRef.current = true
    try {
      const state = useGameStore.getState()
      if (state.mode !== 'online') return
      const newState = processRemoteAction(state, item.action)
      remove(ref(db, `rooms/${roomCode}/actions/${item.key}`)).catch(() => {})
      if (newState !== state) {
        useGameStore.setState({ ...newState, pendingPlay: null } as any)
        publishGameState(db, roomCode, newState as GameState).catch((e) => console.error('publishGameState error:', e))
        if (newState.currentRound?.trickAwaitingSettlement) {
          scheduleHostTrickSettle()
        } else if (newState.phase === 'playing' || newState.phase === 'bidding' || newState.phase === 'final_bidding') {
          schedule(() => {
            const s2 = useGameStore.getState()
            if (s2.mode === 'online' && s2.isHost && s2.roomCode === roomCode) {
              processHostAITurns()
            }
          }, 500)
        }
        if (newState.phase === 'round_end' || newState.phase === 'game_over') {
          cleanupChat(db, roomCode).catch(() => {})
        }
      }
    } finally {
      processingRef.current = false
    }
  }
}

export function processRemoteAction(state: GameState, action: RemoteAction): GameState {
  const playerId = action.playerId
  let current = state

  if (action.type === 'bid') {
    current = placeBid(current, playerId, action.amount!, action.trumpSuit ?? null)
    if (current.phase === 'drawing') {
      current = drawCards(current)
    }
  } else if (action.type === 'pass') {
    current = passBid(current, playerId)
    if (current.phase === 'drawing') {
      current = drawCards(current)
    }
  } else if (action.type === 'finalBid') {
    current = finalBid(current, playerId, action.amount!)
  } else if (action.type === 'playCard') {
    current = playCard(current, playerId, action.cardIndex!)
  } else if (action.type === 'raise') {
    current = confirmRaise(current, action.raiseBy ?? 0)
    if (current.phase === 'drawing') {
      current = drawCards(current)
    }
  }

  return current
}

async function hostInitializeGame(roomCode: string, seatId: number) {
  try {
    const playersSnap = await get(ref(db, `rooms/${roomCode}/players`))
    if (!playersSnap.exists()) {
      console.error('hostInitializeGame: no players data found')
      return
    }
    const playersData = playersSnap.val() as Record<string, RoomPlayer>
    const uidBySeat: Record<number, string> = {}
    for (const [uid, p] of Object.entries(playersData)) {
      uidBySeat[p.id] = uid
    }
    const me = useAuthStore.getState().user?.uid
    const mySeat = me
      ? Object.entries(playersData).find(([uid]) => uid === me)?.[1]?.id
      : undefined

    const basePlayers: PlayerState[] = Array.from({ length: 4 }, (_, i) => {
      const seatUid = uidBySeat[i]
      const hp = seatUid ? playersData[seatUid] : undefined
      return {
        id: i,
        name: hp?.name ?? `AI ${i + 1}`,
        isConnected: !!hp,
        isAI: !hp,
        uid: seatUid,
        hand: [],
        bid: null,
        bidTrumpSuit: null,
        tricksWon: 0,
        score: 0,
        photoURL: hp?.photoURL ?? null,
      } as PlayerState
    })

    const store = useGameStore.getState()
    const gameSnap = await get(ref(db, `rooms/${roomCode}/game`))
    const roomOpts = await loadRoomOptions(db, roomCode)

    const resolvedOptions = roomOpts
      ? {
          ...store.options,
          maxRounds: roomOpts.maxRounds ?? store.options.maxRounds,
          aiDifficulty: roomOpts.aiDifficulty ?? store.options.aiDifficulty,
          numPlayers: roomOpts.numPlayers ?? store.options.numPlayers,
        }
      : store.options
    const resolvedTargetScore = roomOpts?.targetScore ?? (store.targetScore ?? DEFAULT_TARGET_SCORE)

    if (gameSnap.exists()) {
      const shared = normalizeSharedState(gameSnap.val())
      const mergedPlayers: PlayerState[] = Array.from({ length: 4 }, (_, i) => {
        const base = basePlayers[i]
        const sharedP = shared.players?.[i] ?? {}
        return {
          ...base,
          ...sharedP,
          id: i,
          hand: [],
          uid: uidBySeat[i],
          isAI: base.isAI,
          isConnected: base.isConnected,
        } as PlayerState
      })
      useGameStore.setState({
        ...shared,
        players: mergedPlayers,
        mode: 'online',
        playerId: mySeat ?? seatId,
        roomCode,
        isHost: true,
        closed: false,
        options: { ...resolvedOptions, numPlayers: mergedPlayers.length },
        targetScore: shared.targetScore || resolvedTargetScore,
      } as any)

      useGameStore.setState((s) => ({ players: s.players.map((p) => ({ ...p, hand: [] })) }) as any)
      for (let i = 0; i < 4; i++) {
        const seatUid = uidBySeat[i]
        const handKey = seatUid ?? `ai_${i}`
        try {
          const handSnap = await get(ref(db, `rooms/${roomCode}/hands/${handKey}/hand`))
          if (handSnap.exists()) {
            const hand = handSnap.val() as Card[]
            useGameStore.setState((s) => ({
              players: s.players.map((pp) => (pp.id === i ? { ...pp, hand } : pp)),
            }) as any)
          }
        } catch {
          // hand unavailable on first restart — will be re-synced on next publish
        }
      }
      const s = useGameStore.getState()
      if (s.phase === 'playing' || s.phase === 'bidding' || s.phase === 'final_bidding' || s.phase === 'raising' || s.phase === 'drawing') {
        schedule(() => processHostAITurns(), 300)
      }
      return
    }

    useGameStore.setState({
      players: basePlayers,
      mode: 'online',
      playerId: mySeat ?? seatId,
      roomCode,
      isHost: true,
      closed: false,
      options: { ...resolvedOptions, numPlayers: basePlayers.length },
      targetScore: resolvedTargetScore,
    } as any)

    const s = useGameStore.getState()
    if (s.options) {
      set(ref(db, `rooms/${roomCode}/options`), {
        targetScore: s.targetScore,
        maxRounds: s.options.maxRounds,
        aiDifficulty: s.options.aiDifficulty,
        numPlayers: s.options.numPlayers,
      }).catch(() => {})
    }
  } catch (e) {
    console.error('hostInitializeGame error:', e)
  }
}

export function scheduleHostTrickSettle() {
  schedule(() => {
    const s = useGameStore.getState()
    if (!s.isHost || s.phase !== 'playing' || !s.currentRound?.trickAwaitingSettlement) return
    const settled = settleTrick(s as GameState)
    useGameStore.setState({ ...settled, pendingPlay: null } as any)
    publishGameStoreState()
    if (settled.phase === 'playing') {
      schedule(() => processHostAITurns(), 300)
    }
    if (settled.phase === 'round_end' || settled.phase === 'game_over') {
      cleanupChat(db, s.roomCode!).catch(() => {})
    }
  }, TRICK_SETTLE_DELAY)
}

export function processHostAITurns() {
  const state = useGameStore.getState()
  if (state.pendingPlay || !state.isHost) return
  const round = state.currentRound
  if (!round) return

  const turnId = getHostAITurnId(state)
  if (turnId === -1) return
  const turnPlayer = state.players[turnId]
  if (!turnPlayer || !turnPlayer.isAI) return

  schedule(() => runHostAIStep(), aiThinkingDelay(state as any))
}

function getHostAITurnId(state: GameState): number {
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

function runHostAIStep() {
  const state = useGameStore.getState()
  if (state.pendingPlay || !state.isHost) return
  const round = state.currentRound
  if (!round) return

  const turnId = getHostAITurnId(state)
  if (turnId === -1) return
  const turnPlayer = state.players[turnId]
  if (!turnPlayer || !turnPlayer.isAI) return

  if (state.phase === 'bidding' || state.phase === 'final_bidding') {
    const next = processAITurn(state as any) as any
    if (next === state) return
    useGameStore.setState({ ...next, pendingPlay: null } as any)
    publishGameStoreState()
    continueHostAfterAIStep(next)
  } else if (state.phase === 'raising') {
    const result = processAIRaise(state as any) as any
    if (result === state) return
    useGameStore.setState({ ...result, pendingPlay: null } as any)
    publishGameStoreState()
    continueHostAfterAIStep(result)
  } else if (state.phase === 'playing') {
    const cardIndex = aiPlayCard(state as any, turnId)
    const card = state.players[turnId].hand[cardIndex]
    useGameStore.setState({ pendingPlay: { card, playerId: turnId } } as any)
  }
}

function continueHostAfterAIStep(next: GameState) {
  if (next.phase === 'drawing') {
    schedule(() => {
      const s = useGameStore.getState()
      if (!s.isHost) return
      const dealt = drawCards(s as any) as any
      useGameStore.setState({ ...dealt, pendingPlay: null } as any)
      publishGameStoreState()
      if (dealt.phase === 'playing' || dealt.phase === 'final_bidding') {
        schedule(() => processHostAITurns(), 300)
      }
    }, 300)
  } else if (next.phase === 'bidding' || next.phase === 'final_bidding' || next.phase === 'raising' || next.phase === 'playing') {
    schedule(() => processHostAITurns(), 60)
  }
  if (next.phase === 'round_end' || next.phase === 'game_over') {
    cleanupChat(db, useGameStore.getState().roomCode!).catch(() => {})
  }
}

function publishGameStoreState() {
  const s = useGameStore.getState()
  if (s.isHost && s.roomCode) {
    publishGameState(db, s.roomCode, s as GameState).catch((e) => console.error('publish failed:', e))
  }
}

export function useOnlineActionPublisher() {
  const publish = (actionType: RemoteAction['type'], payload?: any) => {
    const state = useGameStore.getState()
    if (state.mode !== 'online' || !state.roomCode) return
    if (state.isHost) return

    publishAction(db, state.roomCode, state.playerId, { type: actionType, ...payload })
  }
  return publish
}