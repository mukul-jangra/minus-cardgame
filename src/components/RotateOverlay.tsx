import React, { useEffect, useState } from 'react'
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native'

export default function RotateOverlay() {
  const { width, height } = useWindowDimensions()
  const [isTouch, setIsTouch] = useState(false)

  useEffect(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      setIsTouch(navigator.maxTouchPoints > 0)
    } else {
      setIsTouch(false)
    }
  }, [])

  if (Platform.OS !== 'web' || !isTouch || height <= width) return null

  return (
    <View style={styles.overlay} pointerEvents="auto">
      <Text style={styles.rotateIcon}>↻</Text>
      <Text style={styles.title}>Rotate your device</Text>
      <Text style={styles.subtitle}>This game is best played in landscape mode</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#081020',
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  rotateIcon: {
    color: '#ffd700',
    fontSize: 56,
    fontWeight: '700',
    marginBottom: 16,
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  subtitle: {
    color: '#9fb3c8',
    fontSize: 14,
    textAlign: 'center',
  },
})