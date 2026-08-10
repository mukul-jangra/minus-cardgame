import { ref, set, get, remove, onValue, off } from 'firebase/database'
import { db } from './firebaseConfig'
import { useAuthStore } from '../store/authStore'
import { getUserProfile, sha256Hex } from './auth'

export interface FriendEntry {
  uid: string
  name: string
  photoURL: string | null
  friendCode: string
  addedAt: number
}

export interface FriendRequest {
  uid: string
  name: string
  photoURL: string | null
  at: number
}

function requireUid(): string {
  const me = useAuthStore.getState().user
  if (!me) throw new Error('Not signed in')
  return me.uid
}

async function findUidByCode(code: string): Promise<string | null> {
  const snap = await get(ref(db, `lookup/friendCode/${code.toUpperCase().trim()}`))
  return snap.exists() ? (snap.val() as string) : null
}

async function findUidByEmail(email: string): Promise<string | null> {
  const hash = sha256Hex(email.toLowerCase().trim())
  const snap = await get(ref(db, `lookup/emailHash/${hash}`))
  return snap.exists() ? (snap.val() as string) : null
}

export async function sendFriendRequestCode(code: string): Promise<void> {
  const me = requireUid()
  const target = await findUidByCode(code)
  if (!target) throw new Error('No player found with that friend code')
  if (target === me) throw new Error('You cannot add yourself')
  await pushFriendRequest(me, target)
}

export async function sendFriendRequestEmail(email: string): Promise<void> {
  const me = requireUid()
  const target = await findUidByEmail(email)
  if (!target) throw new Error('No player found with that email')
  if (target === me) throw new Error('You cannot add yourself')
  await pushFriendRequest(me, target)
}

export async function pushFriendRequest(fromUid: string, toUid: string): Promise<void> {
  const fromProfile = await getUserProfile(fromUid)
  const toProfile = await getUserProfile(toUid)
  const at = Date.now()
  await set(ref(db, `friends/${toUid}/incoming/${fromUid}`), {
    uid: fromUid,
    name: fromProfile?.name ?? 'Player',
    photoURL: fromProfile?.photoURL ?? null,
    at,
  })
  await set(ref(db, `friends/${fromUid}/outgoing/${toUid}`), {
    uid: toUid,
    name: toProfile?.name ?? 'Player',
    photoURL: toProfile?.photoURL ?? null,
    at,
  })
}

export async function acceptFriendRequest(otherUid: string): Promise<void> {
  const me = requireUid()
  const meProfile = await getUserProfile(me)
  const otherProfile = await getUserProfile(otherUid)
  const addedAt = Date.now()

  await set(ref(db, `friends/${me}/friends/${otherUid}`), {
    uid: otherUid,
    name: otherProfile?.name ?? 'Player',
    photoURL: otherProfile?.photoURL ?? null,
    friendCode: otherProfile?.friendCode ?? '',
    addedAt,
  })
  await set(ref(db, `friends/${otherUid}/friends/${me}`), {
    uid: me,
    name: meProfile?.name ?? 'Player',
    photoURL: meProfile?.photoURL ?? null,
    friendCode: meProfile?.friendCode ?? '',
    addedAt,
  })
  await remove(ref(db, `friends/${me}/incoming/${otherUid}`))
  await remove(ref(db, `friends/${otherUid}/outgoing/${me}`))
}

export async function rejectFriendRequest(otherUid: string): Promise<void> {
  const me = requireUid()
  await remove(ref(db, `friends/${me}/incoming/${otherUid}`))
  await remove(ref(db, `friends/${otherUid}/outgoing/${me}`))
}

export async function cancelFriendRequest(otherUid: string): Promise<void> {
  const me = requireUid()
  await remove(ref(db, `friends/${me}/outgoing/${otherUid}`))
  await remove(ref(db, `friends/${otherUid}/incoming/${me}`))
}

export async function removeFriend(otherUid: string): Promise<void> {
  const me = requireUid()
  await remove(ref(db, `friends/${me}/friends/${otherUid}`))
  await remove(ref(db, `friends/${otherUid}/friends/${me}`))
}

export function subscribeFriends(uid: string, callback: (friends: FriendEntry[]) => void) {
  const r = ref(db, `friends/${uid}/friends`)
  const handler = onValue(r, (snap) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const v = snap.val()
    callback(Object.values(v) as FriendEntry[])
  })
  return () => off(r, 'value', handler)
}

export function subscribeIncomingRequests(uid: string, callback: (requests: FriendRequest[]) => void) {
  const r = ref(db, `friends/${uid}/incoming`)
  const handler = onValue(r, (snap) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    callback(Object.values(snap.val()) as FriendRequest[])
  })
  return () => off(r, 'value', handler)
}

export function subscribeOutgoingRequests(uid: string, callback: (requests: FriendRequest[]) => void) {
  const r = ref(db, `friends/${uid}/outgoing`)
  const handler = onValue(r, (snap) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    callback(Object.values(snap.val()) as FriendRequest[])
  })
  return () => off(r, 'value', handler)
}