import React, { useEffect, useRef } from 'react'
import { View, Text, StyleSheet, ScrollView, Animated } from 'react-native'
import {
  Card,
  RoundResult,
  PlayerState,
  PLAYER_COLORS,
  SUIT_COLORS,
  SUIT_SYMBOLS,
  RANK_LABELS,
} from '../game/types'

interface RoundRecapProps {
  roundResult: RoundResult
  players: PlayerState[]
}

export function CardChip({ card, playerId }: { card: Card; playerId: number }) {
  const color = SUIT_COLORS[card.suit]
  return (
    <View style={[styles.cardChip, { borderColor: color }]}>
      <View style={[styles.cardChipDot, { backgroundColor: PLAYER_COLORS[playerId % PLAYER_COLORS.length] }]} />
      <Text style={[styles.cardChipText, { color }]}>
        {RANK_LABELS[card.rank]}
        {SUIT_SYMBOLS[card.suit]}
      </Text>
    </View>
  )
}

function ScoreRollUp({ delta, delay = 0 }: { delta: number; delay?: number }) {
  const anim = useRef(new Animated.Value(0)).current
  const [display, setDisplay] = React.useState(0)

  useEffect(() => {
    const id = anim.addListener(({ value }) => setDisplay(Math.round(value * delta)))
    const t = setTimeout(() => {
      Animated.timing(anim, {
        toValue: 1,
        duration: 800,
        delay,
        useNativeDriver: false,
      }).start()
    }, 300)
    return () => {
      anim.removeListener(id)
      clearTimeout(t)
    }
  }, [])

  const color = delta > 0 ? '#2ecc71' : delta < 0 ? '#e74c3c' : '#888'
  return (
    <Text style={[styles.bidDelta, { color }]}>
      {delta === 0 ? '0' : display > 0 ? `+${display}` : display}
    </Text>
  )
}

export default function RoundRecap({ roundResult, players }: RoundRecapProps) {
  const tricks = roundResult.tricks ?? []

  return (
    <View style={styles.container}>
      <View style={styles.tricksBox}>
        <Text style={styles.tricksTitle}>TRICKS</Text>
        <ScrollView style={styles.trickList} showsVerticalScrollIndicator={false}>
          {tricks.map((trick, i) => {
            const winnerColor = PLAYER_COLORS[trick.winnerId] ?? '#fff'
            return (
              <View key={i} style={styles.trickRow}>
                <Text style={styles.trickNum}>T{i + 1}</Text>
                <View style={styles.trickCards}>
                  {trick.cards.map((c, ci) => (
                    <CardChip key={ci} card={c.card} playerId={c.playerId} />
                  ))}
                </View>
                <View style={[styles.winnerBadge, { borderColor: winnerColor }]}>
                  <View style={[styles.winnerDot, { backgroundColor: winnerColor }]} />
                  <Text style={[styles.winnerName, { color: winnerColor }]}>
                    {players[trick.winnerId]?.name.split(' ')[0] ?? 'P'}
                  </Text>
                </View>
              </View>
            )
          })}
          {tricks.length === 0 && (
            <Text style={styles.info}>No tricks recorded</Text>
          )}
        </ScrollView>
      </View>

      <View style={styles.bidsBox}>
        <Text style={styles.sectionTitle}>BIDS</Text>
        {players.map((p, i) => {
          const score = roundResult.scores.find((s) => s.playerId === p.id)
          const bid = score?.bid ?? p.bid ?? null
          const made = score ? score.tricksWon >= (score.bid ?? 0) : null
          const color = PLAYER_COLORS[p.id]
          const missed = bid !== null && made === false
          return (
            <View key={p.id} style={styles.bidRow}>
              <View style={[styles.bidDot, { backgroundColor: color }]} />
              <Text style={[styles.bidName, { color }]} numberOfLines={1}>
                {p.name.split(' ')[0]}
              </Text>
              <Text style={[styles.bidTricks, { color: made ? '#2ecc71' : missed ? '#e74c3c' : '#ccc' }]}>
                {bid === null ? '—' : `${score!.tricksWon}/${bid}`}
              </Text>
              <Text style={[styles.bidResult, { color: made ? '#2ecc71' : missed ? '#e74c3c' : '#888' }]}>
                {bid === null ? 'no bid' : made ? '✓ made' : `✗ missed by ${bid - score!.tricksWon}`}
              </Text>
              <ScoreRollUp delta={score?.delta ?? 0} delay={i * 200} />
            </View>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    alignItems: 'flex-start',
  },
  tricksBox: {
    flex: 1.4,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 8,
    maxHeight: 190,
  },
  sectionTitle: {
    color: '#ffd700',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 6,
    textAlign: 'center',
  },
  tricksTitle: {
    color: '#ffd700',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 6,
    textAlign: 'center',
  },
  trickList: {
    flexGrow: 0,
  },
  trickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    flexWrap: 'wrap',
  },
  trickNum: {
    color: '#777',
    fontSize: 9,
    fontWeight: '700',
    width: 22,
  },
  trickCards: {
    flexDirection: 'row',
    gap: 4,
    flex: 1,
    flexWrap: 'wrap',
  },
  cardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 4,
    borderWidth: 1,
    paddingHorizontal: 3,
    paddingVertical: 1,
    gap: 3,
  },
  cardChipDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  cardChipText: {
    fontSize: 8,
    fontWeight: '800',
  },
  winnerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  winnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  winnerName: {
    fontSize: 8,
    fontWeight: '800',
    maxWidth: 54,
  },
  bidsBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 10,
  },
  bidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  bidDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  bidName: {
    fontSize: 11,
    fontWeight: '700',
    width: 52,
  },
  bidTricks: {
    fontSize: 12,
    fontWeight: '800',
    width: 30,
  },
  bidResult: {
    fontSize: 10,
    fontWeight: '600',
    flex: 1,
  },
  bidDelta: {
    fontSize: 12,
    fontWeight: '800',
    width: 24,
    textAlign: 'right',
  },
  info: {
    color: '#888',
    fontSize: 11,
    textAlign: 'center',
    paddingVertical: 8,
  },
})