import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useConnectionStatus } from '../networking/useConnectionStatus'

interface ConnectionBadgeProps {
  isHost?: boolean
  inRoom?: boolean
  lan?: boolean
}

export default function ConnectionBadge({ isHost = false, inRoom = false, lan = false }: ConnectionBadgeProps) {
  const status = useConnectionStatus()

  if (lan) {
    return (
      <View style={styles.badge}>
        <View style={[styles.dot, { backgroundColor: '#2ecc71' }]} />
        <Text style={styles.text}>{isHost ? 'LAN — Host' : 'LAN'}</Text>
      </View>
    )
  }

  const label = inRoom
    ? status === 'online'
      ? isHost
        ? 'Online — Host'
        : 'Online — Guest'
      : 'Reconnecting…'
    : status === 'online'
      ? 'Online'
      : 'Offline'

  const dotColor = status === 'online' ? '#2ecc71' : '#e74c3c'

  return (
    <View style={styles.badge}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={styles.text}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignSelf: 'flex-start',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  text: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
})
