import { useEffect, useState } from 'react'
import { ref, onValue, off } from 'firebase/database'
import { db } from './firebaseConfig'

export type ConnectionStatus = 'online' | 'offline'

export function useConnectionStatus(): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>('online')

  useEffect(() => {
    const connectedRef = ref(db, '.info/connected')
    const handler = onValue(connectedRef, (snap) => {
      setStatus(snap.val() === true ? 'online' : 'offline')
    })
    return () => off(connectedRef, 'value', handler)
  }, [])

  return status
}
