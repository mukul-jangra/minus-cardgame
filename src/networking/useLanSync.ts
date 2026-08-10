import { useEffect } from 'react'
import { db } from './firebaseConfig'
import { useGameStore } from '../store/gameStore'
import {
  GameState,
  PlayerState,
  DEFAULT_TARGET_SCORE,
} from '../game/types'
import { createInitialGameState, startNewRound } from '../game/gameEngine'
import {
  normalizeSharedState,
  processRemoteAction,
  scheduleHostTrickSettle,
  processHostAITurns,
} from './useOnlineSync'
import { publishGameState } from './gameSync'
import {
  isLanRoom,
} from './gameSync'
import { lanFetchActions, lanFetchState, lanHeartbeat, lanPushState, lanLeave } from './lanApi'
import { schedule } from '../utils/timers'

const HOST_POLL_MS = 400
const CLIENT_POLL_MS = 600
const HEARTBEAT_MS = 4000

const handSizes = new Map<number, number>()

function rawCode(roomCode: string): string {
  return roomCode.replace(/^lan-/, '')
}

function applyPlayersMeta(metaPlayers: { seat: number; name: string; connected: boolean }[]) {
  const store = useGameStore.getState()
  const players = store.players.map((p, i) => {
    const meta = metaPlayers.find((m) => m.seat === i)
    if (!meta) return p
    const wasReplaced = p.replacedByAI === true
    return {
      ...p,
      name: meta.name,
      isConnected: meta.connected,
      isAI: !meta.connected ? p.isAI : wasReplaced,
    } as PlayerState
  })
  useGameStore.setState({ players } as any)
}

function applySharedState(shared: any, playerId: number, roomCode: string) {
  const sharedState = normalizeSharedState(shared)
  const store = useGameStore.getState()
  const storePlayers = store.players ?? []

  for (let i = 0; i < (sharedState.players ?? []).length; i++) {
    const sharedHand = sharedState.players?.[i]?.hand
    if (sharedHand !== undefined && i !== playerId) {
      handSizes.set(i, sharedHand.length)
    }
  }

  const safePlayers: PlayerState[] = Array.from(
    { length: Math.max(storePlayers.length, sharedState.players?.length ?? 0) },
    (_, i) => {
      const local = storePlayers[i] ?? ({
        id: i,
        name: sharedState.players?.[i]?.name ?? `Player ${i + 1}`,
        isConnected: true,
        isAI: false,
        hand: [],
        bid: null,
        bidTrumpSuit: null,
        tricksWon: 0,
        score: 0,
      } as PlayerState)
      const shared = sharedState.players?.[i]
      if (!shared) return { ...local, hand: [] }
      return {
        ...local,
        ...shared,
        id: i,
        name: shared.name ?? local.name,
        isAI: shared.isAI ?? local.isAI,
        isConnected: shared.isConnected ?? local.isConnected,
        hand: i === playerId ? (shared.hand ?? local.hand) : (handSizes.get(i) ?? 0) > 0 ? [] : local.hand,
        uid: shared.uid ?? local.uid,
        photoURL: shared.photoURL ?? local.photoURL,
      } as PlayerState
    }
  )

  const nextPendingPlay = sharedState.pendingPlay ?? null
  useGameStore.setState({
    ...sharedState,
    players: safePlayers,
    mode: 'online',
    playerId,
    roomCode,
    isHost: false,
    pendingPlay: nextPendingPlay,
  } as any)
}

