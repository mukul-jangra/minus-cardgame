import React, { memo, useRef, useEffect } from 'react'
import { View, Text, StyleSheet, ScrollView, Animated } from 'react-native'
import { Card, PLAYER_COLORS } from '../game/types'
import CardView from './CardView'

interface PlayerHandProps {
  cards: Card[]
  playerId: number
  isCurrentPlayer: boolean
  legalPlays: number[]
  onPlayCard: (index: number) => void
  faceDown?: boolean
  label?: string
  pendingPlayCard?: Card | null
  cardOverlap?: number
  cardScale?: number
}

function PlayerHand({
  cards,
  playerId,
  isCurrentPlayer,
  legalPlays,
  onPlayCard,
  faceDown = false,
  label,
  pendingPlayCard = null,
  cardOverlap = 0,
  cardScale = 1,
}: PlayerHandProps) {
  const safeCards = cards ?? []
  const safeLegalPlays = legalPlays ?? []
  const color = PLAYER_COLORS[playerId % PLAYER_COLORS.length]
  const dealAnims = useRef<Record<string, Animated.Value>>({})
  const dealtRef = useRef<Set<string>>(new Set())
  const prevLenRef = useRef(safeCards.length)

  const getDealAnim = (key: string) => {
    if (!dealAnims.current[key]) dealAnims.current[key] = new Animated.Value(0)
    return dealAnims.current[key]
  }

  useEffect(() => {
    if (safeCards.length === 0) {
      dealtRef.current = new Set()
      dealAnims.current = {}
      prevLenRef.current = 0
      return
    }
    prevLenRef.current = safeCards.length
    safeCards.forEach((c, i) => {
      const key = `${c.suit}-${c.rank}`
      if (dealtRef.current.has(key)) return
      dealtRef.current.add(key)
      Animated.spring(getDealAnim(key), {
        toValue: 1,
        friction: 6,
        tension: 60,
        delay: i * 40,
        useNativeDriver: true,
      }).start()
    })
  }, [safeCards])

  return (
    <View style={styles.container}>
      {label && (
        <Text style={[styles.label, { color }]}>
          {label} {isCurrentPlayer ? '◄' : ''}
        </Text>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.hand}
        bounces={false}
      >
        {safeCards.map((card, index) => {
          const isLegal = safeLegalPlays.includes(index)
          const isPending = pendingPlayCard !== null &&
            pendingPlayCard.suit === card.suit &&
            pendingPlayCard.rank === card.rank
          const isTappable = isCurrentPlayer && !faceDown
          const isDisabledVisual = (isTappable && !isLegal && safeLegalPlays.length > 0) || isPending
          const overlapStyle = cardOverlap !== 0 && index < safeCards.length - 1
            ? { marginRight: cardOverlap }
            : undefined
          const dealAnim = getDealAnim(`${card.suit}-${card.rank}`)
          return (
            <Animated.View
              key={`${card.suit}-${card.rank}`}
              style={[
                {
                  opacity: dealAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
                  transform: [
                    { translateY: dealAnim.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
                    { scale: dealAnim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
                  ],
                },
                overlapStyle,
              ]}
            >
              <CardView
                card={card}
                faceDown={faceDown}
                cardScale={cardScale}
                onPress={isTappable ? () => onPlayCard(index) : undefined}
                disabled={isDisabledVisual}
                highlighted={isLegal && isCurrentPlayer && !isPending}
                style={isPending ? styles.pendingCard : undefined}
              />
            </Animated.View>
          )
        })}
      </ScrollView>
    </View>
  )
}

export default memo(PlayerHand)

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
    letterSpacing: 1,
  },
  hand: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  pendingCard: {
    opacity: 0.3,
    transform: [{ scale: 0.85 }],
  },
})
