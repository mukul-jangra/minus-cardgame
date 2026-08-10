import { Platform } from 'react-native'
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signInWithCredential,
  GoogleAuthProvider,
} from 'firebase/auth'
import {
  ref,
  set,
  get,
  update,
  onValue,
  off,
  onDisconnect,
  serverTimestamp,
} from 'firebase/database'
import { auth, db, googleProvider } from './firebaseConfig'
import { useAuthStore, AuthUser } from '../store/authStore'

let bootstrapped = false
const _presenceUnsubs = new Map<string, () => void>()

export interface UserProfile {
  uid: string
  name: string
  email: string | null
  photoURL: string | null
  friendCode: string
  online: boolean
}

function generateFriendCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function rotr(x: number, n: number): number {
  return ((x >>> n) | (x << (32 - n))) >>> 0
}

export function sha256Hex(s: string): string {
  const bytes = new TextEncoder().encode(s)
  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLen)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const dv = new DataView(padded.buffer)
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000))
  dv.setUint32(paddedLen - 4, bitLen >>> 0)

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const w = new Uint32Array(64)

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4)
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0
    }
    let a = h[0], b = h[1], c = h[2], d = h[3]
    let e = h[4], f = h[5], g = h[6], hh = h[7]
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
      const ch = (e & f) ^ (~e & g)
      const t1 = (hh + S1 + ch + K[t] + w[t]) >>> 0
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const t2 = (S0 + maj) >>> 0
      hh = g; g = f; f = e; e = (d + t1) >>> 0
      d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    h[0] = (h[0] + a) >>> 0
    h[1] = (h[1] + b) >>> 0
    h[2] = (h[2] + c) >>> 0
    h[3] = (h[3] + d) >>> 0
    h[4] = (h[4] + e) >>> 0
    h[5] = (h[5] + f) >>> 0
    h[6] = (h[6] + g) >>> 0
    h[7] = (h[7] + hh) >>> 0
  }

  return Array.from(h, (n) => n.toString(16).padStart(8, '0')).join('')
}

async function generateUniqueFriendCode(): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const code = generateFriendCode()
    const snap = await get(ref(db, `lookup/friendCode/${code}`))
    if (!snap.exists()) {
      return code
    }
  }
  throw new Error('Could not generate a unique friend code')
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await get(ref(db, `users/${uid}/name`))
    if (!snap.exists()) return null
    const profile = {
      uid,
      name: snap.val() || 'Player',
      email: null,
      photoURL: null,
      friendCode: '',
      online: false,
    }

    const photoSnap = await get(ref(db, `users/${uid}/photoURL`))
    if (photoSnap.exists()) profile.photoURL = photoSnap.val()

    const codeSnap = await get(ref(db, `users/${uid}/friendCode`))
    if (codeSnap.exists()) profile.friendCode = codeSnap.val()

    const onlineSnap = await get(ref(db, `users/${uid}/online`))
    if (onlineSnap.exists()) profile.online = onlineSnap.val() === true

    return profile
  } catch (e) {
    return null
  }
}

export async function ensureUserProfile(uid: string, fallbackName: string): Promise<UserProfile> {
  const existing = await getUserProfile(uid)
  if (existing && existing.friendCode) {
    return existing
  }

  const friendCode = await generateUniqueFriendCode()
  const email = existing?.email ?? null
  const data: Record<string, any> = {
    name: existing?.name || fallbackName || 'Player',
    photoURL: existing?.photoURL ?? null,
    friendCode,
    createdAt: Date.now(),
    online: true,
    lastSeen: serverTimestamp(),
  }
  if (email) {
    data.email = email
    data.emailHash = sha256Hex(email.toLowerCase().trim())
  }

  const payload: Record<string, any> = {
    [`users/${uid}`]: data,
    [`lookup/friendCode/${friendCode}`]: uid,
  }
  if (data.emailHash) {
    payload[`lookup/emailHash/${data.emailHash}`] = uid
  }
  await update(ref(db), payload)

  return {
    uid,
    name: data.name,
    email,
    photoURL: data.photoURL,
    friendCode,
    online: true,
  }
}

