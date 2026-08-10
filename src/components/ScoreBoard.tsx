import React, { useEffect, useRef } from 'react'
import { View, Text, StyleSheet, Animated } from 'react-native'
import { PlayerState, PLAYER_COLORS, MAX_TRICKS } from '../game/types'

interface ScoreBoardProps {
  players: PlayerState[]
  completedRounds: number
  targetScore: number
}

function ScoreDelta({ delta }: { delta: number }) {
  const opacity = useRef(new Animated.Value(0)).current
  const translateY = useRef(new Animated.Value(10)).current

  useEffect(() => {
    if (delta !== 0) {
      opacity.setValue(0)
      translateY.setValue(10)
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start()
    }
  }, [delta])

  if (delta === 0) return null

  return (
    <Animated.View style={[styles.deltaBadge, { opacity, transform: [{ translateY }] }]}>
      <Text style={[styles.deltaText, { color: delta > 0 ? '#2ecc71' : '#e74c3c' }]}>
        {delta > 0 ? `+${delta}` : delta}
      </Text>
    </Animated.View>
  )
}

export default function ScoreBoard({ players, completedRounds, targetScore }: ScoreBoardProps) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.roundText}>Round {completedRounds}</Text>
        <View style={styles.targetBadge}>
          <Text style={styles.targetLabel}>TARGET</Text>
          <Text style={styles.targetValue}>{targetScore > 0 ? targetScore : '∞'}</Text>
        </View>
      </View>

      <View style={styles.playersRow}>
        {players.map((p) => {
          const color = PLAYER_COLORS[p.id]
          const bid = p.bid ?? 0
          const tricks = p.tricksWon
          const progress = bid > 0 ? Math.min(tricks / bid, 1) : 0
          const madeBid = bid > 0 && tricks >= bid

          return (
            <View key={p.id} style={[styles.playerCard, { borderColor: color }]}>
              <View style={[styles.playerDot, { backgroundColor: color }]} />
              <Text style={[styles.playerName, { color }]} numberOfLines={1}>
                {p.name.split(' ')[0]}
              </Text>

              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Score</Text>
                  <Text style={[styles.statValue, { color: '#ffd700' }]}>{p.score}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Bid</Text>
                  <Text style={[styles.statValue, { color: madeBid ? '#2ecc71' : '#e74c3c' }]}>
                    {bid}
                  </Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Tricks</Text>
                  <Text style={[styles.statValue, { color: madeBid ? '#2ecc71' : '#ccc' }]}>
                    {tricks}
                  </Text>
                </View>
              </View>

              {bid > 0 && (
                <View style={styles.progressBar}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${progress * 100}%`,
                        backgroundColor: madeBid ? '#2ecc71' : '#e74c3c',
                      },
                    ]}
                  />
                </View>
              )}
            </View>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 14,
    padding: 10,
    marginHorizontal: 8,
    marginTop: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  roundText: {
    color: '#aaa',
    fontSize: 11,
    fontWeight: '600',
  },
  targetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,215,0,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 4,
  },
  targetLabel: {
    color: '#ffd700',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
  },
  targetValue: {
    color: '#ffd700',
    fontSize: 12,
    fontWeight: '800',
  },
  playersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  playerCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10,
    padding: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  playerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginBottom: 3,
  },
  playerName: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    color: '#777',
    fontSize: 7,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  statDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  progressBar: {
    width: '100%',
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    marginTop: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  deltaBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  deltaText: {
    fontSize: 8,
    fontWeight: '800',
  },
})
