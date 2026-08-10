import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'
import { usePrefsStore } from '../store/prefsStore'

function safe(fn: () => Promise<void>) {
  if (Platform.OS === 'web') return
  if (usePrefsStore.getState().hapticsMuted) return
  fn().catch(() => {})
}

export function hapticTap() {
  safe(() => Haptics.selectionAsync())
}

export function hapticLight() {
  safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
}

export function hapticMedium() {
  safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium))
}

export function hapticSuccess() {
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
}

export function hapticError() {
  safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error))
}
