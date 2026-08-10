import { create } from 'zustand'

export interface AuthUser {
  uid: string
  name: string
  email: string | null
  photoURL: string | null
  isAnonymous: boolean
  friendCode: string | null
}

interface AuthState {
  status: 'loading' | 'ready'
  isGoogle: boolean
  user: AuthUser | null
  setUser: (user: AuthUser | null, isGoogle: boolean) => void
  updateName: (name: string) => void
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  isGoogle: false,
  user: null,
  setUser: (user, isGoogle) => set({ user, isGoogle, status: 'ready' }),
  updateName: (name) =>
    set((s) => (s.user ? { user: { ...s.user, name } } : s)),
}))