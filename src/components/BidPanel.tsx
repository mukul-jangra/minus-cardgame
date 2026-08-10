import React, { useState, useEffect, useRef } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native'
import { Suit, SUIT_SYMBOLS, SUIT_COLORS, MIN_BID, MAX_TRICKS } from '../game/types'
import { hapticTap, hapticLight, hapticMedium } from '../utils/haptics'

interface BidPanelProps {
  minBid?: number
  onBid: (amount: number, trumpSuit: Suit | null) => void
  onPass: () => void
  finalBid?: boolean
  showSuit?: boolean
}

export default function BidPanel({ minBid = MIN_BID, onBid, onPass, finalBid = false, showSuit = true }: BidPanelProps) {
  const [selectedSuit, setSelectedSuit] = useState<Suit>(Suit.Spades)
  const [bidAmount, setBidAmount] = useState<number>(minBid)
  const pulseAnim = useRef(new Animated.Value(1)).current
  const valuePop = useRef(new Animated.Value(1)).current

  useEffect(() => {
    valuePop.setValue(1.3)
    Animated.spring(valuePop, { toValue: 1, friction: 4, tension: 220, useNativeDriver: true }).start()
  }, [bidAmount])

  useEffect(() => {
    setBidAmount(minBid)
  }, [minBid])

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ])
    )
    pulse.start()
    return () => pulse.stop()
  }, [])

  const minAllowed = minBid
  const canDec = bidAmount > minAllowed
  const canInc = bidAmount < MAX_TRICKS

  return (
    <Animated.View style={[styles.wrapper, finalBid && styles.wrapperFinal, { transform: [{ scale: pulseAnim }] }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.heading, finalBid && styles.finalHeading]}>
          {finalBid ? 'FINAL BID' : 'YOUR BID'}
        </Text>
        {finalBid && (
          <View style={styles.noTrumpBadge}>
            <Text style={styles.noTrumpText}>No Trump</Text>
          </View>
        )}
      </View>

      {!finalBid && showSuit && (
        <View style={styles.suitsRow}>
          {Object.values(Suit).map((s) => {
            const sel = selectedSuit === s
            return (
              <TouchableOpacity
                key={s}
                onPress={() => {
                  hapticTap()
                  setSelectedSuit(s)
                }}
                style={[
                  styles.suitBtn,
                  sel && { backgroundColor: SUIT_COLORS[s], borderColor: SUIT_COLORS[s] },
                ]}
                activeOpacity={0.7}
              >
                <Text style={[styles.suitText, sel && { color: '#fff', fontSize: 18 }]}>
                  {SUIT_SYMBOLS[s]}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>
      )}

      <View style={[styles.stepperRow, finalBid && styles.stepperRowFinal]}>
        <TouchableOpacity
          onPress={() => {
            hapticTap()
            setBidAmount(Math.max(minAllowed, bidAmount - 1))
          }}
          disabled={!canDec}
          style={[styles.stepperBtn, !canDec && styles.stepperBtnDis]}
          activeOpacity={0.6}
        >
          <Text style={[styles.stepperBtnText, !canDec && styles.stepperBtnTextDis]}>−</Text>
        </TouchableOpacity>

        <View style={styles.stepperValueContainer}>
          <Animated.Text
            style={[
              styles.stepperValueText,
              finalBid && styles.stepperValueTextFinal,
              { transform: [{ scale: valuePop }] },
            ]}
          >
            {bidAmount}
          </Animated.Text>
          {selectedSuit && !finalBid && showSuit && (
            <Text style={[styles.stepperSuitPreview, { color: SUIT_COLORS[selectedSuit] }]}>
              {SUIT_SYMBOLS[selectedSuit]}
            </Text>
          )}
        </View>

        <TouchableOpacity
          onPress={() => {
            hapticTap()
            setBidAmount(Math.min(MAX_TRICKS, bidAmount + 1))
          }}
          disabled={!canInc}
          style={[styles.stepperBtn, !canInc && styles.stepperBtnDis]}
          activeOpacity={0.6}
        >
          <Text style={[styles.stepperBtnText, !canInc && styles.stepperBtnTextDis]}>+</Text>
        </TouchableOpacity>
      </View>

      {finalBid ? (
        <TouchableOpacity
          style={styles.finalConfirmBtn}
          onPress={() => {
            hapticMedium()
            onBid(bidAmount, null)
          }}
          activeOpacity={0.7}
        >
          <Text style={styles.finalActionLabel}>Bid {bidAmount}</Text>
          <Text style={styles.finalMinLabel}>(min {minAllowed})</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.passBtn}
            onPress={() => {
              hapticLight()
              onPass()
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.passLabel}>PASS</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={() => {
              hapticMedium()
              onBid(bidAmount, showSuit ? selectedSuit : null)
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.confirmLabel}>
              BID {bidAmount}{showSuit ? SUIT_SYMBOLS[selectedSuit] : ''}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#12122a',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: '#2a2a5a',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  wrapperFinal: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  heading: {
    color: '#ffd700',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 2,
  },
  finalHeading: {
    fontSize: 12,
  },
  noTrumpBadge: {
    backgroundColor: 'rgba(255,215,0,0.15)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  noTrumpText: {
    color: '#ffd700',
    fontSize: 8,
    fontWeight: '700',
  },
  suitsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  suitBtn: {
    width: 40,
    height: 36,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#3a3a6a',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a3a',
  },
  suitText: {
    fontSize: 16,
    color: '#ccc',
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  stepperRowFinal: {
    gap: 10,
    marginBottom: 6,
  },
  stepperBtn: {
    width: 50,
    height: 44,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#3a3a6a',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a3a',
  },
  stepperBtnDis: {
    opacity: 0.25,
    backgroundColor: '#0d0d1a',
    borderColor: '#222',
  },
  stepperBtnText: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 28,
  },
  stepperBtnTextDis: {
    color: '#444',
  },
  stepperValueContainer: {
    minWidth: 56,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  stepperValueText: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '800',
  },
  stepperValueTextFinal: {
    fontSize: 24,
  },
  stepperSuitPreview: {
    fontSize: 18,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  passBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#8b1a1a',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#a02020',
  },
  passLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  confirmBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#1a7a3a',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#22a050',
  },
  confirmLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  finalConfirmBtn: {
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1a7a3a',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#22a050',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  finalActionLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  finalMinLabel: {
    color: '#8fbc8f',
    fontSize: 10,
    fontWeight: '600',
  },
})
