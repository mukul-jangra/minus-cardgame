import { Platform } from 'react-native'
import { push, ref } from 'firebase/database'
import { db } from './firebaseConfig'
import { useAuthStore } from '../store/authStore'

const MAX_STACK_LENGTH = 2000
const REPORT_RATE_LIMIT_MS = 5000

let lastReportAt = 0

export async function reportError(
  error: Error | string,
  context?: { screen?: string }
): Promise<{ ok: boolean }> {
  const now = Date.now()
  if (now - lastReportAt < REPORT_RATE_LIMIT_MS) {
    return { ok: false }
  }
  lastReportAt = now

  const message = typeof error === 'string' ? error : error?.message || String(error)
  const stack = typeof error === 'string' ? '' : (error?.stack ?? '').slice(0, MAX_STACK_LENGTH)

  const payload: Record<string, any> = {
    message,
    stack,
    platform: Platform.OS,
    timestamp: now,
  }

  const user = useAuthStore.getState().user
  if (user?.uid) payload.uid = user.uid
  if (context?.screen) payload.screen = context.screen

  try {
    await push(ref(db, 'reports'), payload)
    return { ok: true }
  } catch (e) {
    console.error('Failed to send bug report:', e)
    return { ok: false }
  }
}
