import React, { useRef, useEffect, useState } from 'react'
import { View, Text, StyleSheet, Animated, TouchableOpacity } from 'react-native'
import { Trick, Suit, SUIT_SYMBOLS, SUIT_COLORS, RANK_LABELS, PLAYER_COLORS } from '../game/types'
import { usePrefsStore } from '../store/prefsStore'
import { useGameStore } from '../store/gameStore'
import { TABLE_THEMES } from '../theme/customization'

interface TrickAreaProps {
  currentTrick: Trick | null
  trumpSuit: Suit | null
  lastWinnerId?: number | null
  localPlayerId: number
  playerCount: number
  lastTrick?: Trick | null
  turnSeconds?: number | null
  turnUrgent?: boolean
  phaseLabel?: string
  notification?: string | null
  tricksLeft?: number | null
  roundLabel?: string
}

const SEAT_POSITIONS = [
  { left: 50, top: 62 },
  { left: 32, top: 35 },
  { left: 50, top: 12 },
  { left: 68, top: 35 },
]

function getSeatPosition(seat: number, is2Player: boolean) {
  if (is2Player) {
    return seat === 0 ? SEAT_POSITIONS[0] : SEAT_POSITIONS[2]
  }
  return SEAT_POSITIONS[seat] ?? SEAT_POSITIONS[0]
}

const SEAT_DIRECTION = [
  { dx: 0, dy: -30 },
  { dx: 30, dy: 0 },
  { dx: 0, dy: 30 },
  { dx: -30, dy: 0 },
]

function getSeatDirection(seat: number, is2Player: boolean) {
  if (is2Player) {
    return seat === 0 ? SEAT_DIRECTION[0] : SEAT_DIRECTION[2]
  }
  return SEAT_DIRECTION[seat % SEAT_DIRECTION.length] ?? SEAT_DIRECTION[0]
}

const FELT_W = 180
const FELT_H = 140
const CARD_W = 60
const CARD_H = 44
const TRACE_W = 40
const TRACE_H = 29

