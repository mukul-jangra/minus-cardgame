import { Database, ref, set, get, update, runTransaction, onValue, off, remove, onDisconnect } from 'firebase/database'
import { loginAnonymously } from './firebaseConfig'
import { clearRoomInvites } from './invites'

const MAX_ROOM_PLAYERS = 4
const MAX_ROOM_CODE_ATTEMPTS = 10

export interface RoomPlayer {
  id: number
  name: string
  isConnected: boolean
  photoURL?: string | null
}

export interface RoomData {
  hostId: string
  status: 'waiting' | 'playing' | 'finished'
  players: Record<string, RoomPlayer>
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

export async function createRoom(
  db: Database,
  playerName: string,
  photoURL?: string | null
): Promise<{ roomCode: string; playerId: number; uid: string }> {
  const uid = await loginAnonymously()

  const room: RoomData = {
    hostId: uid,
    status: 'waiting',
    players: {
      [uid]: { id: 0, name: playerName, isConnected: true, photoURL: photoURL ?? null },
    },
  }

  for (let attempt = 0; attempt < MAX_ROOM_CODE_ATTEMPTS; attempt++) {
    const roomCode = generateRoomCode()
    const roomRef = ref(db, `rooms/${roomCode}`)
    const result = await runTransaction(roomRef, (current) => {
      if (current !== null) return undefined
      return room
    })
    if (result.committed) {
      setupPresence(db, roomCode, uid)
      return { roomCode, playerId: 0, uid }
    }
  }

  throw new Error('Could not create a room. Please try again.')
}

export async function joinRoom(
  db: Database,
  roomCode: string,
  playerName: string,
  photoURL?: string | null
): Promise<{ playerId: number; uid: string } | null> {
  const uid = await loginAnonymously()
  const playersSnap = await get(ref(db, `rooms/${roomCode}/players`))
  const statusSnap = await get(ref(db, `rooms/${roomCode}/status`))
  if (!playersSnap.exists() && !statusSnap.exists()) return null

  const roomPlayers = playersSnap.exists() ? (playersSnap.val() as Record<string, RoomPlayer>) : {}
  const status = statusSnap.exists() ? (statusSnap.val() as string) : 'waiting'

  const existing = roomPlayers[uid]
  if (existing) {
    await update(ref(db, `rooms/${roomCode}/players/${uid}`), {
      name: playerName,
      isConnected: true,
      photoURL: photoURL ?? null,
    })
    setupPresence(db, roomCode, uid)
    return { playerId: existing.id, uid }
  }

  if (status !== 'waiting') return null

  const playerEntries = Object.entries(roomPlayers ?? {})
  if (playerEntries.length >= MAX_ROOM_PLAYERS) return null

  const usedIds = new Set(playerEntries.map(([, p]) => p.id))
  let playerId = -1
  for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
    if (!usedIds.has(i)) {
      playerId = i
      break
    }
  }
  if (playerId === -1) return null

  await update(ref(db, `rooms/${roomCode}/players/${uid}`), {
    id: playerId,
    name: playerName,
    isConnected: true,
    photoURL: photoURL ?? null,
  })
  setupPresence(db, roomCode, uid)

  return { playerId, uid }
}

const _presenceUnsubs = new Map<string, () => void>()

export function setupPresence(db: Database, roomCode: string, uid: string) {
  const key = `${roomCode}:${uid}`
  const prev = _presenceUnsubs.get(key)
  if (prev) prev()

  const connectedRef = ref(db, '.info/connected')
  const playerStatusRef = ref(db, `rooms/${roomCode}/players/${uid}/isConnected`)
  let innerOff: () => void = () => {}

  const offConnected = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      innerOff()
      const disconnectHandler = onDisconnect(playerStatusRef)
      disconnectHandler
        .set(false)
        .then(() => set(playerStatusRef, true))
        .catch(() => {})
    }
  })

  const cleanup = () => {
    offConnected()
    innerOff()
  }
  _presenceUnsubs.set(key, cleanup)
}

export async function leaveRoom(db: Database, roomCode: string, uid: string) {
  await remove(ref(db, `rooms/${roomCode}/players/${uid}`))
  const snap = await get(ref(db, `rooms/${roomCode}/players`))
  if (!snap.exists()) {
    await clearRoomInvites(roomCode)
    await remove(ref(db, `rooms/${roomCode}`))
  }
}

export interface RoomPlayerEntry {
  uid: string
  player: RoomPlayer
}

export function subscribePlayers(
  db: Database,
  roomCode: string,
  callback: (players: RoomPlayer[]) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/players`)
  const handler = onValue(refPath, (snap) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const data = snap.val() as Record<string, RoomPlayer>
    const players = Object.values(data).sort((a, b) => a.id - b.id)
    callback(players)
  })
  return () => off(refPath, 'value', handler)
}

export function subscribePlayersWithUid(
  db: Database,
  roomCode: string,
  callback: (players: RoomPlayerEntry[]) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/players`)
  const handler = onValue(refPath, (snap) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const data = snap.val() as Record<string, RoomPlayer>
    const entries = Object.entries(data)
      .map(([uid, player]) => ({ uid, player }))
      .sort((a, b) => a.player.id - b.player.id)
    callback(entries)
  })
  return () => off(refPath, 'value', handler)
}

export function subscribeRoomStatus(
  db: Database,
  roomCode: string,
  callback: (status: string) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/status`)
  const handler = onValue(refPath, (snap) => {
    callback(snap.val() ?? 'waiting')
  })
  return () => off(refPath, 'value', handler)
}

export async function startGame(db: Database, roomCode: string) {
  await set(ref(db, `rooms/${roomCode}/status`), 'playing')
  await clearRoomInvites(roomCode)
}

export interface RoomOptions {
  targetScore: number
  maxRounds: number
  aiDifficulty: 'easy' | 'medium' | 'hard'
  numPlayers: number
}

export async function saveRoomOptions(
  db: Database,
  roomCode: string,
  options: RoomOptions
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/options`), options)
}

export async function loadRoomOptions(
  db: Database,
  roomCode: string
): Promise<RoomOptions | null> {
  const snap = await get(ref(db, `rooms/${roomCode}/options`))
  if (!snap.exists()) return null
  return snap.val() as RoomOptions
}

export function subscribeRoomOptions(
  db: Database,
  roomCode: string,
  callback: (options: RoomOptions | null) => void
) {
  const refPath = ref(db, `rooms/${roomCode}/options`)
  const handler = onValue(refPath, (snap) => {
    callback(snap.exists() ? (snap.val() as RoomOptions) : null)
  })
  return () => off(refPath, 'value', handler)
}