export function setupUserPresence(uid: string) {
  const key = `presence:${uid}`
  const prev = _presenceUnsubs.get(key)
  if (prev) prev()

  const connectedRef = ref(db, '.info/connected')
  const onlineRef = ref(db, `users/${uid}/online`)
  const lastSeenRef = ref(db, `users/${uid}/lastSeen`)
  let innerOff: () => void = () => {}

  const offConnected = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      innerOff()
      const discOnline = onDisconnect(onlineRef)
      discOnline
        .set(false)
        .then(() => set(onlineRef, true))
        .catch(() => {})
      const discSeen = onDisconnect(lastSeenRef)
      discSeen.set(serverTimestamp()).catch(() => {})
    }
  })

  const cleanup = () => {
    offConnected()
    innerOff()
  }
  _presenceUnsubs.set(key, cleanup)
}

export function subscribeUserOnline(uid: string, callback: (online: boolean) => void) {
  const onlineRef = ref(db, `users/${uid}/online`)
  const handler = onValue(onlineRef, (snap) => {
    callback(snap.val() === true)
  })
  return () => off(onlineRef, 'value', handler)
}

export async function signInWithGoogle(): Promise<void> {
  if (Platform.OS === 'android') {
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin')
    await GoogleSignin.hasPlayServices()
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
    if (webClientId) {
      await GoogleSignin.configure({ webClientId })
    } else {
      await GoogleSignin.configure()
    }
    const res = await GoogleSignin.signIn()
    if (res.type === 'cancelled') return
    const idToken = res.data?.idToken
    if (!idToken) return
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
    return
  }

  if (Platform.OS !== 'web') {
    throw new Error('Google sign-in is not supported on this platform')
  }

  try {
    await signInWithPopup(auth, googleProvider)
  } catch (e: any) {
    if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/popup-closed-by-user') {
      await signInWithRedirect(auth, googleProvider)
    } else if (e?.code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider)
    } else {
      throw e
    }
  }
}

export async function signOutCurrent(): Promise<void> {
  if (Platform.OS === 'android') {
    try {
      const { GoogleSignin } = await import('@react-native-google-signin/google-signin')
      await GoogleSignin.signOut()
    } catch {}
  }
  await auth.signOut()
  useAuthStore.getState().setUser(null, false)
}

export async function updateProfileName(uid: string, name: string): Promise<void> {
  const trimmed = name.trim() || 'Player'
  await set(ref(db, `users/${uid}/name`), trimmed)
  useAuthStore.getState().updateName(trimmed)
}

export function startAuthBootstrap() {
  if (bootstrapped) return
  bootstrapped = true

  onAuthStateChanged(auth, async (firebaseUser) => {
    if (firebaseUser) {
      const isGoogle = !firebaseUser.isAnonymous
      try {
        const profile = await ensureUserProfile(
          firebaseUser.uid,
          isGoogle ? firebaseUser.displayName || 'Player' : 'Player'
        )
        setupUserPresence(firebaseUser.uid)
        const authUser: AuthUser = {
          uid: firebaseUser.uid,
          name: profile.name,
          email: firebaseUser.email ?? null,
          photoURL: firebaseUser.photoURL ?? profile.photoURL ?? null,
          isAnonymous: firebaseUser.isAnonymous,
          friendCode: profile.friendCode,
        }
        useAuthStore.getState().setUser(authUser, isGoogle)
      } catch (e) {
        console.error('ensureUserProfile error:', e)
        useAuthStore.getState().setUser(
          {
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || 'Player',
            email: firebaseUser.email ?? null,
            photoURL: firebaseUser.photoURL ?? null,
            isAnonymous: firebaseUser.isAnonymous,
            friendCode: null,
          },
          isGoogle
        )
      }
    } else {
      useAuthStore.getState().setUser(null, false)
      try {
        await import('firebase/auth').then(({ signInAnonymously }) =>
          signInAnonymously(auth)
        )
      } catch {}
    }
  })
}