export default function TrickArea({ currentTrick, trumpSuit, lastWinnerId, localPlayerId, playerCount, lastTrick, turnSeconds, turnUrgent, phaseLabel, notification, tricksLeft, roundLabel }: TrickAreaProps) {
  const feltTheme = TABLE_THEMES[usePrefsStore((s) => s.tableTheme)]
  const localPlayer = useGameStore((s) => s.players[localPlayerId])
  const hasCards = currentTrick && (currentTrick.cards?.length ?? 0) > 0
  const hasLastTrick = !!lastTrick && (lastTrick.cards?.length ?? 0) > 0
  const showLastWinner = !hasCards && !hasLastTrick && lastWinnerId !== null && lastWinnerId !== undefined
  const pendingWinnerId = hasCards ? (currentTrick!.winnerId ?? null) : null
  const is2Player = playerCount === 2
  const [traceExpanded, setTraceExpanded] = useState(false)
  const traceAnim = useRef(new Animated.Value(0)).current
  const traceSigRef = useRef('')

  useEffect(() => {
    const sig = hasLastTrick
      ? `${lastTrick!.cards.length}|${lastTrick!.winnerId}|${lastTrick!.cards[0]?.card?.rank}-${lastTrick!.cards[0]?.card?.suit}`
      : ''
    if (sig !== traceSigRef.current) {
      traceSigRef.current = sig
      if (sig) {
        Animated.spring(traceAnim, { toValue: 1, friction: 7, tension: 70, useNativeDriver: true }).start()
      }
    }
  }, [hasLastTrick, lastTrick, traceAnim])

  const cardAnims = useRef<Record<number, Animated.Value>>({})
  const winAnim = useRef(new Animated.Value(0)).current
  const collectAnim = useRef(new Animated.Value(0)).current
  const bannerAnim = useRef(new Animated.Value(0)).current
  const trumpPulse = useRef(new Animated.Value(0)).current
  const waitingPulse = useRef(new Animated.Value(0)).current
  const winLoopRef = useRef<Animated.CompositeAnimation | null>(null)
  const collectStartedRef = useRef(false)
  const bannerShownRef = useRef(false)
  const playedRef = useRef<Set<number>>(new Set())
  const notifFade = useRef(new Animated.Value(0)).current
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastNotifRef = useRef<string | null>(null)

  const cards = currentTrick?.cards ?? []
  const cardCount = cards.length

  function getCardAnim(index: number): Animated.Value {
    if (!cardAnims.current[index]) {
      cardAnims.current[index] = new Animated.Value(0)
    }
    return cardAnims.current[index]
  }

  useEffect(() => {
    if (!hasCards) {
      cardAnims.current = {}
      playedRef.current = new Set()
      collectStartedRef.current = false
      bannerShownRef.current = false
      collectAnim.setValue(0)
      bannerAnim.setValue(0)
      winAnim.setValue(0)
      winLoopRef.current?.stop()
      return
    }
    for (let i = 0; i < cardCount; i++) {
      if (!playedRef.current.has(i)) {
        playedRef.current.add(i)
        Animated.spring(getCardAnim(i), {
          toValue: 1,
          friction: 6,
          tension: 90,
          useNativeDriver: true,
        }).start()
      }
    }
  }, [hasCards, cardCount, collectAnim, bannerAnim, winAnim])

  useEffect(() => {
    if (pendingWinnerId !== null && !bannerShownRef.current) {
      bannerShownRef.current = true
      collectStartedRef.current = false
      bannerAnim.setValue(0)
      winAnim.setValue(0)
      Animated.spring(bannerAnim, {
        toValue: 1,
        friction: 6,
        tension: 60,
        useNativeDriver: true,
      }).start()
      winLoopRef.current?.stop()
      winLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(winAnim, { toValue: 1, duration: 450, useNativeDriver: true }),
          Animated.timing(winAnim, { toValue: 0, duration: 450, useNativeDriver: true }),
        ])
      )
      winLoopRef.current.start()
      const t = setTimeout(() => {
        if (collectStartedRef.current) return
        collectStartedRef.current = true
        Animated.timing(collectAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start()
      }, 1150)
      return () => clearTimeout(t)
    }
  }, [pendingWinnerId, bannerAnim, winAnim, collectAnim])

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(trumpPulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(trumpPulse, { toValue: 0, duration: 1400, useNativeDriver: true }),
      ])
    )
    loop.start()
    const waitLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(waitingPulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(waitingPulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ])
    )
    waitLoop.start()
    return () => {
      loop.stop()
      waitLoop.stop()
    }
  }, [trumpPulse, waitingPulse])

  useEffect(() => {
    if (!notification || notification === lastNotifRef.current) return
    lastNotifRef.current = notification
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current)
    notifFade.setValue(0)
    Animated.timing(notifFade, { toValue: 1, duration: 250, useNativeDriver: true }).start()
    notifTimerRef.current = setTimeout(() => {
      Animated.timing(notifFade, { toValue: 0, duration: 600, useNativeDriver: true }).start()
    }, 2200)
    return () => { if (notifTimerRef.current) clearTimeout(notifTimerRef.current) }
  }, [notification, notifFade])

  const winnerCard = pendingWinnerId !== null ? cards.find((c) => c.playerId === pendingWinnerId) : undefined
  const winnerSeat = winnerCard && playerCount > 0
    ? (winnerCard.playerId - localPlayerId + playerCount) % playerCount
    : -1
  const winPos = winnerSeat >= 0 ? getSeatPosition(winnerSeat, is2Player) : { left: 50, top: 35 }
  const winnerCX = winPos.left * 1.8 - CARD_W / 2
  const winnerCY = winPos.top * 1.4 - CARD_H / 2

  return (
    <View style={styles.outerContainer}>
      <View style={styles.feltShadow} />
      <View style={[styles.feltRail, { backgroundColor: feltTheme.feltBorder }]}>
        <View style={[styles.feltBevel, { backgroundColor: feltTheme.feltBorderInner }]}>
          <View style={[styles.feltInner, { backgroundColor: feltTheme.felt }]}>
            <View style={styles.feltPattern}>
              <View style={styles.feltLine} />
              <View style={[styles.feltLine, styles.feltLine2]} />
              <View style={[styles.feltLine, styles.feltLine3]} />
            </View>

            {trumpSuit && (
              <Animated.View
                style={[
                  styles.trumpBadge,
                  {
                    transform: [
                      { scale: trumpPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
                    ],
                    opacity: trumpPulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
                  },
                ]}
              >
                <Text style={styles.trumpBadgeLabel}>TRUMP</Text>
                <Text style={[styles.trumpBadgeSymbol, { color: SUIT_COLORS[trumpSuit] }]}>
                  {SUIT_SYMBOLS[trumpSuit]}
                </Text>
              </Animated.View>
            )}

            {!hasCards && !showLastWinner && !hasLastTrick && (
              <Animated.View
                style={[
                  styles.waitingContainer,
                  { opacity: waitingPulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                ]}
              >
                <Text style={styles.waitingText}>Waiting...</Text>
              </Animated.View>
            )}

            {showLastWinner && (
              <View style={styles.winnerContainer}>
                <View style={[styles.winnerDot, { backgroundColor: PLAYER_COLORS[lastWinnerId!] }]} />
                <Text style={[styles.winnerText, { color: PLAYER_COLORS[lastWinnerId!] }]}>
                  WON
                </Text>
              </View>
            )}

            {!hasCards && hasLastTrick && (
              <Animated.View style={[styles.traceWrap, { opacity: traceAnim }]}>
                <TouchableOpacity
                  style={styles.traceTouch}
                  activeOpacity={0.75}
                  onPress={() => setTraceExpanded((v) => !v)}
                >
                  {!traceExpanded ? (
                    <>
                      <View style={styles.traceHeader} pointerEvents="none">
                        <Text style={styles.traceHeaderText}>LAST TRICK</Text>
                        <Text style={styles.traceHeaderHint}>tap</Text>
                      </View>
                      {lastTrick!.cards.map(({ playerId, card }, index) => {
                        const seat = playerCount > 0 ? (playerId - localPlayerId + playerCount) % playerCount : 0
                        const pos = getSeatPosition(seat, is2Player)
                        const isRed = card.suit === Suit.Hearts || card.suit === Suit.Diamonds
                        const isWinner = lastTrick!.winnerId !== null && lastTrick!.winnerId === playerId
                        return (
                          <View
                            key={index}
                            style={[
                              styles.traceCard,
                              isRed && styles.traceCardRed,
                              isWinner && styles.traceCardWinner,
                              { left: pos.left * 1.8 - TRACE_W / 2, top: pos.top * 1.4 - TRACE_H / 2 },
                            ]}
                          >
                            <View style={styles.traceOrderBadge}>
                              <Text style={styles.traceOrderText}>{index + 1}</Text>
                            </View>
                            <Text style={[styles.traceCardRank, { color: SUIT_COLORS[card.suit] }]}>
                              {RANK_LABELS[card.rank]}
                            </Text>
                            <Text style={[styles.traceCardSymbol, { color: SUIT_COLORS[card.suit] }]}>
                              {SUIT_SYMBOLS[card.suit]}
                            </Text>
                            <View style={[styles.playerIndicator, { backgroundColor: PLAYER_COLORS[playerId] }]}>
                              <Text style={styles.playerInitial}>{playerId + 1}</Text>
                            </View>
                            {isWinner && (
                              <View style={styles.traceWinTag}>
                                <Text style={styles.traceWinText}>WON</Text>
                              </View>
                            )}
                          </View>
                        )
                      })}
                    </>
                  ) : (
                    <View style={styles.traceDetail}>
                      <Text style={styles.traceDetailTitle}>LAST TRICK</Text>
                      {lastTrick!.cards.map(({ playerId, card }, index) => {
                        const isWinner = lastTrick!.winnerId !== null && lastTrick!.winnerId === playerId
                        return (
                          <View key={index} style={[styles.traceDetailRow, isWinner && styles.traceDetailRowWinner]}>
                            <Text style={styles.traceDetailOrder}>{index + 1}.</Text>
                            <View style={[styles.traceDetailDot, { backgroundColor: PLAYER_COLORS[playerId] }]} />
                            <Text style={styles.traceDetailCardText}>
                              {RANK_LABELS[card.rank]}{SUIT_SYMBOLS[card.suit]}
                            </Text>
                            {isWinner && <Text style={styles.traceDetailWonText}>WON</Text>}
                          </View>
                        )
                      })}
                      <Text style={styles.traceDetailHint}>tap to collapse</Text>
                    </View>
                  )}
                </TouchableOpacity>
              </Animated.View>
            )}

            {hasCards && (
              <View style={styles.trickZone}>
                {pendingWinnerId !== null && (
                  <Animated.View
                    style={[
                      styles.winnerRing,
                      {
                        left: `${winPos.left}%`,
                        top: `${winPos.top}%`,
                        opacity: winAnim.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.85] }),
                        transform: [
                          {
                            scale: winAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.35] }),
                          },
                        ],
                      },
                    ]}
                  />
                )}

                {cards.map(({ playerId, card }, index) => {
                  const cardColor = SUIT_COLORS[card.suit]
                  const symbol = SUIT_SYMBOLS[card.suit]
                  const rankLabel = RANK_LABELS[card.rank]
                  const seat = playerCount > 0 ? (playerId - localPlayerId + playerCount) % playerCount : 0
                  const pos = getSeatPosition(seat, is2Player)
                  const isRed = card.suit === Suit.Hearts || card.suit === Suit.Diamonds
                  const rotation = (index * 10) - 15
                  const isWinner = pendingWinnerId !== null && pendingWinnerId === playerId
                  const dir = getSeatDirection(seat, is2Player)
                  const anim = getCardAnim(index)
                  const cardCX = pos.left * 1.8 - CARD_W / 2
                  const cardCY = pos.top * 1.4 - CARD_H / 2

                  return (
                    <Animated.View
                      key={index}
                      style={[
                        styles.cardPlayed,
                        isRed && styles.cardPlayedRed,
                        {
                          left: `${pos.left}%`,
                          top: `${pos.top}%`,
                          borderColor: isWinner ? '#ffd700' : cardColor,
                          shadowColor: isWinner ? '#ffd700' : cardColor,
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: isWinner ? 0.7 : 0.3,
                          shadowRadius: 3,
                          elevation: isWinner ? 8 : 4,
                          opacity: collectAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                          transform: [
                            { translateX: -CARD_W / 2 },
                            { translateY: -CARD_H / 2 },
                            { rotate: `${rotation}deg` },
                            {
                              translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [dir.dx, 0] }),
                            },
                            {
                              translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [dir.dy, 0] }),
                            },
                            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
                            {
                              translateX: collectAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0, winnerCX - cardCX],
                              }),
                            },
                            {
                              translateY: collectAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0, winnerCY - cardCY],
                              }),
                            },
                            {
                              scale: collectAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.1] }),
                            },
                          ],
                        },
                      ]}
                    >
                      <Text style={[styles.cardRank, { color: cardColor, fontSize: 14 }]}>{rankLabel}</Text>
                      <Text style={[styles.cardSymbol, { color: cardColor, fontSize: 16 }]}>{symbol}</Text>
                      <View style={[styles.playerIndicator, { backgroundColor: PLAYER_COLORS[playerId] }]}>
                        <Text style={styles.playerInitial}>{playerId + 1}</Text>
                      </View>
                    </Animated.View>
                  )
                })}

                {pendingWinnerId !== null && (
                  <Animated.View
                    style={[
                      styles.trickWinnerBanner,
                      {
                        opacity: bannerAnim,
                        transform: [
                          {
                            scale: bannerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
                          },
                        ],
                      },
                    ]}
                  >
                    <View style={[styles.winnerDot, { backgroundColor: PLAYER_COLORS[pendingWinnerId] }]} />
                    <Text style={[styles.trickWinnerBannerText, { color: PLAYER_COLORS[pendingWinnerId] }]}>
                      WINS THE TRICK
                    </Text>
                  </Animated.View>
                )}
              </View>
            )}
          </View>
        </View>
      </View>

      <View style={styles.infoRailLeft} pointerEvents="none">
        {phaseLabel && (
          <Text style={styles.infoPhaseText}>{phaseLabel}</Text>
        )}
        {turnSeconds !== null && turnSeconds !== undefined && (
          <Text style={[styles.infoTimerText, turnUrgent && styles.infoTimerUrgent]}>{turnSeconds}s</Text>
        )}
        {(phaseLabel || (turnSeconds !== null && turnSeconds !== undefined)) && roundLabel && (
          <View style={styles.infoDivider} />
        )}
        {roundLabel && (
          <Text style={styles.infoDetailText}>{roundLabel}</Text>
        )}
        {tricksLeft !== null && tricksLeft !== undefined && (
          <Text style={styles.infoDetailText}>Tricks {tricksLeft}</Text>
        )}
        {localPlayer && (
          <View style={styles.localDetail} pointerEvents="none">
            <View style={[styles.localDetailDot, { backgroundColor: PLAYER_COLORS[localPlayerId] }]} />
            <Text style={styles.localDetailName} numberOfLines={1}>You</Text>
            <Text style={styles.localDetailScore}>
              <Text style={{ color: '#ffd700' }}>{localPlayer.tricksWon ?? 0}/{localPlayer.bid ?? '?'}</Text> S:{localPlayer.score ?? 0}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.infoRailRight} pointerEvents="none">
        {notification && (
          <Animated.Text style={[styles.infoNotifText, { opacity: notifFade }]} numberOfLines={3}>
            {notification}
          </Animated.Text>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  outerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    position: 'relative',
  },
  infoRailLeft: {
    position: 'absolute',
    left: 4,
    top: '50%',
    transform: [{ translateY: -40 }],
    alignItems: 'center',
    gap: 4,
    zIndex: 10,
    backgroundColor: 'rgba(10,18,32,0.72)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 8,
    minWidth: 52,
  },
  infoRailRight: {
    position: 'absolute',
    right: 4,
    top: '50%',
    transform: [{ translateY: -24 }],
    alignItems: 'center',
    gap: 4,
    zIndex: 10,
    backgroundColor: 'rgba(10,18,32,0.72)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 8,
    maxWidth: 80,
    minHeight: 36,
  },
  infoPhaseText: {
    color: '#4a9eff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  infoTimerText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
  infoTimerUrgent: {
    color: '#e74c3c',
  },
  infoDetailText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 8,
    fontWeight: '700',
  },
  infoNotifText: {
    color: '#ffd700',
    fontSize: 9,
    fontWeight: '700',
    textAlign: 'center',
  },
  infoDivider: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  feltShadow: {
    position: 'absolute',
    width: 200,
    height: 160,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.25)',
    top: 6,
    left: '50%',
    marginLeft: -100,
  },
  feltRail: {
    width: 190,
    height: 150,
    borderRadius: 22,
    padding: 4,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8,
  },
  feltBevel: {
    flex: 1,
    borderRadius: 18,
    padding: 3,
  },
  feltInner: {
    flex: 1,
    backgroundColor: '#1a6b35',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  feltPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    opacity: 0.08,
  },
  feltLine: {
    position: 'absolute',
    width: '150%',
    height: 1,
    backgroundColor: '#fff',
    top: '30%',
    left: '-25%',
    transform: [{ rotate: '30deg' }],
  },
  feltLine2: {
    top: '50%',
    transform: [{ rotate: '-30deg' }],
  },
  feltLine3: {
    top: '70%',
    transform: [{ rotate: '30deg' }],
  },
  trumpBadge: {
    position: 'absolute',
    top: 6,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: 'center',
  },
  trumpBadgeLabel: {
    color: '#aaa',
    fontSize: 6,
    fontWeight: '800',
    letterSpacing: 1,
  },
  trumpBadgeSymbol: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: -1,
  },
  localDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  localDetailDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  localDetailName: {
    color: '#eee',
    fontSize: 7,
    fontWeight: '800',
    maxWidth: 40,
  },
  localDetailScore: {
    color: '#ccc',
    fontSize: 7,
    fontWeight: '700',
  },
  waitingContainer: {
    alignItems: 'center',
  },
  waitingText: {
    fontSize: 12,
    color: '#5aaa6a',
    letterSpacing: 1,
    fontStyle: 'italic',
    fontWeight: '600',
  },
  trickZone: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  cardPlayed: {
    position: 'absolute',
    width: 60,
    height: 44,
    backgroundColor: '#ffffff',
    borderRadius: 6,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  cardPlayedRed: {
    backgroundColor: '#fff8f8',
  },
  cardRank: {
    fontWeight: '800',
  },
  cardSymbol: {
    fontWeight: '700',
  },
  playerIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 3,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerInitial: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '800',
  },
  winnerRing: {
    position: 'absolute',
    width: 64,
    height: 48,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: '#ffd700',
    marginLeft: -32,
    marginTop: -24,
  },
  trickWinnerBanner: {
    position: 'absolute',
    bottom: 2,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  trickWinnerBannerText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  winnerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  winnerDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  winnerText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
  },
  traceWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  traceTouch: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  traceHeader: {
    position: 'absolute',
    top: 2,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  traceHeaderText: {
    color: '#ffd700',
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  traceHeaderHint: {
    color: '#aaa',
    fontSize: 6,
    fontWeight: '700',
  },
  traceCard: {
    position: 'absolute',
    width: TRACE_W,
    height: TRACE_H,
    backgroundColor: '#ffffff',
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#d0d0d0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
    elevation: 3,
  },
  traceCardRed: {
    backgroundColor: '#fff8f8',
    borderColor: '#f0c0c0',
  },
  traceCardWinner: {
    borderColor: '#ffd700',
    borderWidth: 2,
    shadowColor: '#ffd700',
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 7,
  },
  traceCardRank: {
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 12,
  },
  traceCardSymbol: {
    fontSize: 11,
    lineHeight: 12,
  },
  traceOrderBadge: {
    position: 'absolute',
    top: 1,
    left: 2,
    minWidth: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  traceOrderText: {
    color: '#fff',
    fontSize: 6,
    fontWeight: '900',
  },
  traceWinTag: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    backgroundColor: '#ffd700',
    borderRadius: 3,
    paddingHorizontal: 3,
    paddingVertical: 0.5,
  },
  traceWinText: {
    color: '#1a1a1a',
    fontSize: 6,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  traceDetail: {
    width: '88%',
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingVertical: 5,
    paddingHorizontal: 10,
    gap: 2,
  },
  traceDetailTitle: {
    color: '#ffd700',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 2,
  },
  traceDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  traceDetailRowWinner: {
    backgroundColor: 'rgba(255,215,0,0.16)',
  },
  traceDetailOrder: {
    color: '#8fa3bd',
    fontSize: 9,
    fontWeight: '800',
    width: 14,
  },
  traceDetailDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  traceDetailCardText: {
    flex: 1,
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  traceDetailWonText: {
    color: '#ffd700',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  traceDetailHint: {
    color: '#8fa3bd',
    fontSize: 7,
    textAlign: 'center',
    marginTop: 2,
  },
})
