import React from 'react'
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, Platform, Animated, useWindowDimensions } from 'react-native'
import { Card, Suit, SUIT_SYMBOLS, SUIT_COLORS, RANK_LABELS } from '../game/types'
import { usePrefsStore } from '../store/prefsStore'
import { CARD_BACKS } from '../theme/customization'

export function getCardSize() {
  const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window')
  const isLandscape = SCREEN_WIDTH > SCREEN_HEIGHT
  const w = Math.min(SCREEN_WIDTH / (isLandscape ? 8 : 6), 64)
  return { CARD_WIDTH: w, CARD_HEIGHT: w * 1.45 }
}

const { CARD_WIDTH, CARD_HEIGHT } = getCardSize()

interface CardViewProps {
  card: Card
  faceDown?: boolean
  size?: 'normal' | 'small' | 'tiny'
  cardScale?: number
  onPress?: () => void
  disabled?: boolean
  highlighted?: boolean
  legal?: boolean
  style?: any
}

const CardView = React.memo(function CardView({
  card,
  faceDown = false,
  size = 'normal',
  cardScale = 1,
  onPress,
  disabled = false,
  highlighted = false,
  legal = false,
  style,
}: CardViewProps) {
  const { width: winW, height: winH } = useWindowDimensions()
  const landscape = winW > winH
  const base = Math.min(winW / (landscape ? 8 : 6), 64)
  const scale = size === 'normal' ? 1 : size === 'small' ? 0.7 : 0.5
  const w = base * scale * cardScale
  const h = w * 1.45
  const color = SUIT_COLORS[card.suit]
  const symbol = SUIT_SYMBOLS[card.suit]
  const label = RANK_LABELS[card.rank]
  const borderRadius = w * 0.12
  const cardBack = CARD_BACKS[usePrefsStore((s) => s.cardBack)]
  const pressAnim = React.useRef(new Animated.Value(0)).current
  const previewAnim = React.useRef(new Animated.Value(0)).current
  const [preview, setPreview] = React.useState(false)

  React.useEffect(() => {
    if (!onPress || faceDown || disabled) setPreview(false)
  }, [onPress, faceDown, disabled])

  React.useEffect(() => {
    Animated.spring(previewAnim, {
      toValue: preview ? 1 : 0,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start()
  }, [preview, previewAnim])

  const handlePressIn = () => {
    if (preview) setPreview(false)
    Animated.spring(pressAnim, { toValue: 1, friction: 6, tension: 220, useNativeDriver: true }).start()
  }
  const handlePressOut = () => {
    setPreview(false)
    Animated.spring(pressAnim, { toValue: 0, friction: 6, tension: 220, useNativeDriver: true }).start()
  }

  if (faceDown) {
    return (
      <View
        style={[
          styles.card,
          styles.faceDown,
          {
            width: w,
            height: h,
            borderRadius,
            backgroundColor: cardBack.bg,
            borderColor: cardBack.border,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.3,
            shadowRadius: 4,
            elevation: 4,
          },
          style,
        ]}
      >
        <View style={[styles.backBorder, { borderRadius: borderRadius - 3, borderColor: cardBack.symbol }]}>
          <View style={[styles.backInner, { borderRadius: borderRadius - 6, backgroundColor: cardBack.inner }]}>
            <View style={styles.backPatternRow}>
              <Text style={[styles.backSymbol, { fontSize: w * 0.18, color: cardBack.symbol }]}>♠</Text>
              <Text style={[styles.backSymbol, { fontSize: w * 0.18, color: cardBack.symbol }]}>♥</Text>
            </View>
            <View style={[styles.backDiamond, { width: w * 0.35, height: w * 0.35, backgroundColor: cardBack.diamond }]}>
              <Text style={[styles.backDiamondText, { fontSize: w * 0.2, color: cardBack.diamondText }]}>◆</Text>
            </View>
            <View style={styles.backPatternRow}>
              <Text style={[styles.backSymbol, { fontSize: w * 0.18, color: cardBack.symbol }]}>♦</Text>
              <Text style={[styles.backSymbol, { fontSize: w * 0.18, color: cardBack.symbol }]}>♣</Text>
            </View>
          </View>
        </View>
      </View>
    )
  }

  const isRed = card.suit === Suit.Hearts || card.suit === Suit.Diamonds
  const a11yLabel = faceDown
    ? 'Card back'
    : `${RANK_LABELS[card.rank]} of ${card.suit}${onPress ? (legal ? ', playable' : ', not playable') : ''}`

  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={onPress ? handlePressIn : undefined}
      onPressOut={onPress ? handlePressOut : undefined}
      onLongPress={onPress && Platform.OS !== 'web' ? () => setPreview(true) : undefined}
      {...(onPress && Platform.OS === 'web'
        ? ({
            onPointerEnter: () => setPreview(true),
            onPointerLeave: () => setPreview(false),
          } as any)
        : null)}
      delayLongPress={350}
      disabled={!onPress}
      activeOpacity={0.7}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={a11yLabel}
      accessibilityState={onPress ? { disabled: !legal } : undefined}
      style={[
        styles.card,
        styles.faceUp,
        {
          width: w,
          height: h,
          borderRadius,
          zIndex: preview ? 50 : undefined,
          shadowColor: highlighted || preview ? '#f1c40f' : '#000',
          shadowOffset: { width: 0, height: highlighted || preview ? 4 : 2 },
          shadowOpacity: highlighted || preview ? 0.7 : 0.15,
          shadowRadius: highlighted || preview ? 10 : 4,
          elevation: highlighted || preview ? 8 : 3,
          transform: [
            { translateY: highlighted ? -8 : 0 },
            {
              scale: previewAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.28],
              }),
            },
          ],
        },
        isRed && styles.faceUpRed,
        highlighted && styles.highlighted,
        legal && styles.legal,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Animated.View
        style={{
          position: 'absolute',
          bottom: h + 6,
          alignSelf: 'center',
          backgroundColor: 'rgba(13,26,46,0.96)',
          borderWidth: 1,
          borderColor: '#ffd700',
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 3,
          alignItems: 'center',
          zIndex: 60,
          opacity: previewAnim,
          transform: [
            { translateY: previewAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
          ],
        }}
        pointerEvents="none"
      >
        <Text style={{ color: '#ffd700', fontSize: 15, fontWeight: '900' }}>
          {label}{symbol}
        </Text>
        <Text style={{ color: '#9aa', fontSize: 8, fontWeight: '700', letterSpacing: 1 }}>
          PLAY
        </Text>
      </Animated.View>
      <Animated.View
        style={{
          width: '100%',
          height: '100%',
          justifyContent: 'center',
          alignItems: 'center',
          transform: [
            { scale: pressAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.93] }) },
          ],
        }}
      >
        <View style={styles.cornerTop}>
          <Text style={[styles.rankText, { color, fontSize: w * 0.24 }]}>{label}</Text>
          <Text style={[styles.suitText, { color, fontSize: w * 0.18 }]}>{symbol}</Text>
        </View>

        <View style={styles.centerArea}>
          <Text style={[styles.centerSuit, { color, fontSize: w * 0.42 }]}>{symbol}</Text>
        </View>

        <View style={styles.cornerBottom}>
          <Text style={[styles.rankText, { color, fontSize: w * 0.24 }]}>{label}</Text>
          <Text style={[styles.suitText, { color, fontSize: w * 0.18 }]}>{symbol}</Text>
        </View>
      </Animated.View>
    </TouchableOpacity>
  )
})

