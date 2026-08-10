import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    let mql: MediaQueryList | null = null
    let disposed = false
    const apply = (value: boolean) => {
      if (!disposed) setReduced(value)
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)')
      apply(mql.matches)
      const onChange = (e: MediaQueryListEvent) => apply(e.matches)
      if (mql.addEventListener) {
        mql.addEventListener('change', onChange)
      }
      return () => {
        disposed = true
        if (mql?.removeEventListener) {
          mql.removeEventListener('change', onChange)
        }
      }
    }

    AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(() => {})
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', apply)
    return () => {
      disposed = true
      sub.remove()
    }
  }, [])

  return reduced
}
