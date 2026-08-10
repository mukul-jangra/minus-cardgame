import { create } from 'zustand'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { CardBackId, TableThemeId } from '../theme/customization'

const PREFS_KEY = 'mc_device_prefs'

interface DevicePrefs {
  hapticsMuted: boolean
  cardBack: CardBackId
  tableTheme: TableThemeId
  loaded: boolean
  loadPrefs: () => Promise<void>
  toggleHapticsMuted: () => Promise<void>
  setCardBack: (id: CardBackId) => Promise<void>
  setTableTheme: (id: TableThemeId) => Promise<void>
}

function isValidCardBack(v: unknown): v is CardBackId {
  return v === 'classic' || v === 'royal' || v === 'emerald' || v === 'crimson'
}

function isValidTableTheme(v: unknown): v is TableThemeId {
  return v === 'classic' || v === 'midnight' || v === 'royal' || v === 'crimson'
}

export const usePrefsStore = create<DevicePrefs>((set, get) => ({
  hapticsMuted: false,
  cardBack: 'classic',
  tableTheme: 'classic',
  loaded: false,

  loadPrefs: async () => {
    if (get().loaded) return
    try {
      const raw = await AsyncStorage.getItem(PREFS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        set({
          hapticsMuted: parsed.hapticsMuted === true,
          cardBack: isValidCardBack(parsed.cardBack) ? parsed.cardBack : 'classic',
          tableTheme: isValidTableTheme(parsed.tableTheme) ? parsed.tableTheme : 'classic',
          loaded: true,
        })
      } else {
        set({ loaded: true })
      }
    } catch {
      set({ loaded: true })
    }
  },

  toggleHapticsMuted: async () => {
    const next = !get().hapticsMuted
    set({ hapticsMuted: next })
    try {
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ ...get(), hapticsMuted: next }))
    } catch {}
  },

  setCardBack: async (id) => {
    set({ cardBack: id })
    try {
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ ...get(), cardBack: id }))
    } catch {}
  },

  setTableTheme: async (id) => {
    set({ tableTheme: id })
    try {
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify({ ...get(), tableTheme: id }))
    } catch {}
  },
}))