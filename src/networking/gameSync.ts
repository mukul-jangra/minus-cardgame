import { Database, ref, set, push, remove, update, onChildAdded, onValue, off } from 'firebase/database'
import { GameState, Card, Suit } from '../game/types'
import {
  lanPushState,
  lanPostAction,
} from './lanApi'

export function isLanRoom(roomCode: string | null | undefined): boolean {
  return !!roomCode && roomCode.startsWith('lan-')
}

export interface RemoteAction {
  playerId: number
  type: 'bid' | 'pass' | 'finalBid' | 'playCard' | 'raise'
  amount?: number
  trumpSuit?: Suit | null
  cardIndex?: number
  card?: Card
  raiseBy?: number
  timestamp: number
}

function stripNonSerializable(obj: Record<string, any>): Record<string, any> {
  const result: Record<string, any> = {}
  for (const key of Object.keys(obj)) {
    const val = obj[key]
    if (typeof val !== 'function' && val !== undefined) {
      result[key] = val
    }
  }
  return result
}

function stripHands(state: GameState) {
  const { players, ...rest } = state
  return {
    ...stripNonSerializable(rest),
    players: players.map(({ hand, ...p }) => stripNonSerializable(p)),
  }
}

export async function publishGameState(db: Database, roomCode: string, state: GameState) {
  if (isLanRoom(roomCode)) {
    await lanPushState(roomCode, state)
    return
  }
  const shared = stripHands(state)
  await set(ref(db, `rooms/${roomCode}/game`), shared)
  await Promise.all(
    state.players.map((p) => {
      const handKey = p.uid ? p.uid : `ai_${p.id}`
      return set(ref(db, `rooms/${roomCode}/hands/${handKey}/hand`), p.hand).catch(() => {})
    })
  )
}

export async function publishHand(db: Database, roomCode: string, uid: string, hand: Card[]) {
  if (isLanRoom(roomCode)) return
  await set(ref(db, `rooms/${roomCode}/hands/${uid}`), { hand })
}

export async function publishAction(
  db: Database,
  roomCode: string,
  playerId: number,
  action: Omit<RemoteAction, 'playerId' | 'timestamp'>
) {
  if (isLanRoom(roomCode)) {
    await lanPostAction(roomCode, playerId, action)
    return
  }
  const refPath = ref(db, `rooms/${roomCode}/actions`)
  await set(push(refPath), { playerId, ...action, timestamp: Date.now() })
}

export function subscribeActions(
  db: Database,
  roomCode: string,
  callback: (action: RemoteAction, actionKey: string) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/actions`)
  const handler = onChildAdded(refPath, (snap) => {
    if (snap.exists()) {
      callback(snap.val() as RemoteAction, snap.key!)
    }
  })
  return () => off(refPath, 'child_added', handler)
}

export function subscribeGameState(
  db: Database,
  roomCode: string,
  callback: (state: any) => void,
  onMissing?: () => void
) {
  const refPath = ref(db, `rooms/${roomCode}/game`)
  const handler = onValue(refPath, (snap) => {
    if (snap.exists()) callback(snap.val())
    else if (onMissing) onMissing()
  }, (error) => {
    console.error('subscribeGameState error:', error)
  })
  return () => off(refPath, 'value', handler)
}

export function subscribeHand(
  db: Database,
  roomCode: string,
  uid: string,
  callback: (hand: Card[]) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/hands/${uid}/hand`)
  const handler = onValue(refPath, (snap) => {
    callback(snap.exists() ? snap.val() : [])
  }, (error) => {
    console.error('subscribeHand error:', error)
  })
  return () => off(refPath, 'value', handler)
}

export function subscribeHostId(
  db: Database,
  roomCode: string,
  callback: (hostId: string | null) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/hostId`)
  const handler = onValue(refPath, (snap) => {
    callback(snap.exists() ? (snap.val() as string) : null)
  }, (error) => {
    console.error('subscribeHostId error:', error)
  })
  return () => off(refPath, 'value', handler)
}

export function subscribeRoomClosed(
  db: Database,
  roomCode: string,
  callback: (closed: boolean) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/closed`)
  const handler = onValue(refPath, (snap) => {
    callback(snap.exists() && snap.val() === true)
  }, (error) => {
    console.error('subscribeRoomClosed error:', error)
  })
  return () => off(refPath, 'value', handler)
}

export async function closeRoomAndEnd(db: Database, roomCode: string, uid: string) {
  try {
    await update(ref(db, `rooms/${roomCode}`), { closed: true })
    await remove(ref(db, `rooms/${roomCode}/hostId`))
    if (uid) {
      await remove(ref(db, `rooms/${roomCode}/players/${uid}`))
    }
  } catch (e) {
    console.error('closeRoomAndEnd error:', e)
  }
}

export async function cleanupActions(db: Database, roomCode: string) {
  if (isLanRoom(roomCode)) return
  await remove(ref(db, `rooms/${roomCode}/actions`))
}

export interface ChatMessage {
  playerId: number
  text: string
  kind: 'emoji' | 'phrase'
  timestamp: number
}

const _lastChatSentAt = new Map<number, number>()
const CHAT_RATE_LIMIT_MS = 1000

export async function publishChatMessage(
  db: Database,
  roomCode: string,
  message: Omit<ChatMessage, 'timestamp'>
) {
  if (isLanRoom(roomCode)) return
  const now = Date.now()
  const last = _lastChatSentAt.get(message.playerId) ?? 0
  if (now - last < CHAT_RATE_LIMIT_MS) return
  _lastChatSentAt.set(message.playerId, now)
  await set(push(ref(db, `rooms/${roomCode}/chat`)), {
    ...message,
    timestamp: now,
  })
}

export function subscribeChatMessages(
  db: Database,
  roomCode: string,
  callback: (message: ChatMessage) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/chat`)
  const handler = onChildAdded(refPath, (snap) => {
    if (snap.exists()) {
      callback(snap.val() as ChatMessage)
    }
  })
  return () => off(refPath, 'child_added', handler)
}

export async function cleanupChat(db: Database, roomCode: string) {
  await remove(ref(db, `rooms/${roomCode}/chat`))
}
