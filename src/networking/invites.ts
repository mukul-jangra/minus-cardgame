import { ref, set, remove, get, onValue, off } from 'firebase/database'
import { db } from './firebaseConfig'
import { useAuthStore } from '../store/authStore'

export interface Invite {
  fromUid: string
  fromName: string
  roomCode: string
  at: number
}

function requireUid(): string {
  const me = useAuthStore.getState().user
  if (!me) throw new Error('Not signed in')
  return me.uid
}

export async function sendInvite(roomCode: string, friendUid: string): Promise<void> {
  const me = requireUid()
  const at = Date.now()
  await set(ref(db, `invites/${roomCode}/${friendUid}`), {
    fromUid: me,
    fromName: useAuthStore.getState().user!.name,
    roomCode,
    at,
  })
  await set(ref(db, `notifications/${friendUid}/invites/${roomCode}`), {
    fromUid: me,
    fromName: useAuthStore.getState().user!.name,
    roomCode,
    at,
  })
}

export function subscribeInvites(uid: string, callback: (invites: Invite[]) => void) {
  const r = ref(db, `notifications/${uid}/invites`)
  const handler = onValue(r, (snap) => {
    if (!snap.exists()) {
      callback([])
      return
    }
    const v = snap.val()
    const list: Invite[] = []
    for (const roomCode of Object.keys(v)) {
      list.push({ fromName: 'Player', roomCode, fromUid: '', at: 0, ...v[roomCode] })
    }
    callback(list)
  })
  return () => off(r, 'value', handler)
}

export async function acceptInvite(roomCode: string): Promise<void> {
  const me = requireUid()
  await remove(ref(db, `notifications/${me}/invites/${roomCode}`))
  await remove(ref(db, `invites/${roomCode}/${me}`))
}

export async function declineInvite(roomCode: string): Promise<void> {
  const me = requireUid()
  await remove(ref(db, `notifications/${me}/invites/${roomCode}`))
  await remove(ref(db, `invites/${roomCode}/${me}`))
}

export async function clearRoomInvites(roomCode: string): Promise<void> {
  try {
    const snap = await get(ref(db, `invites/${roomCode}`))
    if (!snap.exists()) return
    const invites = snap.val() as Record<string, any>
    for (const friendUid of Object.keys(invites)) {
      await remove(ref(db, `notifications/${friendUid}/invites/${roomCode}`))
    }
  } catch {
  }
  try {
    await remove(ref(db, `invites/${roomCode}`))
  } catch {}
}