export default CardView
export { CARD_WIDTH, CARD_HEIGHT }

const styles = StyleSheet.create({
  card: {},
  faceUp: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d0d0d0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceUpRed: {
    backgroundColor: '#fff8f8',
    borderColor: '#f0c0c0',
  },
  faceDown: {
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBorder: {
    width: '100%',
    height: '100%',
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backInner: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
  },
  backPatternRow: {
    flexDirection: 'row',
    gap: 6,
  },
  backSymbol: {
    opacity: 0.7,
  },
  backDiamond: {
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 2,
  },
  backDiamondText: {
    fontWeight: '700',
  },
  cornerTop: {
    position: 'absolute',
    top: 3,
    left: 4,
    alignItems: 'center',
  },
  cornerBottom: {
    position: 'absolute',
    bottom: 3,
    right: 4,
    alignItems: 'center',
    transform: [{ rotate: '180deg' }],
  },
  centerArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontWeight: '800',
    lineHeight: 16,
  },
  suitText: {
    lineHeight: 14,
    fontWeight: '600',
  },
  centerSuit: {
    textAlign: 'center',
    fontWeight: '700',
  },
  highlighted: {
    borderWidth: 2,
    borderColor: '#f1c40f',
  },
  legal: {
    borderWidth: 2,
    borderColor: '#2ecc71',
    shadowColor: '#2ecc71',
    shadowOpacity: 0.9,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 0 },
    elevation: 7,
  },
  disabled: {
    opacity: 0.4,
  },
})
