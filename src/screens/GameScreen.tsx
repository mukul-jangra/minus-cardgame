import React, { useRef, useEffect, useState, useMemo } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  useWindowDimensions,
  Animated,
  ViewStyle,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGameStore } from '../store/gameStore'
import CardView, { CARD_WIDTH, CARD_HEIGHT } from '../components/CardView'
import PlayerHand from '../components/PlayerHand'
import TrickArea from '../components/TrickArea'
import BidPanel from '../components/BidPanel'
import ScoreBoard from '../components/ScoreBoard'
import RoundRecap from '../components/RoundRecap'

import { PLAYER_COLORS, Suit, SUIT_SYMBOLS, SUIT_COLORS, RANK_LABELS, Card, MIN_BID, MIN_FINAL_BID, MAX_TRICKS, AIDifficulty, GameOptions } from '../game/types'
import { getLegalPlays, getCurrentWinner, isCardBetter } from '../game/gameEngine'
import { playTrumpReveal, playTrickWin, playRoundEnd, playChatChirp, cleanupSounds } from '../utils/soundManager'
import { recordGameResult } from '../utils/stats'
import { useOnlineSync, useOnlineActionPublisher } from '../networking/useOnlineSync'
import { useLanSync, lanQuit } from '../networking/useLanSync'
import { closeRoomAndEnd } from '../networking/gameSync'
import { publishAction as publishOnlineAction } from '../networking/gameSync'
import { publishChatMessage, subscribeChatMessages } from '../networking/gameSync'
import { ref, set, onValue, off } from 'firebase/database'
import { db } from '../networking/firebaseConfig'
import { leaveRoom } from '../networking/roomService'
import { useAuthStore } from '../store/authStore'
import { hapticMedium, hapticError, hapticSuccess } from '../utils/haptics'
import Confetti from '../components/Confetti'
import ConnectionBadge from '../components/ConnectionBadge'
import { useReduceMotion } from '../utils/useReduceMotion'
import { usePrefsStore } from '../store/prefsStore'
import { CARD_BACKS, TABLE_THEMES, CardBackId, TableThemeId } from '../theme/customization'

function getPlayerLabel(bid: number | null, tricksWon: number) {
  const bidStr = bid !== null ? `${bid}` : '?'
  return `${tricksWon}/${bidStr}`
}

interface FlyState {
  card: Card
  playerId: number
  startX: number
  startY: number
  endX: number
  endY: number
}

function SeatReactionBubble({ text, senderName, isMe }: { text: string; senderName: string; isMe: boolean }) {
  const pop = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const anim = Animated.sequence([
      Animated.timing(pop, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.delay(1400),
      Animated.timing(pop, { toValue: 0, duration: 320, useNativeDriver: true }),
    ])
    anim.start()
    return () => anim.stop()
  }, [pop])
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.seatReactionBubble,
        {
          opacity: pop,
          transform: [
            { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [14, -8] }) },
            { scale: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.25, 1] }) },
          ],
        },
      ]}
    >
      <Text style={styles.seatReactionEmoji}>{text}</Text>
      {!isMe && <Text style={styles.seatReactionName}>{senderName}</Text>}
    </Animated.View>
  )
}

function TrickCountPop() {
  const pop = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const anim = Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
      Animated.timing(pop, { toValue: 0, duration: 450, delay: 300, useNativeDriver: true }),
    ])
    anim.start()
    return () => anim.stop()
  }, [pop])
  return (
    <Animated.Text
      style={[
        styles.plusOneText,
        {
          opacity: pop.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
          transform: [
            { scale: pop.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.4, 1.35, 1] }) },
            { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [0, -24] }) },
          ],
        },
      ]}
    >
      +1 TRICK
    </Animated.Text>
  )
}

function LastPlayCard({ card }: { card: Card | undefined }) {
  const fade = useRef(new Animated.Value(card ? 0 : 1)).current
  useEffect(() => {
    if (!card) return
    fade.setValue(0)
    Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: true }).start()
  }, [card, fade])
  return (
    <Animated.View style={[styles.lastPlayBox, { opacity: card ? fade : 0.4 }]}>
      <Text style={styles.lastPlayLabel}>LAST</Text>
      {card ? <CardView card={card} size="tiny" /> : <Text style={styles.lastPlayEmpty}>—</Text>}
    </Animated.View>
  )
}

function seatReactionPosition(seat: number, is2Player: boolean): ViewStyle {
  const width = 120
  if (is2Player) {
    if (seat === 1) {
      return { position: 'absolute', top: 8, left: '50%', marginLeft: -width / 2, width, alignItems: 'center', zIndex: 950 }
    }
    return { position: 'absolute', bottom: 130, left: '50%', marginLeft: -width / 2, width, alignItems: 'center', zIndex: 950 }
  }
  switch (seat) {
    case 0:
      return { position: 'absolute', bottom: 130, left: '50%', marginLeft: -width / 2, width, alignItems: 'center', zIndex: 950 }
    case 1:
      return { position: 'absolute', top: '42%', left: 4, width, alignItems: 'center', zIndex: 950 }
    case 2:
      return { position: 'absolute', top: 8, left: '50%', marginLeft: -width / 2, width, alignItems: 'center', zIndex: 950 }
    case 3:
      return { position: 'absolute', top: '42%', right: 4, width, alignItems: 'center', zIndex: 950 }
    default:
      return { position: 'absolute', bottom: 130, left: '50%', marginLeft: -width / 2, width, alignItems: 'center', zIndex: 950 }
  }
}

function ThinkingDots({ color = '#f1c40f' }: { color?: string }) {
  const t = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 900, useNativeDriver: true })
    )
    loop.start()
    return () => loop.stop()
  }, [t])

  const dot = (from: number, to: number) => ({
    opacity: t.interpolate({ inputRange: [from, (from + to) / 2, to], outputRange: [0.25, 1, 0.25], extrapolate: 'clamp' }),
    translateY: t.interpolate({ inputRange: [from, (from + to) / 2, to], outputRange: [0, -3, 0], extrapolate: 'clamp' }),
  })

  return (
    <View style={styles.thinkingDotsRow}>
      {[0, 1, 2].map((i) => {
        const d = dot(i * 0.2, i * 0.2 + 0.4)
        return (
          <Animated.View
            key={i}
            style={[styles.thinkingDot, { backgroundColor: color, opacity: d.opacity, transform: [{ translateY: d.translateY }] }]}
          />
        )
      })}
    </View>
  )
}

function TimerBar({ timeLeft, total, urgent, containerStyle }: { timeLeft: number; total: number; urgent: boolean; containerStyle?: ViewStyle }) {
  const progress = useRef(new Animated.Value(timeLeft / total)).current
  const pulse = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.timing(progress, {
      toValue: timeLeft / total,
      duration: 900,
      useNativeDriver: false,
    }).start()
  }, [timeLeft, total, progress])

  useEffect(() => {
    if (!urgent) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 450, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 0, duration: 450, useNativeDriver: false }),
      ])
    )
    loop.start()
    return () => {
      loop.stop()
      pulse.setValue(0)
    }
  }, [urgent, pulse])

  return (
    <View style={[styles.timerContainer, containerStyle, urgent && styles.timerUrgent]}>
      <Animated.View
        style={[
          styles.timerBar,
          urgent && styles.timerBarUrgent,
          {
            width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            opacity: urgent ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) : 1,
          },
        ]}
      />
      <Text style={styles.timerText}>{timeLeft}s</Text>
    </View>
  )
}

const TRICK_SLOTS = [
  { left: 50, top: 62 },
  { left: 32, top: 35 },
  { left: 50, top: 12 },
  { left: 68, top: 35 },
]

function trickSlotScreenPos(seat: number, box: { x: number; y: number; w: number; h: number }, is2Player: boolean) {
  const slot = is2Player
    ? (seat === 0 ? TRICK_SLOTS[0] : TRICK_SLOTS[2])
    : TRICK_SLOTS[seat] || TRICK_SLOTS[0]
  const feltCX = box.x + box.w / 2
  const feltCY = box.y + box.h / 2
  return {
    x: feltCX + (slot.left / 100) * 180 - 90,
    y: feltCY + (slot.top / 100) * 140 - 70,
  }
}

