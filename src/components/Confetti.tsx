import React, { useEffect, useMemo } from 'react'
import { View, StyleSheet, Animated, Easing, Dimensions } from 'react-native'

const COLORS = ['#f1c40f', '#e74c3c', '#2ecc71', '#3498db', '#9b59b6', '#ff9f43', '#f368e0', '#17c0eb']

interface ConfettiProps {
  count?: number
  duration?: number
}

export default function Confetti({ count = 70, duration = 3500 }: ConfettiProps) {
  const pieces = useMemo(() => {
    const { width, height } = Dimensions.get('window')
    return Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      delay: Math.random() * 1200,
      duration: duration + Math.random() * 1500,
      size: 5 + Math.random() * 7,
      color: COLORS[i % COLORS.length],
      fall: new Animated.Value(-30),
      drift: new Animated.Value(0),
      spin: new Animated.Value(0),
      rotate: Math.random() * 360,
    }))
  }, [count, duration])

  useEffect(() => {
    const { height } = Dimensions.get('window')
    const animations = pieces.map((p) => {
      const fall = Animated.timing(p.fall, {
        toValue: height + 40,
        duration: p.duration,
        delay: p.delay,
        easing: Easing.linear,
        useNativeDriver: true,
      })
      const drift = Animated.timing(p.drift, {
        toValue: (Math.random() - 0.5) * 160,
        duration: p.duration,
        delay: p.delay,
        easing: Easing.ease,
        useNativeDriver: true,
      })
      const spin = Animated.loop(
        Animated.timing(p.spin, {
          toValue: 1,
          duration: 250 + Math.random() * 350,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      )
      Animated.parallel([fall, drift]).start()
      spin.start()
      return () => {
        fall.stop()
        drift.stop()
        spin.stop()
      }
    })
    return () => animations.forEach((stop) => stop())
  }, [pieces])

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={[
            styles.piece,
            {
              width: p.size,
              height: p.size * 0.55,
              backgroundColor: p.color,
              left: p.x,
              opacity: 0.9,
              transform: [
                { translateY: p.fall },
                { translateX: p.drift },
                { rotate: `${p.rotate}deg` },
                {
                  rotateZ: p.spin.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '360deg'],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  piece: {
    position: 'absolute',
    top: 0,
    borderRadius: 2,
  },
})