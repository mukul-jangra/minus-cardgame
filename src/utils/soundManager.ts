import { Platform } from 'react-native'
import { usePrefsStore } from '../store/prefsStore'

function isMuted() {
  return usePrefsStore.getState().hapticsMuted
}

function vibrateWeb(pattern: number) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate(pattern)
  }
}

export function vibrate(type: 'light' | 'medium' | 'heavy' = 'light') {
  if (isMuted()) return
  if (Platform.OS === 'web') {
    const patterns = { light: 15, medium: 30, heavy: 50 }
    vibrateWeb(patterns[type])
  } else {
    try {
      const { Vibration } = require('react-native')
      const patterns = { light: 15, medium: 30, heavy: 50 }
      Vibration.vibrate(patterns[type])
    } catch {}
  }
}

export async function playCardSound() {
  vibrate('light')
}

export async function playTrumpReveal() {
  vibrate('medium')
}

export async function playRoundEnd() {
  vibrate('heavy')
}

export async function playTrickWin() {
  vibrate('medium')
}

export async function playChatChirp() {
  vibrate('medium')
}

export async function cleanupSounds() {}