async function hostInitializeLan(roomCode: string, mySeat: number) {
  const payload = await lanFetchState(rawCode(roomCode)).catch(() => null)
  if (!payload) return

  if (payload.state?.currentRound) {
    const sharedState = normalizeSharedState(payload.state)
    const store = useGameStore.getState()
    const basePlayers = (sharedState.players ?? []).map((sp: any, i: number) => {
      const meta = payload.players.find((m) => m.seat === i)
      return {
        ...(store.players?.[i] ?? {}),
        ...sp,
        id: i,
        hand: sp.hand ?? [],
        isAI: !!sp.isAI && !meta,
        isConnected: !!meta,
        uid: sp.uid ?? null,
      } as PlayerState
    })

    const base = createInitialGameState(sharedState.targetScore ?? DEFAULT_TARGET_SCORE, 4)
    useGameStore.setState({
      ...sharedState,
      players: basePlayers,
      options: { ...base.options, ...(sharedState.options ?? {}) },
      targetScore: sharedState.targetScore ?? DEFAULT_TARGET_SCORE,
      mode: 'online',
      playerId: mySeat,
      roomCode,
      isHost: true,
      closed: false,
    } as any)

    const s = useGameStore.getState()
    if (s.phase === 'playing' || s.phase === 'bidding' || s.phase === 'final_bidding' || s.phase === 'raising') {
      schedule(() => processHostAITurns(), 300)
    }
    return
  }

  const store = useGameStore.getState()
  const numPlayers = payload.players.length
  const base = createInitialGameState(store.targetScore ?? DEFAULT_TARGET_SCORE, Math.max(numPlayers, 2))
  const basePlayers: PlayerState[] = Array.from({ length: 4 }, (_, i) => {
    const meta = payload.players.find((m) => m.seat === i)
    return {
      ...(base.players[i] ?? {}),
      id: i,
      name: meta?.name ?? `AI ${i + 1}`,
      isConnected: !!meta,
      isAI: !meta,
      hand: [],
    } as PlayerState
  })

  useGameStore.setState({
    ...base,
    players: basePlayers,
    options: { ...base.options, numPlayers: basePlayers.length },
    mode: 'online',
    playerId: mySeat,
    roomCode,
    isHost: true,
    closed: false,
  } as any)

  const fresh = startNewRound(useGameStore.getState() as GameState)
  useGameStore.setState({ ...fresh, pendingPlay: null } as any)
  await publishGameState(db, roomCode, fresh as GameState).catch(() => {})
  const s2 = useGameStore.getState()
  if (s2.phase === 'playing' || s2.phase === 'bidding' || s2.phase === 'final_bidding') {
    schedule(() => processHostAITurns(), 300)
  }
}

export function useLanSync(
  roomCode: string | undefined,
  playerId: number | undefined,
  isHost: boolean | undefined
) {
  useEffect(() => {
    if (!roomCode || !isLanRoom(roomCode) || playerId === undefined || isHost === undefined) return
    const code = rawCode(roomCode)

    useGameStore.getState().setOnlineState('online', playerId, roomCode, !!isHost)

    if (isHost) {
      let disposed = false
      let timer: ReturnType<typeof setTimeout> | null = null
      let since = 0

      const loop = async () => {
        if (disposed) return
        timer = setTimeout(loop, HOST_POLL_MS)
        try {
          const res = await lanFetchActions(code, since)
          if (disposed) return
          since = res.since
          for (const item of res.actions) {
            const state = useGameStore.getState()
            if (state.mode !== 'online' || state.pendingPlay) continue
            const newState = processRemoteAction(state, item.action)
            if (newState === state) continue
            useGameStore.setState({ ...newState, pendingPlay: null } as any)
            publishGameState(db, roomCode, newState as GameState).catch(() => {})
            if (newState.currentRound?.trickAwaitingSettlement) {
              scheduleHostTrickSettle()
            } else if (newState.phase === 'playing' || newState.phase === 'bidding' || newState.phase === 'final_bidding') {
              schedule(() => processHostAITurns(), 400)
            }
          }
          const meta = await lanFetchState(code).catch(() => null)
          if (meta && !disposed) {
            applyPlayersMeta(meta.players)
          }
        } catch (e) {
          // server unreachable — keep polling
        }
      }

      hostInitializeLan(roomCode, playerId).then(() => {
        if (!disposed) {
          timer = setTimeout(loop, 200)
        }
      })

      const beat = setInterval(() => {
        const s = useGameStore.getState()
        lanHeartbeat(code, s.playerId, s.players[s.playerId]?.name ?? 'Host').catch(() => {})
      }, HEARTBEAT_MS)

      return () => {
        disposed = true
        if (timer) clearTimeout(timer)
        clearInterval(beat)
      }
    }

    let disposed = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const loop = async () => {
      if (disposed) return
      timer = setTimeout(loop, CLIENT_POLL_MS)
      try {
        const payload = await lanFetchState(code)
        if (disposed) return
        if (payload.state?.currentRound) {
          applySharedState(payload.state, playerId, roomCode)
        }
        applyPlayersMeta(payload.players)
      } catch (e) {
        // server unreachable — keep polling
      }
    }

    const beat = setInterval(() => {
      const store = useGameStore.getState()
      lanHeartbeat(code, playerId, store.players?.[playerId]?.name ?? 'Player').catch(() => {})
    }, HEARTBEAT_MS)

    timer = setTimeout(loop, 100)

    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      clearInterval(beat)
    }
  }, [roomCode, playerId, isHost])

  useEffect(() => {
    if (!roomCode || !isLanRoom(roomCode) || playerId === undefined) return
    if (!isHost) {
      useGameStore.getState().setOnlineState('online', playerId, roomCode, false)
    }
  }, [roomCode, playerId, isHost])
}

export async function lanQuit(roomCode: string, seat: number) {
  await lanLeave(rawCode(roomCode), seat).catch(() => {})
  useGameStore.getState().resetGame()
}