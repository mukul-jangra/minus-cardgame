import { initializeApp } from 'firebase/app'
import { getDatabase } from 'firebase/database'
import { getAuth, signInAnonymously, GoogleAuthProvider } from 'firebase/auth'

const values = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
}

const envKeys: Record<keyof typeof values, string> = {
  apiKey: 'EXPO_PUBLIC_FIREBASE_API_KEY',
  authDomain: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  databaseURL: 'EXPO_PUBLIC_FIREBASE_DATABASE_URL',
  projectId: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  storageBucket: 'EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'EXPO_PUBLIC_FIREBASE_APP_ID',
}

const missing = (Object.keys(values) as (keyof typeof values)[]).filter((k) => !values[k])
if (missing.length > 0) {
  throw new Error(
    `Firebase config missing env vars: ${missing.map((k) => envKeys[k]).join(', ')}. ` +
      'Copy .env.example to .env and fill in your Firebase values.'
  )
}

const firebaseConfig = {
  apiKey: values.apiKey!,
  authDomain: values.authDomain!,
  databaseURL: values.databaseURL!,
  projectId: values.projectId!,
  storageBucket: values.storageBucket!,
  messagingSenderId: values.messagingSenderId!,
  appId: values.appId!,
}

const app = initializeApp(firebaseConfig)

export const db = getDatabase(app)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()

export async function loginAnonymously() {
  if (!auth.currentUser) {
    await signInAnonymously(auth)
  }
  return auth.currentUser!.uid
}