export default function GameScreen({ navigation, route }: any) {
  const { mode: routeMode, roomCode, playerId: routePlayerId, isHost: routeIsHost } = route?.params ?? {}
  const win = useWindowDimensions()
  const isLandscape = win.width > win.height
  const compact = win.height < 480
  const handOverlap = compact && isLandscape ? -6 : isLandscape ? -10 : -6
  const handBaseW = Math.min(win.width / 8, 64)
  const handCardScale = Math.min(1, (win.width - 24 - 12 * handOverlap) / 13 / handBaseW) || 1
  const [menuOpen, setMenuOpen] = useState(false)
  const { idlePlayerId, idleRemaining } = useOnlineSync(roomCode, routePlayerId, routeIsHost)
  useLanSync(roomCode, routePlayerId, routeIsHost)
  const publishActionOnline = useOnlineActionPublisher()
  const isLan = typeof roomCode === 'string' && roomCode.startsWith('lan-')

  const state = useGameStore()
  const resolvePlay = useGameStore((s) => s.resolvePlay)
  const {
    phase,
    players,
    currentRound,
    completedRounds,
    targetScore,
    handleBid,
    handlePass,
    handleFinalBid,
    handlePlayCard,
    handleRaise,
    nextRound,
    resetGame,
    startGame,
    roundHistory,
    mode,
    playerId,
    isHost,
  } = state

  const pendingPlay = state.pendingPlay

  const animProgress = useRef(new Animated.Value(0)).current
  const [flyState, setFlyState] = useState<FlyState | null>(null)
  const prevPendingRef = useRef<typeof pendingPlay>(null)

  const trumpAnim = useRef(new Animated.Value(0)).current
  const [showTrumpReveal, setShowTrumpReveal] = useState<Suit | null>(null)
  const prevPhaseRef = useRef(phase)

  const [trickWinnerFlash, setTrickWinnerFlash] = useState<number | null>(null)
  const prevTrickCountRef = useRef(0)

  const [trickBox, setTrickBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const handShake = useRef(new Animated.Value(0)).current
  const crownAnim = useRef(new Animated.Value(0)).current
  const [feedbackToast, setFeedbackToast] = useState<{ text: string; color: string } | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onTrickLayout = (e: any) => {
    setTrickBox(e.nativeEvent.layout)
  }

  const triggerHandShake = () => {
    handShake.setValue(0)
    Animated.sequence([
      Animated.timing(handShake, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(handShake, { toValue: -1, duration: 90, useNativeDriver: true }),
      Animated.timing(handShake, { toValue: 0.7, duration: 70, useNativeDriver: true }),
      Animated.timing(handShake, { toValue: -0.5, duration: 70, useNativeDriver: true }),
      Animated.timing(handShake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start()
  }

  const showFeedbackToast = (text: string, color: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setFeedbackToast({ text, color })
    toastTimerRef.current = setTimeout(() => setFeedbackToast(null), 1600)
  }

  const reduceMotion = useReduceMotion()
  const hapticsMuted = usePrefsStore((s) => s.hapticsMuted)
  const toggleHapticsMuted = usePrefsStore((s) => s.toggleHapticsMuted)
  const cardBack = usePrefsStore((s) => s.cardBack)
  const tableTheme = usePrefsStore((s) => s.tableTheme)
  const setCardBack = usePrefsStore((s) => s.setCardBack)
  const setTableTheme = usePrefsStore((s) => s.setTableTheme)

  const [queuedCard, setQueuedCard] = useState<Card | null>(null)
  const queuedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!queuedCard) return
    const cards = currentRound?.currentTrick?.cards ?? []
    const accepted = cards.some(
      (c) => c.playerId === playerId &&
        c.card.suit === queuedCard.suit &&
        c.card.rank === queuedCard.rank
    )
    if (accepted) {
      if (queuedTimerRef.current) clearTimeout(queuedTimerRef.current)
      queuedTimerRef.current = null
      setQueuedCard(null)
      showFeedbackToast('Play accepted ✓', '#2ecc71')
    }
  }, [currentRound?.currentTrick?.cards, queuedCard, playerId])

  useEffect(() => {
    if (!queuedCard) return
    queuedTimerRef.current = setTimeout(() => {
      queuedTimerRef.current = null
      setQueuedCard(null)
    }, 12000)
    return () => {
      if (queuedTimerRef.current) clearTimeout(queuedTimerRef.current)
    }
  }, [queuedCard])

  useEffect(() => {
    if (phase !== 'playing') setQueuedCard(null)
  }, [phase])

  const [plusOneFlash, setPlusOneFlash] = useState<{ seat: number; id: number } | null>(null)
  const [milestoneConfetti, setMilestoneConfetti] = useState<number | null>(null)
  const [activeNotification, setActiveNotification] = useState<string | null>(null)
  const notifTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showNotification = (text: string) => {
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current)
    setActiveNotification(text)
    notifTimerRef.current = setTimeout(() => setActiveNotification(null), 2200)
  }

  useEffect(() => {
    const prev = prevTrickCountRef.current
    const curr = currentRound?.tricks?.length ?? 0
    if (curr > prev && curr > 0) {
      const lastTrick = currentRound!.tricks[curr - 1]
      if (lastTrick?.winnerId != null) {
        const winner = players[lastTrick.winnerId]
        if (winner) {
          const isMe = lastTrick.winnerId === playerId
          showNotification(isMe ? 'You won the trick!' : `${winner.name} won trick ${curr}`)
        }
      }
    }
  }, [currentRound?.tricks?.length])

  useEffect(() => {
    if (currentRound?.trumpSuit !== null && currentRound?.trumpSuit !== undefined) {
      const trumpSelector = players[currentRound.highestBid?.playerId ?? -1]
      if (trumpSelector) {
        const isMe = currentRound.highestBid?.playerId === playerId
        showNotification(isMe ? `You set ${currentRound.trumpSuit}` : `${trumpSelector.name} set ${currentRound.trumpSuit}`)
      }
    }
  }, [currentRound?.trumpSuit])

  useEffect(() => {
    if (phase === 'playing' && currentRound?.currentPlayerId != null && currentRound.currentPlayerId !== playerId) {
      const player = players[currentRound.currentPlayerId]
      if (player) showNotification(`Waiting for ${player.name}...`)
    }
  }, [currentRound?.currentPlayerId, phase])

  useEffect(() => {
    if ((phase === 'bidding' || phase === 'final_bidding') && currentRound?.currentBidderId != null && currentRound.currentBidderId !== playerId) {
      const player = players[currentRound.currentBidderId]
      if (player) showNotification(`Waiting for ${player.name} to bid...`)
    }
  }, [currentRound?.currentBidderId, phase])

  const [bidTimeLeft, setBidTimeLeft] = useState<number | null>(null)
  const bidTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const bidPhaseRef = useRef(phase)
  const bidModeRef = useRef<'bidding' | 'final_bidding' | 'raising' | null>(null)

  const [playTimeLeft, setPlayTimeLeft] = useState<number | null>(null)
  const playTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const playLegalRef = useRef<number[]>([])

  const [roundEndCountdown, setRoundEndCountdown] = useState<number | null>(null)
  const roundEndTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [recapTab, setRecapTab] = useState<'scores' | 'tricks'>('scores')

  const [chatVisible, setChatVisible] = useState(false)
  const [chatToasts, setChatToasts] = useState<{ playerId: number; text: string; kind: 'emoji' | 'phrase'; timestamp: number }[]>([])
  const [seatReactions, setSeatReactions] = useState<{ id: number; playerId: number; text: string }[]>([])
  const seatReactionIdRef = useRef(0)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    if (mode !== 'online' || !roomCode) return
    const unsub = subscribeChatMessages(db, roomCode, (msg) => {
      setChatToasts((prev) => [...prev, msg].slice(-4))
      const timer = setTimeout(() => {
        setChatToasts((prev) => prev.filter((m) => m.timestamp !== msg.timestamp || m.playerId !== msg.playerId))
      }, 5000)
      timersRef.current.push(timer)

      const sprintId = ++seatReactionIdRef.current
      setSeatReactions((prev) => [...prev, { id: sprintId, playerId: msg.playerId, text: msg.text }])
      const seatTimer = setTimeout(() => {
        setSeatReactions((prev) => prev.filter((r) => r.id !== sprintId))
      }, 2200)
      timersRef.current.push(seatTimer)

      if (msg.playerId !== playerId) {
        playChatChirp()
      }
    })
    return () => {
      unsub()
      timersRef.current.forEach((t) => clearTimeout(t))
      timersRef.current = []
    }
  }, [mode, roomCode, playerId])

  const sendChat = (text: string, kind: 'emoji' | 'phrase') => {
    if (mode !== 'online' || !roomCode) return
    publishChatMessage(db, roomCode, { playerId, text, kind }).catch(() => {})
    setChatVisible(false)
  }

  const user = useAuthStore((s) => s.user)

  useEffect(() => {
    if (mode !== 'online' || !roomCode) return
    const refPath = ref(db, `rooms/${roomCode}/options`)
    const unsub = onValue(refPath, (snap) => {
      if (snap.exists()) {
        useGameStore.setState((s) => ({ options: { ...s.options, ...snap.val() } }))
      }
    })
    return () => off(refPath, 'value', unsub)
  }, [mode, roomCode])

  const updateOption = (patch: Partial<GameOptions>) => {
    useGameStore.getState().setOptions(patch)
    if (mode === 'online' && roomCode && isHost) {
      const opts = useGameStore.getState().options
      set(ref(db, `rooms/${roomCode}/options`), opts).catch(() => {})
    }
  }

  const handleStart = () => {
    if (mode === 'online' && roomCode && isHost) {
      const opts = useGameStore.getState().options
      set(ref(db, `rooms/${roomCode}/options`), opts).catch(() => {})
    }
    startGame()
  }

  const runQuit = () => {
    if (isLan) {
      if (roomCode && playerId !== undefined) {
        lanQuit(roomCode, playerId).catch(() => {})
      }
      navigation.goBack()
      return
    }
    if (mode === 'online' && roomCode && user?.uid) {
      leaveRoom(db, roomCode, user.uid).catch(() => {})
    }
    resetGame()
    navigation.goBack()
  }

  const handleQuit = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Leave the current game and return to the menu?')) {
        runQuit()
      }
      return
    }
    Alert.alert('Quit Game?', 'Leave the current game and return to the menu?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Quit', style: 'destructive', onPress: runQuit },
    ])
  }

  const replacePlayerWithAI = useGameStore((s) => s.replacePlayerWithAI)
  const restorePlayerFromAI = useGameStore((s) => s.restorePlayerFromAI)

  const disconnectedPlayers = useMemo(
    () => players.filter((p) => !p.isAI && !p.isConnected && p.id !== playerId),
    [players, playerId]
  )
  const replacedPlayers = useMemo(() => players.filter((p) => !!p.replacedByAI), [players])

  const [replaceCountdown, setReplaceCountdown] = useState<number | null>(null)

  useEffect(() => {
    const active = disconnectedPlayers.length > 0 && (phase === 'bidding' || phase === 'final_bidding' || phase === 'raising' || phase === 'playing')
    if (!active) {
      setReplaceCountdown(null)
      return
    }
    setReplaceCountdown(30)
    const id = setInterval(() => {
      setReplaceCountdown((c) => {
        if (c === null) return null
        if (c <= 1) {
          replacePlayerWithAI(disconnectedPlayers[0].id)
          return null
        }
        return c - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [disconnectedPlayers, phase, replacePlayerWithAI])

  useEffect(() => {
    try {
      if (typeof screen !== 'undefined' && (screen as any).orientation?.lock) {
        (screen as any).orientation.lock('landscape').catch(() => {})
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (pendingPlay && pendingPlay !== prevPendingRef.current) {
      const { card, playerId } = pendingPlay
      if (reduceMotion) {
        prevPendingRef.current = pendingPlay
        resolvePlay()
        return
      }
      const n = players.length
      const relSeat = (p: number) => (n > 0 ? (p - playerId + n) % n : p)
      let endX = win.width / 2
      let endY = win.height / 2 - 10
      if (trickBox) {
        const slot = trickSlotScreenPos(relSeat(playerId), trickBox, n === 2)
        endX = slot.x
        endY = slot.y
      }
      let startX: number, startY: number
      const cardH = CARD_HEIGHT * 0.5
      const is2Player = players.length === 2

      switch (relSeat(playerId)) {
        case 0:
          startX = win.width / 2
          startY = win.height - cardH - 20
          break
        case 1:
          if (is2Player) {
            startX = win.width / 2
            startY = 60
          } else {
            startX = 40 + cardH / 2
            startY = win.height / 2 - 10
          }
          break
        case 2:
          startX = win.width / 2
          startY = 60
          break
        case 3:
          startX = win.width - 40 - cardH / 2
          startY = win.height / 2 - 10
          break
        default:
          startX = win.width / 2
          startY = win.height / 2
      }

      setFlyState({ card, playerId, startX, startY, endX, endY })
      animProgress.setValue(0)
      hapticMedium()

      Animated.timing(animProgress, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }).start(() => {
        resolvePlay()
      })
    }
    prevPendingRef.current = pendingPlay
  }, [pendingPlay, animProgress, resolvePlay, players.length, trickBox, currentRound?.currentTrick?.cards?.length, reduceMotion, win.width, win.height])

  useEffect(() => {
    if (!pendingPlay) {
      setFlyState(null)
    }
  }, [pendingPlay])

  useEffect(() => {
    const prev = prevPhaseRef.current
    prevPhaseRef.current = phase
    if (prev !== 'playing' && phase === 'playing' && currentRound?.trumpSuit) {
      setShowTrumpReveal(currentRound.trumpSuit)
      trumpAnim.setValue(0)
      playTrumpReveal()
      if (reduceMotion) {
        trumpAnim.setValue(1)
      } else {
        Animated.spring(trumpAnim, {
          toValue: 1,
          useNativeDriver: true,
          friction: 5,
          tension: 30,
        }).start()
      }
      const timer = setTimeout(() => setShowTrumpReveal(null), 2000)
      return () => clearTimeout(timer)
    }
  }, [phase, currentRound?.trumpSuit, trumpAnim, reduceMotion])

  useEffect(() => {
    if (!currentRound) return
    const tricks = currentRound.tricks ?? []
    if (tricks.length < prevTrickCountRef.current) {
      prevTrickCountRef.current = tricks.length
    }
    if (tricks.length > prevTrickCountRef.current && tricks.length > 0) {
      const lastTrick = tricks[tricks.length - 1]
      if (lastTrick.winnerId !== null) {
        setTrickWinnerFlash(lastTrick.winnerId)
        crownAnim.setValue(0)
        if (reduceMotion) {
          crownAnim.setValue(1)
        } else {
          Animated.spring(crownAnim, {
            toValue: 1,
            friction: 5,
            tension: 90,
            useNativeDriver: true,
          }).start()
        }
        hapticSuccess()
        playTrickWin()

        const s = useGameStore.getState()
        const winner = s.players[lastTrick.winnerId]
        if (s.players.length > 0) {
          const seat = (lastTrick.winnerId - s.playerId + s.players.length) % s.players.length
          setPlusOneFlash({ seat, id: Date.now() })
        }
        if (winner && winner.tricksWon >= 5) {
          setMilestoneConfetti(Date.now())
        }

        const timer = setTimeout(() => setTrickWinnerFlash(null), 1400)
        const plusTimer = setTimeout(() => setPlusOneFlash(null), 1150)
        const confettiTimer = setTimeout(() => setMilestoneConfetti(null), 3600)
        return () => {
          clearTimeout(timer)
          clearTimeout(plusTimer)
          clearTimeout(confettiTimer)
        }
      }
    }
    prevTrickCountRef.current = tricks.length
  }, [currentRound?.tricks?.length, crownAnim, reduceMotion])

  const isHumanBidTurnDerived = (phase === 'bidding' || phase === 'final_bidding') && currentRound?.currentBidderId === playerId
  const isHumanRaiseTurn = phase === 'raising' && (currentRound?.highestBid?.playerId ?? -1) === playerId
  const isHumanPlayTurn = phase === 'playing' && currentRound?.currentPlayerId === playerId
  const legalPlays = (phase === 'playing' && currentRound) ? getLegalPlays(state as any, playerId) : []

  const isMyTurn = isHumanBidTurnDerived || isHumanRaiseTurn || isHumanPlayTurn
  const currentTrickCards = currentRound?.currentTrick?.cards ?? []
  const currentTrickWinner = phase === 'playing' && currentRound?.currentTrick &&
    currentTrickCards.length > 0 && currentTrickCards.length < players.length
    ? getCurrentWinner(currentTrickCards, currentRound.currentTrick.leadSuit!, currentRound.trumpSuit)
    : null
  const mustBeatNow = !!state.options.mustBeat && phase === 'playing' && !!currentTrickWinner &&
    (players[playerId]?.hand ?? []).some((c, i) =>
      legalPlays.includes(i) &&
      isCardBetter(c, currentTrickWinner!.card, currentRound!.currentTrick!.leadSuit!, currentRound!.trumpSuit)
    )
  const yourTurnPulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!isMyTurn) {
      yourTurnPulse.stopAnimation()
      yourTurnPulse.setValue(0)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(yourTurnPulse, { toValue: 1, duration: 850, useNativeDriver: false }),
        Animated.timing(yourTurnPulse, { toValue: 0, duration: 850, useNativeDriver: false }),
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [isMyTurn, yourTurnPulse])

  const handleBidTimeout = useRef(() => {})
  handleBidTimeout.current = () => {
    const mode = bidModeRef.current
    if (mode === 'bidding') handlePass()
    else if (mode === 'final_bidding') {
      const s = useGameStore.getState()
      const trumpSelectorId = s.currentRound?.highestBid?.playerId
      const isTrumpSelector = trumpSelectorId === s.playerId
      handleFinalBid(isTrumpSelector ? MIN_BID : MIN_FINAL_BID)
    }
  }

  useEffect(() => {
    if (bidTimerRef.current) {
      clearInterval(bidTimerRef.current)
      bidTimerRef.current = null
    }

    if (isHumanBidTurnDerived) {
      bidModeRef.current = phase === 'final_bidding' ? 'final_bidding' : 'bidding'
    } else if (isHumanRaiseTurn) {
      bidModeRef.current = 'raising'
    } else {
      bidModeRef.current = null
    }

    if ((isHumanBidTurnDerived || isHumanRaiseTurn) && !(mode === 'online' && !isHost)) {
      setBidTimeLeft(15)
      bidTimerRef.current = setInterval(() => {
        setBidTimeLeft((prev) => {
          if (prev === null || prev <= 1) {
            if (bidTimerRef.current) clearInterval(bidTimerRef.current)
            bidTimerRef.current = null
            handleBidTimeout.current()
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } else {
      setBidTimeLeft(null)
    }
    return () => {
      if (bidTimerRef.current) {
        clearInterval(bidTimerRef.current)
        bidTimerRef.current = null
      }
    }
  }, [phase, isHumanBidTurnDerived, isHumanRaiseTurn])

  useEffect(() => {
    if (phase === 'round_end' && !(mode === 'online' && !isHost)) {
      playRoundEnd()
    }
    return () => { cleanupSounds() }
  }, [phase])

  useEffect(() => {
    if (phase === 'game_over' && state.gameId) {
      if (mode === 'online' && !isHost) return
      const localPlayerScore = players[playerId]?.score ?? 0
      const winner = players.reduce((best, p) => (p.score > best.score ? p : best))
      const won = winner.id === playerId
      recordGameResult(state.gameId, won, localPlayerScore, completedRounds).catch(() => {})
    }
  }, [phase, state.gameId])

  useEffect(() => {
    if (playTimerRef.current) {
      clearInterval(playTimerRef.current)
      playTimerRef.current = null
    }
    playLegalRef.current = legalPlays
    if (phase === 'playing' && isHumanPlayTurn && !(mode === 'online' && !isHost)) {
      setPlayTimeLeft(15)
      playTimerRef.current = setInterval(() => {
        setPlayTimeLeft((prev) => {
          if (prev === null || prev <= 1) {
            if (playTimerRef.current) clearInterval(playTimerRef.current)
            playTimerRef.current = null
            const legal = playLegalRef.current
            if (legal.length > 0) {
              handlePlayCard(legal[legal.length - 1])
            }
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } else {
      setPlayTimeLeft(null)
    }
    return () => {
      if (playTimerRef.current) {
        clearInterval(playTimerRef.current)
        playTimerRef.current = null
      }
    }
  }, [phase, isHumanPlayTurn, currentRound?.tricks?.length])

  useEffect(() => {
    if (roundEndTimerRef.current) {
      clearInterval(roundEndTimerRef.current)
      roundEndTimerRef.current = null
    }
    if (phase === 'round_end' && !(mode === 'online' && !isHost)) {
      setRoundEndCountdown(10)
      roundEndTimerRef.current = setInterval(() => {
        setRoundEndCountdown((prev) => {
          if (prev === null || prev <= 1) {
            if (roundEndTimerRef.current) {
              clearInterval(roundEndTimerRef.current)
              roundEndTimerRef.current = null
            }
            nextRound()
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } else {
      setRoundEndCountdown(null)
    }
    return () => {
      if (roundEndTimerRef.current) {
        clearInterval(roundEndTimerRef.current)
        roundEndTimerRef.current = null
      }
    }
  }, [phase])

  const bidHistoryItems = useMemo(() => {
    if (!currentRound) return []
    const bids = currentRound.bids ?? []
    const passedPlayers = currentRound.passedPlayers ?? []
    const bidMap = new Map(bids.map((b) => [b.playerId, b]))
    const passedSet = new Set(passedPlayers)
    return players.map((_, i) => {
      if (bidMap.has(i)) {
        const b = bidMap.get(i)!
        return { playerId: i, label: `${b.amount}${SUIT_SYMBOLS[b.trumpSuit!] || ''}`, type: 'bid' as const }
      }
      if (passedSet.has(i)) return { playerId: i, label: 'PASS', type: 'pass' as const }
      return { playerId: i, label: '—', type: 'waiting' as const }
    })
  }, [currentRound?.bids, currentRound?.passedPlayers])

  const activeId = phase === 'bidding' || phase === 'final_bidding'
    ? currentRound?.currentBidderId ?? -1
    : phase === 'raising'
      ? currentRound?.highestBid?.playerId ?? -1
      : phase === 'playing'
        ? currentRound?.currentPlayerId ?? -1
        : -1

  const lastPlayByPlayer = useMemo(() => {
    const map = new Map<number, Card>()
    const roundNow = currentRound
    const cur = roundNow?.currentTrick?.cards ?? []
    const completed = roundNow?.tricks ?? []
    const last = completed.length > 0 ? completed[completed.length - 1] : null
    const lastCards = last?.cards ?? []
    ;[...cur, ...lastCards].forEach(({ playerId: pid, card }) => map.set(pid, card))
    return map
  }, [currentRound?.currentTrick?.cards, currentRound?.tricks])

  if (phase === 'waiting' && !currentRound) {
    if (mode === 'online' && !isHost) {
      return (
        <SafeAreaView style={[styles.container, { backgroundColor: TABLE_THEMES[tableTheme]!.screenBg }]}>
          <StatusBar barStyle="light-content" />
          <View style={styles.center}>
            <Text style={styles.gameTitle}>MINUS CARD</Text>
            <Text style={styles.waitingHost}>Waiting for host to start the game...</Text>
            <View style={styles.readOnlyOptions}>
              <Text style={styles.readOnlyTitle}>ROOM OPTIONS</Text>
              <Text style={styles.readOnlyRow}>Must Beat: <Text style={{ color: '#ffd700' }}>{state.options.mustBeat ? 'ON' : 'OFF'}</Text></Text>
              <Text style={styles.readOnlyRow}>Bid with Suit: <Text style={{ color: '#ffd700' }}>{state.options.bidWithSuit ? 'ON' : 'OFF'}</Text></Text>
              <Text style={styles.readOnlyRow}>Max Rounds: <Text style={{ color: '#ffd700' }}>{state.options.maxRounds === 0 ? '∞' : `${state.options.maxRounds}`}</Text></Text>
              <Text style={styles.readOnlyRow}>AI Difficulty: <Text style={{ color: '#ffd700' }}>{state.options.aiDifficulty.charAt(0).toUpperCase() + state.options.aiDifficulty.slice(1)}</Text></Text>
            </View>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Text style={styles.backButtonText}>Leave</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      )
    }
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: TABLE_THEMES[tableTheme]!.screenBg }]}>
        <StatusBar barStyle="light-content" />
        <View style={styles.waitingLayout}>
          <View style={[styles.setupShell, compact && styles.setupShellCompact]}>
            <View style={styles.setupHeader}>
              <Text style={[styles.gameTitle, compact && styles.gameTitleCompact]}>MINUS CARD</Text>
              <View style={styles.setupMetaPill}>
                <Text style={styles.setupMetaText}>{players.length} PLAYERS</Text>
              </View>
            </View>

            <View style={[styles.waitingBody, compact && styles.waitingBodyCompact]}>
              <View style={[styles.setupPanel, styles.playersSetupPanel]}>
                <Text style={styles.setupPanelTitle}>PLAYERS</Text>
                <View style={styles.waitingLeft}>
                  {players.map((p, i) => (
                    <View key={p.id} style={[styles.playerSetup, compact && styles.playerSetupCompact]}>
                      <View style={[styles.playerAvatar, compact && styles.playerAvatarCompact, { backgroundColor: PLAYER_COLORS[i] }]}>
                        <Text style={styles.playerAvatarText}>{p.name[0]}</Text>
                      </View>
                      <Text style={[styles.playerSetupName, compact && styles.playerSetupNameCompact]} numberOfLines={1}>{p.name}</Text>
                      {p.isAI && <Text style={styles.aiTag}>AI</Text>}
                    </View>
                  ))}
                </View>
              </View>

              <View style={[styles.setupPanel, styles.settingsSetupPanel]}>
                <Text style={styles.setupPanelTitle}>SETTINGS</Text>
                <View style={[styles.optionsSection, compact && styles.optionsSectionCompact]}>
                  <View style={styles.optionRow}>
                    <Text style={styles.optionLabel}>Must Beat</Text>
                    <TouchableOpacity
                      style={[styles.optionToggle, state.options.mustBeat && styles.optionToggleOn]}
                      onPress={() => updateOption({ mustBeat: !state.options.mustBeat })}
                    >
                      <Text style={styles.optionToggleText}>
                        {state.options.mustBeat ? 'ON' : 'OFF'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={[styles.optionDesc, compact && styles.optionDescCompact]}>
                    Follow the led suit when possible. If you can beat the current
                    winner in that suit, you must.
                  </Text>

                  <View style={styles.optionRow}>
                    <Text style={styles.optionLabel}>Bid with Suit</Text>
                    <TouchableOpacity
                      style={[styles.optionToggle, state.options.bidWithSuit && styles.optionToggleOn]}
                      onPress={() => updateOption({ bidWithSuit: !state.options.bidWithSuit })}
                    >
                      <Text style={styles.optionToggleText}>
                        {state.options.bidWithSuit ? 'ON' : 'OFF'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={[styles.optionDesc, compact && styles.optionDescCompact]}>
                    Choose trump suit during bidding
                  </Text>

                  <View style={styles.optionRow}>
                    <Text style={styles.optionLabel}>AI Difficulty</Text>
                    <View style={styles.maxRoundsRow}>
                      {(['easy', 'medium', 'hard'] as const).map((d) => (
                        <TouchableOpacity
                          key={d}
                          style={[styles.roundOption, state.options.aiDifficulty === d && styles.roundOptionSel]}
                          onPress={() => updateOption({ aiDifficulty: d })}
                        >
                          <Text style={[styles.roundOptionText, state.options.aiDifficulty === d && styles.roundOptionTextSel]}>
                            {d.charAt(0).toUpperCase() + d.slice(1)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <Text style={[styles.optionDesc, compact && styles.optionDescCompact]}>
                    {state.options.aiDifficulty === 'easy' ? 'AI makes random plays' : state.options.aiDifficulty === 'hard' ? 'AI plays strategically' : 'AI plays normally'}
                  </Text>

                  <View style={styles.optionRow}>
                    <Text style={styles.optionLabel}>Max Rounds</Text>
                    <View style={styles.maxRoundsRow}>
                      {[0, 4, 8, 12].map((n) => (
                        <TouchableOpacity
                          key={n}
                          style={[styles.roundOption, state.options.maxRounds === n && styles.roundOptionSel]}
                          onPress={() => updateOption({ maxRounds: n })}
                        >
                          <Text style={[styles.roundOptionText, state.options.maxRounds === n && styles.roundOptionTextSel]}>
                            {n === 0 ? '∞' : `${n}`}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <Text style={[styles.optionDesc, compact && styles.optionDescCompact]}>
                    {state.options.maxRounds === 0 ? 'Play until target score' : `Stop after ${state.options.maxRounds} rounds`}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.setupActions, compact && styles.setupActionsCompact]}>
              <TouchableOpacity style={[styles.startButton, compact && styles.startButtonCompact]} onPress={handleStart} activeOpacity={0.8}>
                <Text style={[styles.startButtonText, compact && styles.startButtonTextCompact]}>{mode === 'online' ? 'START GAME' : 'START GAME'}</Text>
              </TouchableOpacity>
              <View style={styles.secondaryActions}>
                {mode !== 'online' && (
                  <TouchableOpacity style={styles.resetButton} onPress={resetGame}>
                    <Text style={styles.resetButtonText}>Reset</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
                  <Text style={styles.backButtonText}>Back</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </SafeAreaView>
    )
  }

  if (phase === 'game_over') {
    const winner = players.reduce((best, p) => (p.score > best.score ? p : best))
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: TABLE_THEMES[tableTheme]!.screenBg }]}>
        <StatusBar barStyle="light-content" />
        {!reduceMotion && <Confetti />}
        <View style={styles.center}>
          <Text style={styles.gameOverTitle}>GAME OVER</Text>
          <View style={[styles.winnerAvatar, { backgroundColor: PLAYER_COLORS[winner.id] }]}>
            <Text style={styles.winnerAvatarText}>{winner.name[0]}</Text>
          </View>
          <Text style={styles.winnerText}>
            {winner.name} wins with {winner.score} points!
          </Text>
          <View style={styles.finalScores}>
            {[...players].sort((a, b) => b.score - a.score).map((p, rank) => (
              <View key={p.id} style={styles.finalScoreRow}>
                <View style={[styles.finalScoreDot, { backgroundColor: PLAYER_COLORS[p.id] }]} />
                <Text style={styles.finalScoreName}>
                  {rank === 0 ? '🥇 ' : rank === 1 ? '🥈 ' : rank === 2 ? '🥉 ' : ''}{p.name}
                </Text>
                <Text style={[styles.finalScoreValue, { color: p.id === winner.id ? '#ffd700' : '#fff' }]}>
                  {p.score}
                </Text>
              </View>
            ))}
          </View>
          {mode === 'online' && !isHost ? (
            <Text style={styles.waitingHost}>Waiting for host to start next game...</Text>
          ) : (
            <TouchableOpacity style={styles.startButton} onPress={nextRound} activeOpacity={0.8}>
              <Text style={styles.startButtonText}>PLAY AGAIN</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.settingsButton}
            onPress={() => { resetGame(); navigation.goBack() }}
          >
            <Text style={styles.settingsButtonText}>Change Settings</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.backButton} onPress={() => { resetGame(); navigation.goBack() }}>
            <Text style={styles.backButtonText}>Main Menu</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  const localPlayer = players[playerId]
  const round = currentRound

  const isBiddingPhase = phase === 'bidding' || phase === 'final_bidding' || phase === 'raising'

  const isAIBidThinking = !!round && phase !== 'raising' && isBiddingPhase && round.currentBidderId !== playerId && !pendingPlay && !(mode === 'online' && !isHost)
  const isAIRaiseThinking = !!round && phase === 'raising' && (round.highestBid?.playerId ?? -1) !== playerId && !pendingPlay && !(mode === 'online' && !isHost)
  const isAIPlayThinking = !!round && phase === 'playing' && round.currentPlayerId !== playerId && !pendingPlay && !(mode === 'online' && !isHost)
  const thinkingPlayerId = isAIRaiseThinking
    ? round.highestBid?.playerId ?? -1
    : isAIBidThinking
      ? round.currentBidderId
      : isAIPlayThinking
        ? round.currentPlayerId
        : -1
  const isHumanBidTurn = phase === 'bidding' && round?.currentBidderId === playerId
  const isHumanFinalBidTurn = phase === 'final_bidding' && round?.currentBidderId === playerId
  const trumpSelectorId = currentRound?.highestBid?.playerId
  const isPlayerTrumpSelector = trumpSelectorId === playerId
  const minBid = phase === 'final_bidding'
    ? (isPlayerTrumpSelector ? Math.max(MIN_BID, currentRound?.highestBid?.amount ?? MIN_BID) : MIN_FINAL_BID)
    : Math.max(MIN_BID, (currentRound?.highestBid?.amount ?? MIN_BID - 1) + 1)

  const phaseLabel =
    ({
      drawing: 'DEALING',
      dealing_initial: 'DEALING',
      bidding: 'BIDDING',
      final_bidding: 'FINAL BID',
      raising: 'DECIDING',
      playing: 'PLAYING',
      round_end: 'ROUND OVER',
      game_over: 'GAME OVER',
      waiting: 'READY',
    } as Record<string, string>)[phase] ?? 'PLAYING'
  const tricksLeft = phase === 'playing' || phase === 'drawing'
    ? Math.max(0, MAX_TRICKS - (currentRound?.tricks?.length ?? 0))
    : null
  const maxRoundsText = (state.options.maxRounds ?? 0) > 0 ? `/${state.options.maxRounds}` : ''
  const syncingNow = mode === 'online' && !isHost && (queuedCard !== null || pendingPlay !== null)
  const turnTimeLeft = bidTimeLeft ?? playTimeLeft

  const safePlayers = players ?? []
  const numSeats = safePlayers.length
  const relSeat = (p: number) => (numSeats > 0 ? (p - playerId + numSeats) % numSeats : p)
  const is2Player = numSeats === 2
  const opponentId = is2Player ? safePlayers.find((p) => p.id !== playerId)?.id ?? (playerId === 0 ? 1 : 0) : -1
  const pLeft = numSeats >= 3 ? safePlayers[(playerId + 1) % numSeats] : undefined
  const pTop = numSeats >= 3 ? safePlayers[(playerId + 2) % numSeats] : undefined
  const pRight = numSeats === 4 ? safePlayers[(playerId + 3) % numSeats] : undefined
  const leftId = pLeft?.id ?? -1
  const topId = pTop?.id ?? -1
  const rightId = pRight?.id ?? -1

  const completedTricks = round?.tricks ?? []
  const lastTrick = completedTricks.length > 0 ? completedTricks[completedTricks.length - 1] : null
  const lastTrickWinnerId = lastTrick?.winnerId ?? null

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: TABLE_THEMES[tableTheme]!.screenBg }]}>
      <StatusBar barStyle="light-content" />

      <View style={styles.midArea}>
        <View style={styles.tablePattern} pointerEvents="none">
          <View style={styles.tablePatternLine} />
          <View style={[styles.tablePatternLine, styles.tablePatternLine2]} />
          <View style={[styles.tablePatternLine, styles.tablePatternLine3]} />
        </View>
        <View style={styles.tableVignette} pointerEvents="none" />
        <View style={styles.tableArea}>
          <View style={styles.tableRow}>
            {is2Player ? (
              <View style={styles.centerColumn}>
                <Animated.View style={[styles.twoplayerTopRow]}>
                  <View style={[styles.playerAvatarSmall, { backgroundColor: PLAYER_COLORS[opponentId] }, activeId === opponentId && styles.playerAvatarGlow]}>
                    <Text style={styles.playerAvatarSmallText}>{((safePlayers[opponentId]?.name ?? 'P'))[0]}</Text>
                  </View>
                  <Text style={styles.p2ScoreText}>
                    {safePlayers[opponentId]?.name ?? 'Opponent'} <Text style={{ color: '#ffd700' }}>{safePlayers[opponentId]?.tricksWon ?? 0}/{safePlayers[opponentId]?.bid ?? '?'}</Text>  S:{safePlayers[opponentId]?.score ?? 0}
                  </Text>
                  {safePlayers[opponentId] && !safePlayers[opponentId].isAI && safePlayers[opponentId].isConnected !== false && <View style={styles.onlineDot} />}
                  {thinkingPlayerId === opponentId && <ThinkingDots />}
                  {safePlayers[opponentId] && !safePlayers[opponentId].isAI && !safePlayers[opponentId].isConnected && <Text style={styles.offlineChip}>OFFLINE</Text>}
                  {activeId === opponentId && <View style={styles.turnBadgeInline}><Text style={styles.turnBadgeTextSm}>TURN</Text></View>}
                  <LastPlayCard card={lastPlayByPlayer.get(opponentId)} />
                </Animated.View>
                <View style={styles.trickContainer}>
                    {phase === 'playing' && (
                      <TrickArea currentTrick={round?.currentTrick ?? null} trumpSuit={round?.trumpSuit ?? null} lastWinnerId={lastTrickWinnerId} localPlayerId={playerId} playerCount={numSeats} lastTrick={lastTrick} turnSeconds={turnTimeLeft} turnUrgent={turnTimeLeft !== null && turnTimeLeft <= 5} phaseLabel={phaseLabel} notification={activeNotification} tricksLeft={tricksLeft} roundLabel={`Rd ${completedRounds + 1}${maxRoundsText}`} />
                    )}
                  </View>
                </View>
            ) : (
              <>
                <Animated.View style={[styles.sidePlayer]}>
                  <View style={[styles.playerAvatarSmall, { backgroundColor: PLAYER_COLORS[leftId] }, activeId === leftId && styles.playerAvatarGlow]}>
                    <Text style={styles.playerAvatarSmallText}>{((pLeft?.name ?? 'P'))[0]}</Text>
                  </View>
                  <Text style={[styles.sidePlayerName, { color: PLAYER_COLORS[leftId] }]} numberOfLines={1}>
                    {pLeft?.name ?? `Player ${leftId + 1}`}
                  </Text>
                  {!pLeft?.isAI && pLeft?.isConnected !== false && <View style={styles.onlineDot} />}
                  {thinkingPlayerId === leftId && <ThinkingDots />}
                  {!pLeft?.isAI && pLeft?.isConnected === false && <Text style={styles.offlineChip}>OFFLINE</Text>}
                  {activeId === leftId && <View style={styles.turnBadge}><Text style={styles.turnBadgeText}>TURN</Text></View>}
                  <Text style={styles.sidePlayerScore}>{pLeft?.tricksWon ?? 0}/{pLeft?.bid ?? '?'}</Text>
                  <Text style={styles.sidePlayerScoreTotal}>S:{pLeft?.score ?? 0}</Text>
                  <LastPlayCard card={lastPlayByPlayer.get(leftId)} />
                </Animated.View>
                <View style={styles.centerColumn}>
                  <Animated.View style={[styles.p2ScoreRow]}>
                    <View style={[styles.playerAvatarSmall, { backgroundColor: PLAYER_COLORS[topId] }, activeId === topId && styles.playerAvatarGlow]}>
                      <Text style={styles.playerAvatarSmallText}>{(pTop?.name ?? 'P')[0]}</Text>
                    </View>
                    <Text style={styles.p2ScoreText}>
                      {pTop?.name ?? `Player ${topId + 1}`} <Text style={{ color: '#ffd700' }}>{pTop?.tricksWon ?? 0}/{pTop?.bid ?? '?'}</Text>  S:{pTop?.score ?? 0}
                    </Text>
                    {pTop && !pTop.isAI && pTop.isConnected !== false && <View style={styles.onlineDot} />}
                    {thinkingPlayerId === topId && <ThinkingDots />}
                    {pTop && !pTop.isAI && !pTop.isConnected && <Text style={styles.offlineChip}>OFFLINE</Text>}
                    {activeId === topId && <View style={styles.turnBadgeInline}><Text style={styles.turnBadgeTextSm}>TURN</Text></View>}
                    <LastPlayCard card={lastPlayByPlayer.get(topId)} />
                  </Animated.View>
                  <View style={styles.trickContainer}>
                    {phase === 'playing' && (
                      <View style={styles.trickMeasure} onLayout={onTrickLayout}>
                        <TrickArea currentTrick={round?.currentTrick ?? null} trumpSuit={round?.trumpSuit ?? null} lastWinnerId={lastTrickWinnerId} localPlayerId={playerId} playerCount={numSeats} lastTrick={lastTrick} turnSeconds={turnTimeLeft} turnUrgent={turnTimeLeft !== null && turnTimeLeft <= 5} phaseLabel={phaseLabel} notification={activeNotification} tricksLeft={tricksLeft} roundLabel={`Rd ${completedRounds + 1}${maxRoundsText}`} />
                      </View>
                    )}
                  </View>
                </View>
                {pRight && (
                <Animated.View style={[styles.sidePlayer]}>
                  <View style={[styles.playerAvatarSmall, { backgroundColor: PLAYER_COLORS[rightId] }, activeId === rightId && styles.playerAvatarGlow]}>
                    <Text style={styles.playerAvatarSmallText}>{(pRight?.name ?? 'P')[0]}</Text>
                  </View>
                  <Text style={[styles.sidePlayerName, { color: PLAYER_COLORS[rightId] }]} numberOfLines={1}>
                    {pRight?.name ?? `Player ${rightId + 1}`}
                  </Text>
                  {!pRight?.isAI && pRight?.isConnected !== false && <View style={styles.onlineDot} />}
                  {thinkingPlayerId === rightId && <ThinkingDots />}
                  {!pRight?.isAI && pRight?.isConnected === false && <Text style={styles.offlineChip}>OFFLINE</Text>}
                  {activeId === rightId && <View style={styles.turnBadge}><Text style={styles.turnBadgeText}>TURN</Text></View>}
                  <Text style={styles.sidePlayerScore}>{pRight?.tricksWon ?? 0}/{pRight?.bid ?? '?'}</Text>
                  <Text style={styles.sidePlayerScoreTotal}>S:{pRight?.score ?? 0}</Text>
                  <LastPlayCard card={lastPlayByPlayer.get(rightId)} />
                </Animated.View>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      <View style={styles.bottomBar}>
        {phase === 'drawing' && (
          <View style={styles.drawMsg}>
            <Text style={styles.drawMsgText}>Dealing cards...</Text>
          </View>
        )}

        {phase !== 'drawing' && (
          <View>
            <View style={styles.roundInfoRow}>
              <View style={styles.hudRow}>
                {syncingNow && (
                  <View style={styles.syncPill}>
                    <ActivityIndicator size="small" color="#f1c40f" />
                    <Text style={styles.syncPillText}>Syncing…</Text>
                  </View>
                )}
              </View>
            </View>
            {isMyTurn && (
              <Animated.View
                accessibilityRole="text"
                accessibilityLiveRegion="polite"
                style={[
                  styles.yourTurnBar,
                  { opacity: yourTurnPulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) },
                ]}
              >
                <Text style={styles.yourTurnText}>◄ YOUR TURN ►</Text>
              </Animated.View>
            )}
            <Animated.View
              style={{
                transform: [
                  {
                    translateX: handShake.interpolate({
                      inputRange: [-1, 1],
                      outputRange: [-9, 9],
                    }),
                  },
                ],
              }}
            >
              <PlayerHand
                cards={localPlayer.hand}
                playerId={playerId}
                isCurrentPlayer={phase === 'playing' && isHumanPlayTurn}
                legalPlays={legalPlays}
                onPlayCard={(cardIndex) => {
                  if (legalPlays.length > 0 && !legalPlays.includes(cardIndex)) {
                    showFeedbackToast(mustBeatNow ? 'MUST BEAT!' : 'Must follow suit', '#e74c3c')
                    triggerHandShake()
                    hapticError()
                    return
                  }
                  hapticMedium()
                  if (mode === 'online' && !isHost) {
                    const card = localPlayer.hand[cardIndex]
                    if (card) {
                      setQueuedCard(card)
                      showFeedbackToast('Play queued — waiting for host…', '#f1c40f')
                    }
                    publishActionOnline('playCard', { cardIndex })
                  } else {
                    handlePlayCard(cardIndex)
                  }
                }}
                pendingPlayCard={pendingPlay?.card ?? queuedCard ?? null}
                cardOverlap={handOverlap}
                cardScale={handCardScale}
              />
            </Animated.View>

            {(phase === 'bidding' || phase === 'final_bidding') && (isHumanBidTurn || isHumanFinalBidTurn) && (
              <View style={styles.bidBelowHand}>
                {bidHistoryItems.length > 0 && (
                  <View style={styles.bidHistoryRow}>
                    {bidHistoryItems.map((item) => (
                      <View key={item.playerId} style={styles.bidHistoryItem}>
                        <View style={[styles.bidHistoryDot, { backgroundColor: PLAYER_COLORS[item.playerId] }]} />
                        <Text style={[styles.bidHistoryLabel, item.type === 'pass' && styles.bidHistoryPass, item.type === 'waiting' && styles.bidHistoryWaiting]}>
                          {item.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </View>

      {((phase === 'bidding' || phase === 'final_bidding') && (isHumanBidTurn || isHumanFinalBidTurn)) && (
        <View style={styles.bidOverlay}>
          <View style={styles.bidOverlayScrim} />
          <View style={styles.bidOverlayContent}>
            {isHumanFinalBidTurn && round?.trumpSuit !== null && round?.trumpSuit !== undefined && (
              <View style={styles.finalBidTrumpIndicator}>
                <Text style={styles.finalBidTrumpLabel}>TRUMP</Text>
                <Text style={[styles.finalBidTrumpSymbol, { color: SUIT_COLORS[round.trumpSuit] }]}>
                  {SUIT_SYMBOLS[round.trumpSuit]}
                </Text>
                <Text style={[styles.finalBidTrumpName, { color: SUIT_COLORS[round.trumpSuit] }]}>
                  {round.trumpSuit.charAt(0).toUpperCase() + round.trumpSuit.slice(1)}
                </Text>
              </View>
            )}
            {isHumanBidTurn ? (
              <BidPanel
                key="initial-bid"
                minBid={minBid}
                onBid={(a, s) => {
                  if (mode === 'online' && !isHost) {
                    publishActionOnline('bid', { amount: a, trumpSuit: s })
                  } else {
                    handleBid(a, s)
                  }
                }}
                onPass={() => {
                  if (mode === 'online' && !isHost) {
                    publishActionOnline('pass')
                  } else {
                    handlePass()
                  }
                }}
                showSuit={state.options.bidWithSuit}
              />
            ) : (
              <BidPanel
                key="final-bid"
                minBid={minBid}
                onBid={(a) => {
                  if (mode === 'online' && !isHost) {
                    publishActionOnline('finalBid', { amount: a })
                  } else {
                    handleFinalBid(a)
                  }
                }}
                onPass={() => {}}
                finalBid
              />
            )}
          </View>
        </View>
      )}

      {phase === 'raising' && (currentRound?.highestBid?.playerId ?? -1) === playerId && (
        <View style={styles.bidOverlay}>
          <View style={styles.bidOverlayScrim} />
          <View style={styles.bidOverlayContent}>
            <RaisePanel
              currentBid={currentRound?.highestBid?.amount ?? MIN_BID}
              winnerId={currentRound?.highestBid?.playerId ?? -1}
              onRaise={(raiseBy) => {
                if (mode === 'online' && !isHost) {
                  publishActionOnline('raise', { raiseBy })
                } else {
                  handleRaise(raiseBy)
                }
              }}
            />
          </View>
        </View>
      )}

      {seatReactions.length > 0 && (
        <View style={styles.seatReactionsLayer} pointerEvents="none">
          {players
            .map((_, pid) => ({ pid, msgs: seatReactions.filter((r) => r.playerId === pid) }))
            .filter((g) => g.msgs.length > 0)
            .map((g) => (
              <View key={g.pid} style={seatReactionPosition(relSeat(g.pid), is2Player)}>
                {g.msgs.map((r) => (
                  <SeatReactionBubble
                    key={r.id}
                    text={r.text}
                    senderName={players[r.playerId]?.name?.split(' ')[0] ?? 'P'}
                    isMe={r.playerId === playerId}
                  />
                ))}
              </View>
            ))}
        </View>
      )}

      {trickWinnerFlash !== null && (
        <View
          style={[styles.crownOverlay, seatReactionPosition(relSeat(trickWinnerFlash), is2Player)]}
          pointerEvents="none"
        >
          <Animated.Text
            style={[
              styles.crownEmoji,
              {
                transform: [
                  { scale: crownAnim.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) },
                  { translateY: crownAnim.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
                ],
                opacity: crownAnim,
              },
            ]}
          >
            👑
          </Animated.Text>
        </View>
      )}

      {milestoneConfetti !== null && !reduceMotion && <Confetti count={40} duration={2600} />}

      {plusOneFlash && (
        <View
          style={[styles.plusOneOverlay, seatReactionPosition(plusOneFlash.seat, is2Player)]}
          pointerEvents="none"
        >
          <TrickCountPop key={plusOneFlash.id} />
        </View>
      )}

      {feedbackToast && (
        <View style={styles.feedbackToast} pointerEvents="none">
          <Text style={[styles.feedbackToastText, { color: feedbackToast.color }]}>
            {feedbackToast.text}
          </Text>
        </View>
      )}

      {phase === 'round_end' && (
        <View style={styles.roundEndOverlay}>
          <View style={styles.roundEndCard}>
            <Text style={styles.roundEndTitle}>ROUND {completedRounds} — SCORES</Text>

            <View style={styles.recapTabs}>
              <TouchableOpacity
                style={[styles.recapTab, recapTab === 'scores' && styles.recapTabActive]}
                onPress={() => setRecapTab('scores')}
              >
                <Text style={[styles.recapTabText, recapTab === 'scores' && styles.recapTabTextActive]}>SCORES</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.recapTab, recapTab === 'tricks' && styles.recapTabActive]}
                onPress={() => setRecapTab('tricks')}
              >
                <Text style={[styles.recapTabText, recapTab === 'tricks' && styles.recapTabTextActive]}>TRICK-BY-TRICK</Text>
              </TouchableOpacity>
            </View>

            {recapTab === 'scores' ? (
              <ScoreBoard players={players} completedRounds={completedRounds} targetScore={targetScore} />
            ) : (
              <RoundRecap
                roundResult={roundHistory[roundHistory.length - 1]}
                players={players}
              />
            )}

            {mode === 'online' && !isHost ? (
              <Text style={styles.waitingHost}>Waiting for host to continue...</Text>
            ) : (
              <TouchableOpacity style={styles.continueBtn} onPress={nextRound} activeOpacity={0.8}>
                <Text style={styles.continueBtnText}>
                  CONTINUE {roundEndCountdown !== null ? `(${roundEndCountdown}s)` : ''}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {isHost && idlePlayerId !== null && idleRemaining !== null && idleRemaining > 0 && (
        <View style={[styles.disconnectBanner, styles.idleBanner]}>
          <Text style={styles.disconnectText}>
            ⏳ {players[idlePlayerId]?.name ?? 'Player'} hasn't acted — auto-AI in {idleRemaining}s
          </Text>
        </View>
      )}

      {replacedPlayers.length > 0 && (
        <View style={[styles.disconnectBanner, styles.aiControlBanner]}>
          <Text style={styles.disconnectText}>
            🤖 {replacedPlayers.map((p) => p.name).join(', ')} playing via AI
          </Text>
          {isHost && (
            <TouchableOpacity
              style={[styles.replaceAIBtn, styles.restoreBtn]}
              onPress={() => restorePlayerFromAI(replacedPlayers[0].id)}
              activeOpacity={0.8}
            >
              <Text style={styles.replaceAIBtnText}>Restore</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {disconnectedPlayers.length > 0 && (
        <View style={styles.disconnectBanner}>
          <Text style={styles.disconnectText}>
            ⚠ {disconnectedPlayers.map((p) => p.name).join(', ')} disconnected — game paused
          </Text>
          {isHost && (
            <View style={styles.disconnectActions}>
              {replaceCountdown !== null && replaceCountdown > 0 && (
                <Text style={styles.replaceCountdownText}>Auto-AI in {replaceCountdown}s</Text>
              )}
              <TouchableOpacity
                style={styles.replaceAIBtn}
                onPress={() => replacePlayerWithAI(disconnectedPlayers[0].id)}
                activeOpacity={0.8}
              >
                <Text style={styles.replaceAIBtnText}>Replace with AI</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {mode === 'online' && !isLan && phase !== 'round_end' && (
        <>
          {chatToasts.length > 0 && (
            <View style={styles.chatToasts} pointerEvents="none">
              {chatToasts.map((m, i) => (
                <View key={`${m.playerId}-${m.timestamp}`} style={[styles.chatToast, m.playerId === playerId && styles.chatToastMine]}>
                  <Text style={[styles.chatToastName, m.playerId === playerId && { color: '#fff' }]}>
                    {m.playerId === playerId ? 'You' : players[m.playerId]?.name?.split(' ')[0] ?? 'P'}:
                  </Text>
                  <Text style={styles.chatToastText}>{m.text}</Text>
                </View>
              ))}
            </View>
          )}
          {chatVisible && (
            <View style={styles.chatPanel}>
              <View style={styles.chatEmojiRow}>
                {['👍', '👏', '😂', '🔥', '🎉', '😮'].map((e) => (
                  <TouchableOpacity key={e} style={styles.chatEmojiBtn} onPress={() => sendChat(e, 'emoji')}>
                    <Text style={styles.chatEmojiText}>{e}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.chatPhraseRow}>
                {['Nice!', 'GG', 'Oops!', 'My bad', 'Well played'].map((p) => (
                  <TouchableOpacity key={p} style={styles.chatPhraseBtn} onPress={() => sendChat(p, 'phrase')}>
                    <Text style={styles.chatPhraseText}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
          <TouchableOpacity style={styles.chatButton} onPress={() => setChatVisible((v) => !v)} activeOpacity={0.8}>
            <Text style={styles.chatButtonText}>💬</Text>
          </TouchableOpacity>
        </>
      )}

      {phase !== 'waiting' && phase !== 'round_end' && (
        <TouchableOpacity
          style={styles.menuButton}
          onPress={() => setMenuOpen(true)}
          activeOpacity={0.8}
          accessibilityLabel="Game menu"
        >
          <Text style={styles.menuButtonText}>☰</Text>
        </TouchableOpacity>
      )}

      {menuOpen && (
        <View style={styles.menuOverlay}>
          <TouchableOpacity
            style={styles.menuScrim}
            onPress={() => setMenuOpen(false)}
            activeOpacity={1}
          />
          <View style={styles.menuCard}>
            <Text style={styles.menuTitle}>MENU</Text>
            <View style={styles.menuColumns}>
              <View style={styles.menuLeftCol}>
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => setMenuOpen(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.menuItemText}>▶ &nbsp;Resume</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => {
                    toggleHapticsMuted()
                    setMenuOpen(false)
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.menuItemText}>{hapticsMuted ? '🔇 Unmute Haptics' : '📳 Mute Haptics'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => {
                    setMenuOpen(false)
                    navigation.navigate('Tutorial')
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.menuItemText}>📖 How to Play</Text>
                </TouchableOpacity>
                <View style={styles.menuDivider} />
                <TouchableOpacity
                  style={[styles.menuItem, styles.menuItemQuit]}
                  onPress={() => {
                    setMenuOpen(false)
                    handleQuit()
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.menuQuitText}>✕ Quit Game</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.menuRightCol}>
                <Text style={styles.menuSectionTitle}>TABLE THEME</Text>
                <View style={styles.menuSwatchRow}>
                  {(Object.keys(TABLE_THEMES) as TableThemeId[]).map((id) => (
                    <TouchableOpacity
                      key={id}
                      style={[
                        styles.themeSwatch,
                        { backgroundColor: TABLE_THEMES[id].felt },
                        tableTheme === id && styles.themeSwatchSel,
                      ]}
                      onPress={() => setTableTheme(id)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.themeSwatchName, tableTheme === id && styles.themeSwatchNameSel]}>
                        {TABLE_THEMES[id].name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.menuSectionTitle}>CARD BACK</Text>
                <View style={styles.menuSwatchRow}>
                  {(Object.keys(CARD_BACKS) as CardBackId[]).map((id) => (
                    <TouchableOpacity
                      key={id}
                      style={[
                        styles.backSwatch,
                        { backgroundColor: CARD_BACKS[id].bg, borderColor: CARD_BACKS[id].border },
                        cardBack === id && styles.backSwatchSel,
                      ]}
                      onPress={() => setCardBack(id)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.backSwatchSuit, { color: CARD_BACKS[id].symbol }]}>♠</Text>
                      <Text style={[styles.backSwatchName, cardBack === id && styles.backSwatchNameSel]}>
                        {CARD_BACKS[id].name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          </View>
        </View>
      )}

      {mode === 'online' && phase !== 'waiting' && phase !== 'round_end' && (
        <View style={styles.connectionBadgeWrap} pointerEvents="none">
          <ConnectionBadge isHost={isHost} inRoom={!isLan} lan={isLan} />
        </View>
      )}

      {showTrumpReveal && (
        <View style={styles.trumpRevealOverlay} pointerEvents="none">
          <View style={styles.trumpRevealGlow} />
          <Animated.View
            style={[
              styles.trumpRevealContent,
              {
                transform: [
                  {
                    scale: trumpAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.2, 1],
                    }),
                  },
                ],
                opacity: trumpAnim.interpolate({
                  inputRange: [0, 0.6, 1],
                  outputRange: [0, 1, 1],
                }),
              },
            ]}
          >
            <Text style={styles.trumpRevealLabel}>TRUMP SUIT</Text>
            <Text style={[styles.trumpRevealSymbol, { color: SUIT_COLORS[showTrumpReveal] }]}>
              {SUIT_SYMBOLS[showTrumpReveal]}
            </Text>
          </Animated.View>
        </View>
      )}

      {flyState && (
        <View style={styles.flyOverlay} pointerEvents="none">
          <FlyCard
            card={flyState.card}
            startX={flyState.startX}
            startY={flyState.startY}
            endX={flyState.endX}
            endY={flyState.endY}
            progress={animProgress}
          />
        </View>
      )}

      {mode === 'online' && !isLan && state.closed && (
        <View style={styles.closedOverlay}>
          <Text style={styles.closedTitle}>Room Closed</Text>
          <Text style={styles.closedText}>
            {isHost ? 'You closed the room. The game will end and everyone will be sent back to the lobby.' : 'The host closed the room. Returning to the lobby...'}
          </Text>
          {isHost && (
            <TouchableOpacity
              style={styles.closedBtn}
              onPress={() => closeRoomAndEnd(db, roomCode ?? '', useAuthStore.getState().user?.uid ?? '')}
              activeOpacity={0.8}
            >
              <Text style={styles.closedBtnText}>End Game & Leave</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </SafeAreaView>
  )
}

function RaisePanel({
  currentBid,
  winnerId,
  onRaise,
}: {
  currentBid: number
  winnerId: number
  onRaise: (raiseBy: number) => void
}) {
  const [raiseAmount, setRaiseAmount] = useState(0)
  const maxRaise = Math.min(MAX_TRICKS - currentBid, 3)
  const canRaise = winnerId === useGameStore.getState().playerId

  return (
    <View style={styles.raisePanel}>
      <Text style={styles.raiseTitle}>
        {canRaise ? 'Your bid is' : 'Highest bid'} {currentBid} —{' '}
        {useGameStore.getState().players[winnerId]?.name ?? 'Player'} sets trump
      </Text>
      {canRaise ? (
        <>
          <Text style={styles.raiseLabel}>Raise by (0-{maxRaise}):</Text>
          <View style={styles.raiseStepperRow}>
            {[0, 1, 2, 3].filter((n) => n <= maxRaise).map((n) => (
              <TouchableOpacity
                key={n}
                style={[styles.raiseStepBtn, raiseAmount === n && styles.raiseStepBtnSel]}
                onPress={() => setRaiseAmount(n)}
              >
                <Text style={[styles.raiseStepText, raiseAmount === n && styles.raiseStepTextSel]}>
                  {n === 0 ? 'Keep' : `+${n}`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {raiseAmount > 0 && (
            <Text style={styles.raisePreview}>New bid: {currentBid + raiseAmount}</Text>
          )}
          <TouchableOpacity style={styles.raiseConfirmBtn} onPress={() => onRaise(raiseAmount)}>
            <Text style={styles.raiseConfirmText}>Confirm{raiseAmount > 0 ? ` Raise to ${currentBid + raiseAmount}` : ' Bid'}</Text>
          </TouchableOpacity>
        </>
      ) : (
        <Text style={styles.raiseWaiting}>Waiting for {useGameStore.getState().players[winnerId]?.name} to decide...</Text>
      )}
    </View>
  )
}

function FlyCard({
  card,
  startX,
  startY,
  endX,
  endY,
  progress,
}: {
  card: Card
  startX: number
  startY: number
  endX: number
  endY: number
  progress: Animated.Value
}) {
  const color = SUIT_COLORS[card.suit]
  const symbol = SUIT_SYMBOLS[card.suit]
  const label = RANK_LABELS[card.rank]
  const isRed = card.suit === Suit.Hearts || card.suit === Suit.Diamonds
  const w = CARD_WIDTH
  const h = CARD_HEIGHT

  const flyX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [startX - w * 0.5, endX - w * 0.5],
    extrapolate: 'clamp',
  })
  const flyY = progress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [startY - h * 0.5, startY - h * 0.5 - 50, endY - h * 0.5],
    extrapolate: 'clamp',
  })
  const flyScale = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.7, 1.15, 1],
    extrapolate: 'clamp',
  })
  const flyRotate = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['-15deg', '5deg', '0deg'],
    extrapolate: 'clamp',
  })
  const flyOpacity = progress.interpolate({
    inputRange: [0, 0.1, 0.9, 1],
    outputRange: [0.5, 1, 1, 0.8],
    extrapolate: 'clamp',
  })

  return (
    <Animated.View
      style={[
        styles.flyingCard,
        isRed && styles.flyingCardRed,
        {
          width: w,
          height: h,
          borderColor: color,
          transform: [
            { translateX: flyX },
            { translateY: flyY },
            { scale: flyScale },
            { rotate: flyRotate },
          ],
          opacity: flyOpacity,
        },
      ]}
    >
      <Text style={[styles.flyRank, { color, fontSize: 14 }]}>{label}</Text>
      <Text style={[styles.flySuit, { color, fontSize: 22 }]}>{symbol}</Text>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08381f',
    position: 'relative',
    overflow: 'hidden',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  waitingLayout: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  setupShell: {
    width: '100%',
    maxWidth: 820,
    backgroundColor: 'rgba(4,24,16,0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  setupShellCompact: {
    maxWidth: 620,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  setupMetaPill: {
    backgroundColor: 'rgba(255,215,0,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.35)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  setupMetaText: {
    color: '#ffd700',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  waitingBody: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flexShrink: 1,
  },
  waitingBodyCompact: {
    gap: 10,
    alignItems: 'center',
  },
  waitingLeft: {
    justifyContent: 'center',
    gap: 6,
  },
  waitingRight: {
    alignItems: 'center',
    flexShrink: 1,
  },
  gameTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#fff',
    marginBottom: 0,
    letterSpacing: 4,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  gameTitleCompact: {
    fontSize: 24,
  },
  setupPanel: {
    backgroundColor: 'rgba(0,0,0,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 8,
    padding: 12,
  },
  playersSetupPanel: {
    flex: 0.9,
  },
  settingsSetupPanel: {
    flex: 1.1,
  },
  setupPanelTitle: {
    color: '#ffd700',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  playerSetup: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    width: '100%',
  },
  playerSetupCompact: {
    minHeight: 33,
  },
  playerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  playerAvatarCompact: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  playerAvatarText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  playerSetupName: {
    color: '#fff',
    fontSize: 15,
    flex: 1,
  },
  playerSetupNameCompact: {
    fontSize: 14,
  },
  aiTag: {
    color: '#f39c12',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: 'rgba(243,156,18,0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  optionsSection: {
    width: '100%',
    marginTop: 0,
    padding: 0,
    backgroundColor: 'transparent',
  },
  optionsSectionCompact: {
    width: '100%',
    paddingVertical: 8,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  optionLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 0,
    marginRight: 10,
  },
  optionToggle: {
    backgroundColor: '#333',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 6,
    minWidth: 52,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#444',
  },
  optionToggleOn: {
    backgroundColor: '#1a7a3a',
    borderColor: '#22a050',
  },
  optionToggleText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  optionDesc: {
    color: '#888',
    fontSize: 10,
    marginBottom: 6,
    fontStyle: 'italic',
  },
  optionDescCompact: {
    display: 'none',
  },
  maxRoundsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  roundOption: {
    backgroundColor: '#333',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 5,
    minWidth: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#444',
  },
  roundOptionSel: {
    backgroundColor: '#2a6abf',
    borderColor: '#3a8aef',
  },
  roundOptionText: {
    color: '#ccc',
    fontSize: 11,
    fontWeight: '700',
  },
  roundOptionTextSel: {
    color: '#fff',
  },
  startButton: {
    backgroundColor: '#1a7a3a',
    paddingHorizontal: 42,
    paddingVertical: 13,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#22a050',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  startButtonCompact: {
    marginTop: 8,
    paddingHorizontal: 36,
    paddingVertical: 11,
  },
  startButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 2,
  },
  startButtonTextCompact: {
    fontSize: 16,
  },
  settingsButton: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  settingsButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  resetButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  resetButtonText: {
    color: '#999',
    fontSize: 14,
  },
  backButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  setupActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    gap: 12,
  },
  setupActionsCompact: {
    marginTop: 8,
  },
  secondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backButtonText: {
    color: '#85c1a9',
    fontSize: 13,
    fontWeight: '600',
  },
  gameOverTitle: {
    fontSize: 36,
    fontWeight: '900',
    color: '#f1c40f',
    marginBottom: 16,
    letterSpacing: 4,
    textShadowColor: 'rgba(241,196,15,0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  winnerAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 3,
    borderColor: '#ffd700',
  },
  winnerAvatarText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '800',
  },
  winnerText: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 20,
    fontWeight: '600',
  },
  finalScores: {
    width: '100%',
    gap: 8,
    marginBottom: 20,
  },
  finalScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 10,
    borderRadius: 10,
  },
  finalScoreDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  finalScoreName: {
    color: '#fff',
    fontSize: 16,
    flex: 1,
  },
  finalScoreValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  roundEndOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 998,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  roundEndCard: {
    backgroundColor: '#0d1a2e',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2a3a5e',
    paddingVertical: 16,
    paddingHorizontal: 16,
    minWidth: 320,
    maxWidth: '90%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  roundEndTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#f1c40f',
    marginBottom: 12,
    letterSpacing: 3,
  },
  recapTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  recapTab: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  recapTabActive: {
    backgroundColor: 'rgba(255,215,0,0.15)',
    borderColor: '#ffd700',
  },
  recapTabText: {
    color: '#aaa',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  recapTabTextActive: {
    color: '#ffd700',
  },
  continueBtn: {
    backgroundColor: '#1a7a3a',
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  continueBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  midArea: {
    flex: 1,
    position: 'relative',
  },
  tableArea: {
    flex: 1,
    paddingHorizontal: 4,
  },
  tableRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  sidePlayer: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 10,
  },
  playerAvatarGlow: {
    borderWidth: 2,
    borderColor: '#ffd700',
    shadowColor: '#ffd700',
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  sidePlayerName: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 1,
    textAlign: 'center',
  },
  sidePlayerScore: {
    color: '#ffd700',
    fontSize: 10,
    fontWeight: '800',
    marginBottom: 1,
    textAlign: 'center',
  },
  sidePlayerScoreTotal: {
    color: '#ffd700',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  playerAvatarSmall: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  playerAvatarSmallText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  centerColumn: {
    flex: 1,
    flexDirection: 'column',
  },
  p2ScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    gap: 6,
    borderRadius: 8,
  },
  twoplayerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 8,
    borderRadius: 8,
  },
  p2ScoreText: {
    color: '#ccc',
    fontSize: 11,
    fontWeight: '600',
  },
  trickContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 4,
    marginHorizontal: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  bottomBar: {
    paddingBottom: 2,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  drawMsg: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
  },
  drawMsgText: {
    color: '#ffd700',
    fontSize: 14,
    fontWeight: '700',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  roundInfoRow: {
    alignItems: 'center',
    paddingVertical: 3,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    flexWrap: 'wrap',
    paddingHorizontal: 8,
  },
  roundInfoText: {
    color: '#ccc',
    fontSize: 11,
    fontWeight: '600',
  },
  phasePill: {
    backgroundColor: 'rgba(74,158,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(74,158,255,0.45)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  phasePillText: {
    color: '#4a9eff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(241,196,15,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(241,196,15,0.4)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  syncPillText: {
    color: '#f1c40f',
    fontSize: 10,
    fontWeight: '700',
  },
  hudTimerWrap: {
    width: 82,
    height: 22,
  },
  hudTimer: {
    marginBottom: 0,
    width: '100%',
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#2ecc71',
    marginTop: 1,
  },
  yourTurnBar: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255,215,0,0.18)',
    borderWidth: 1,
    borderColor: '#ffd700',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: 4,
  },
  yourTurnText: {
    color: '#ffd700',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  bidBelowHand: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
    paddingHorizontal: 12,
  },
  bidHistoryRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 6,
    flexWrap: 'wrap',
  },
  bidHistoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bidHistoryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  bidHistoryLabel: {
    color: '#ccc',
    fontSize: 11,
    fontWeight: '700',
  },
  bidHistoryPass: {
    color: '#e74c3c',
  },
  bidHistoryWaiting: {
    color: '#555',
  },
  finalBidTrumpIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.3)',
  },
  finalBidTrumpLabel: {
    color: '#aaa',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
  },
  finalBidTrumpSymbol: {
    fontSize: 28,
    fontWeight: '700',
  },
  finalBidTrumpName: {
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  raisePanel: {
    backgroundColor: '#0d1a2e',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: '#2a3a5e',
    alignItems: 'center',
    minWidth: 260,
  },
  raiseTitle: {
    color: '#ffd700',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  raiseLabel: {
    color: '#ccc',
    fontSize: 11,
    marginBottom: 4,
  },
  raiseStepperRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  raiseStepBtn: {
    backgroundColor: '#1a1a3a',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3a3a6a',
  },
  raiseStepBtnSel: {
    backgroundColor: '#1a7a3a',
    borderColor: '#22a050',
  },
  raiseStepText: {
    color: '#ccc',
    fontSize: 13,
    fontWeight: '700',
  },
  raiseStepTextSel: {
    color: '#fff',
  },
  raisePreview: {
    color: '#f1c40f',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  raiseConfirmBtn: {
    backgroundColor: '#1a7a3a',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 2,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  raiseConfirmText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  raiseWaiting: {
    color: '#888',
    fontSize: 12,
    fontStyle: 'italic',
  },
  waitingText: {
    color: '#ffd700',
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    textAlign: 'center',
    overflow: 'hidden',
  },
  thinkingDots: {
    color: '#f1c40f',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
    overflow: 'hidden',
  },
  thinkingDotsRow: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  thinkingDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  trickMeasure: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  tablePattern: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    opacity: 0.05,
  },
  tablePatternLine: {
    position: 'absolute',
    width: '160%',
    height: 1,
    backgroundColor: '#fff',
    top: '25%',
    left: '-30%',
    transform: [{ rotate: '35deg' }],
  },
  tablePatternLine2: {
    top: '50%',
    transform: [{ rotate: '-35deg' }],
  },
  tablePatternLine3: {
    top: '75%',
    transform: [{ rotate: '35deg' }],
  },
  tableVignette: {
    ...StyleSheet.absoluteFill,
    borderRadius: 16,
    borderWidth: 22,
    borderColor: 'rgba(0,0,0,0.18)',
  },
  crownOverlay: {
    zIndex: 960,
  },
  plusOneOverlay: {
    zIndex: 955,
  },
  plusOneText: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffd700',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  lastPlayBox: {
    alignItems: 'center',
    marginTop: 4,
  },
  lastPlayLabel: {
    color: '#888',
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 1,
  },
  lastPlayEmpty: {
    color: '#555',
    fontSize: 12,
    lineHeight: 22,
  },
  crownEmoji: {
    fontSize: 26,
    textShadowColor: 'rgba(255,215,0,0.8)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  feedbackToast: {
    position: 'absolute',
    bottom: 118,
    alignSelf: 'center',
    backgroundColor: 'rgba(13,26,46,0.95)',
    borderWidth: 1.5,
    borderColor: '#e74c3c',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 8,
    zIndex: 985,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 10,
  },
  feedbackToastText: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    height: 22,
    marginBottom: 4,
    paddingHorizontal: 4,
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  timerBar: {
    height: '100%',
    backgroundColor: '#1a7a3a',
    borderRadius: 6,
    position: 'absolute',
    left: 0,
    top: 0,
  },
  timerText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    zIndex: 1,
    marginLeft: 6,
  },
  timerUrgent: {
    borderColor: '#e74c3c',
  },
  timerBarUrgent: {
    backgroundColor: '#c0392b',
  },
  trumpRevealOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  trumpRevealGlow: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(255,215,0,0.15)',
  },
  trumpRevealContent: {
    alignItems: 'center',
  },
  trumpRevealLabel: {
    color: '#ffd700',
    fontSize: 18,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 4,
    marginBottom: 12,
  },
  trumpRevealSymbol: {
    fontSize: 90,
    fontWeight: '700',
    textShadowColor: 'rgba(255,215,0,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 25,
  },
  flyOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 999,
  },
  flyingCard: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  flyingCardRed: {
    backgroundColor: '#fff8f8',
  },
  flyRank: {
    fontWeight: '800',
    marginBottom: -2,
  },
  flySuit: {
    fontWeight: '700',
  },
  turnBadge: {
    backgroundColor: '#ffd700',
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  turnBadgeText: {
    color: '#000',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  turnBadgeInline: {
    backgroundColor: '#ffd700',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 4,
  },
  turnBadgeTextSm: {
    color: '#000',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },
  waitingHost: {
    color: '#85c1a9',
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
  },
  readOnlyOptions: {
    marginTop: 24,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 22,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 8,
  },
  readOnlyTitle: {
    color: '#ffd700',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 4,
  },
  readOnlyRow: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  offlineChip: {
    color: '#ff6b6b',
    fontSize: 8,
    fontWeight: '800',
    backgroundColor: 'rgba(231,76,60,0.25)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    letterSpacing: 1,
  },
  disconnectBanner: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(231,76,60,0.25)',
    borderWidth: 1,
    borderColor: '#e74c3c',
    borderRadius: 10,
    marginLeft: 12,
    marginRight: 60,
    paddingVertical: 8,
    paddingHorizontal: 12,
    zIndex: 900,
  },
  disconnectText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  replaceAIBtn: {
    backgroundColor: '#c0392b',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  replaceAIBtnText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  disconnectActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiControlBanner: {
    borderColor: '#f39c12',
  },
  idleBanner: {
    borderColor: '#f39c12',
    backgroundColor: 'rgba(243,156,18,0.18)',
  },
  restoreBtn: {
    backgroundColor: '#f39c12',
  },
  replaceCountdownText: {
    color: '#ffd700',
    fontSize: 11,
    fontWeight: '700',
  },
  closedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2000,
    backgroundColor: 'rgba(5, 10, 20, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  closedTitle: {
    color: '#ffd700',
    fontSize: 24,
    fontWeight: '900',
  },
  closedText: {
    color: '#ddd',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  closedBtn: {
    backgroundColor: '#e74c3c',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 8,
  },
  closedBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  chatButton: {
    position: 'absolute',
    right: 12,
    bottom: 96,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(13,26,46,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 920,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  chatButtonText: {
    fontSize: 18,
  },
  menuButton: {
    position: 'absolute',
    right: 12,
    top: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(13,26,46,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 950,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  menuButtonText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#fff',
    marginTop: -2,
  },
  menuOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2000,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  menuCard: {
    backgroundColor: '#0d1a2e',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2a3a5e',
    padding: 18,
    minWidth: 520,
    maxWidth: '92%',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 12,
  },
  menuColumns: {
    flexDirection: 'row',
    gap: 20,
    alignItems: 'flex-start',
  },
  menuLeftCol: {
    gap: 6,
    minWidth: 170,
    flex: 1,
  },
  menuRightCol: {
    gap: 10,
    minWidth: 220,
    flex: 1.2,
  },
  menuTitle: {
    color: '#ffd700',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 3,
    textAlign: 'center',
    marginBottom: 4,
  },
  menuItem: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  menuItemText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  menuItemQuit: {
    backgroundColor: 'rgba(160,32,42,0.25)',
    borderColor: 'rgba(255,120,120,0.4)',
  },
  menuQuitText: {
    color: '#ff8a8a',
    fontSize: 14,
    fontWeight: '800',
  },
  menuDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginVertical: 4,
  },
  menuSectionTitle: {
    color: '#8fa3bd',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 2,
  },
  menuSwatchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  themeSwatch: {
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 62,
  },
  themeSwatchSel: {
    borderColor: '#ffd700',
  },
  themeSwatchName: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 10,
    fontWeight: '800',
  },
  themeSwatchNameSel: {
    color: '#ffd700',
  },
  backSwatch: {
    borderRadius: 8,
    borderWidth: 2,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 56,
  },
  backSwatchSel: {
    borderColor: '#ffd700',
  },
  backSwatchSuit: {
    fontSize: 18,
    fontWeight: '800',
  },
  backSwatchName: {
    color: '#ccc',
    fontSize: 9,
    fontWeight: '800',
    marginTop: 1,
  },
  backSwatchNameSel: {
    color: '#ffd700',
  },
  bidOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1500,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bidOverlayScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  bidOverlayContent: {
    maxWidth: '92%',
    alignItems: 'center',
    zIndex: 1,
  },
  connectionBadgeWrap: {
    position: 'absolute',
    top: 8,
    left: 12,
    zIndex: 900,
  },
  chatPanel: {
    position: 'absolute',
    right: 12,
    bottom: 142,
    backgroundColor: 'rgba(13,26,46,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    padding: 10,
    zIndex: 921,
    minWidth: 200,
  },
  chatEmojiRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  chatEmojiBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  chatEmojiText: {
    fontSize: 20,
  },
  chatPhraseRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chatPhraseBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chatPhraseText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  chatToasts: {
    position: 'absolute',
    top: 52,
    left: 12,
    zIndex: 910,
    maxWidth: 220,
  },
  chatToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  chatToastName: {
    color: '#ffd700',
    fontSize: 11,
    fontWeight: '800',
  },
  chatToastText: {
    color: '#fff',
    fontSize: 12,
  },
  chatToastMine: {
    backgroundColor: 'rgba(255,215,0,0.14)',
    borderColor: 'rgba(255,215,0,0.55)',
  },
  seatReactionsLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 950,
  },
  seatReactionBubble: {
    backgroundColor: 'rgba(0,0,0,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.45)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: 'center',
    marginBottom: 4,
  },
  seatReactionEmoji: {
    fontSize: 18,
  },
  seatReactionName: {
    color: '#ffd700',
    fontSize: 9,
    fontWeight: '800',
  },
})
