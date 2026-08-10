import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  Image,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { db } from '../networking/firebaseConfig'
import { createRoom, joinRoom, leaveRoom, subscribePlayers, subscribeRoomStatus, startGame, saveRoomOptions, subscribeRoomOptions, RoomPlayer } from '../networking/roomService'
import { subscribeRoomClosed } from '../networking/gameSync'
import { PLAYER_COLORS, DEFAULT_TARGET_SCORE, TARGET_SCORE_OPTIONS } from '../game/types'
import { useAuthStore } from '../store/authStore'
import FriendInviteModal from '../components/FriendInviteModal'
import ConnectionBadge from '../components/ConnectionBadge'

const LOBBY_MAX_PLAYERS = 4

let _myUid = ''
let _myPlayerId = -1

export default function LobbyScreen({ navigation, route }: any) {
  const { width: winW, height: winH } = useWindowDimensions()
  const compact = winH < 430 || winW < 760
  const routeMode = route.params?.mode ?? 'create'
  const autoJoinCode = route.params?.autoJoinCode ?? null
  const [lobbyMode, setLobbyMode] = useState<'create' | 'join' | 'preconnected'>(routeMode === 'join' ? 'join' : routeMode)
  const [roomCode, setRoomCode] = useState('')
  const [players, setPlayers] = useState<RoomPlayer[]>([])
  const [connectedCode, setConnectedCode] = useState<string | null>(null)
  const [isHost, setIsHost] = useState(false)
  const [loading, setLoading] = useState(false)
  const [joinInput, setJoinInput] = useState('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [fullCountdown, setFullCountdown] = useState<number | null>(null)
  const [roomClosed, setRoomClosed] = useState(false)
  const [targetScore, setTargetScore] = useState(DEFAULT_TARGET_SCORE)
  const [maxRounds, setMaxRounds] = useState(0)
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium')
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const user = useAuthStore((s) => s.user)
  const gameStartedRef = useRef(false)
  const autoJoinDoneRef = useRef(false)

  const displayName = user && !user.isAnonymous ? user.name : route.params?.playerName || 'Player'
  const photoURL = user?.photoURL ?? null

  useEffect(() => {
    if (autoJoinCode && connectedCode === null && !autoJoinDoneRef.current) {
      autoJoinDoneRef.current = true
      handleJoinWithCode(autoJoinCode)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    return () => {
      if (connectedCode && _myUid && !gameStartedRef.current) {
        leaveRoom(db, connectedCode, _myUid).catch(() => {})
      }
    }
  }, [connectedCode])

  useEffect(() => {
    if (!connectedCode) return
    const unsub = subscribePlayers(db, connectedCode, setPlayers)
    return unsub
  }, [connectedCode])

  useEffect(() => {
    if (!connectedCode) return
    const unsub = subscribeRoomStatus(db, connectedCode, (status) => {
      if (status === 'playing') {
        gameStartedRef.current = true
        navigation.replace('Game', {
          mode: 'online',
          roomCode: connectedCode,
          playerId: _myPlayerId,
          isHost,
        })
      }
      if (status === 'closed') {
        navigation.replace('Home')
      }
    })
    return unsub
  }, [connectedCode, isHost, navigation])

  useEffect(() => {
    if (!connectedCode) return
    const unsub = subscribeRoomClosed(db, connectedCode, setRoomClosed)
    return unsub
  }, [connectedCode])

  useEffect(() => {
    if (!connectedCode) return
    const unsub = subscribeRoomOptions(db, connectedCode, (opts) => {
      if (!opts) return
      setTargetScore(opts.targetScore ?? DEFAULT_TARGET_SCORE)
      setMaxRounds(opts.maxRounds ?? 0)
      setAiDifficulty(opts.aiDifficulty ?? 'medium')
    })
    return unsub
  }, [connectedCode])

  useEffect(() => {
    if (!connectedCode || !isHost) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      saveRoomOptions(db, connectedCode, {
        targetScore,
        maxRounds,
        aiDifficulty,
        numPlayers: players.length,
      }).catch(() => {})
    }, 400)
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [connectedCode, isHost, targetScore, maxRounds, aiDifficulty, players.length])

  useEffect(() => {
    if (!connectedCode || !isHost) return
    if (players.length >= LOBBY_MAX_PLAYERS) {
      setFullCountdown(5)
      const id = setInterval(() => {
        setFullCountdown((c) => {
          if (c === null) return null
          if (c <= 1) {
            gameStartedRef.current = true
            startGame(db, connectedCode).catch(() => {})
            return null
          }
          return c - 1
        })
      }, 1000)
      return () => clearInterval(id)
    }
    setFullCountdown(null)
  }, [connectedCode, isHost, players.length])

  const handleCreate = useCallback(async () => {
    setLoading(true)
    try {
      const result = await createRoom(db, displayName, photoURL)
      _myUid = result.uid
      _myPlayerId = result.playerId
      setConnectedCode(result.roomCode)
      setLobbyMode('preconnected')
      setIsHost(true)
    } catch (e: any) {
      Alert.alert('Error', e.message)
    }
    setLoading(false)
  }, [displayName, photoURL])

  const handleJoinWithCode = useCallback(async (code: string) => {
    setLoading(true)
    try {
      const result = await joinRoom(db, code, displayName, photoURL)
      if (!result) {
        Alert.alert('Error', 'Room not found or full')
        setLoading(false)
        return
      }
      _myUid = result.uid
      _myPlayerId = result.playerId
      setConnectedCode(code)
      setLobbyMode('preconnected')
      setIsHost(false)
    } catch (e: any) {
      Alert.alert('Error', e.message)
    }
    setLoading(false)
  }, [displayName, photoURL])

  const handleJoin = useCallback(async () => {
    const code = joinInput.trim().toUpperCase()
    if (code.length !== 6) {
      Alert.alert('Invalid', 'Room code must be 6 characters')
      return
    }
    await handleJoinWithCode(code)
  }, [joinInput, handleJoinWithCode])

  const handleStart = useCallback(async () => {
    if (!connectedCode) return
    gameStartedRef.current = true
    await startGame(db, connectedCode)
  }, [connectedCode])

  const handleLeave = useCallback(async () => {
    if (connectedCode && _myUid) {
      await leaveRoom(db, connectedCode, _myUid).catch(() => {})
    }
    navigation.goBack()
  }, [connectedCode, navigation])

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#ffd700" />
          <Text style={styles.loadingText}>Connecting...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (connectedCode) {
    const canStart = players.length >= 2 && isHost
    const aiCount = LOBBY_MAX_PLAYERS - players.length
    const needJoinCode = lobbyMode === 'join' && !autoJoinCode
    const forceStart = isHost && lobbyMode === 'join' && players.length === 2 && players.some((p) => !p.isConnected)
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={[styles.lobbyBody, compact && styles.lobbyBodyCompact]}>
          <View style={[styles.leftCol, compact && styles.leftColCompact]}>
            {needJoinCode ? (
              <View style={[styles.roomCodeBox, compact && styles.roomCodeBoxCompact]}>
                <Text style={styles.roomCodeLabel}>ENTER ROOM CODE</Text>
                <TextInput
                  style={styles.joinCodeInput}
                  value={joinInput}
                  onChangeText={(t) => setJoinInput(t.toUpperCase())}
                  placeholder="ABC123"
                  placeholderTextColor="#888"
                  maxLength={6}
                  autoCapitalize="characters"
                />
                <TouchableOpacity style={styles.joinButton} onPress={handleJoin} activeOpacity={0.8}>
                  <Text style={styles.joinButtonText}>JOIN ROOM</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.roomSection}>
                <View style={[styles.roomCodeBox, compact && styles.roomCodeBoxCompact]}>
                  <Text style={styles.roomCodeLabel}>ROOM CODE</Text>
                  <Text style={[styles.roomCodeText, compact && styles.roomCodeTextCompact]}>{connectedCode}</Text>
                </View>
                <Text style={[styles.shareHint, compact && styles.shareHintCompact]}>Share this code with other players</Text>
              </View>
            )}
            <View style={[styles.connectionWrap, compact && styles.connectionWrapCompact]}>
              <ConnectionBadge isHost={isHost} inRoom />
            </View>

            {isHost && (
              <TouchableOpacity
                style={[styles.inviteButton, compact && styles.inviteButtonCompact]}
                onPress={() => setInviteOpen(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.inviteButtonText}>👥 Invite Friends</Text>
              </TouchableOpacity>
            )}

            {isHost && (
              <View style={[styles.optionsCard, compact && styles.optionsCardCompact]}>
                <Text style={styles.optionsTitle}>GAME SETTINGS</Text>

                <Text style={[styles.optionLabel, compact && styles.optionLabelCompact]}>TARGET SCORE</Text>
                <View style={[styles.chipRow, compact && styles.chipRowCompact]}>
                  {TARGET_SCORE_OPTIONS.map((v) => (
                    <TouchableOpacity
                      key={v}
                      style={[styles.chip, compact && styles.chipCompact, targetScore === v && styles.chipSel]}
                      onPress={() => setTargetScore(v)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, compact && styles.chipTextCompact, targetScore === v && styles.chipTextSel]}>
                        {v === 0 ? '∞' : v}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.optionLabel, compact && styles.optionLabelCompact]}>MAX ROUNDS</Text>
                <View style={[styles.chipRow, compact && styles.chipRowCompact]}>
                  {[
                    { v: 0, label: '∞' },
                    { v: 4, label: '4' },
                    { v: 8, label: '8' },
                    { v: 12, label: '12' },
                  ].map(({ v, label }) => (
                    <TouchableOpacity
                      key={v}
                      style={[styles.chip, compact && styles.chipCompact, maxRounds === v && styles.chipSel]}
                      onPress={() => setMaxRounds(v)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, compact && styles.chipTextCompact, maxRounds === v && styles.chipTextSel]}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.optionLabel, compact && styles.optionLabelCompact]}>AI DIFFICULTY</Text>
                <View style={[styles.chipRow, compact && styles.chipRowCompact]}>
                  {([
                    { v: 'easy', label: 'Easy' },
                    { v: 'medium', label: 'Normal' },
                    { v: 'hard', label: 'Hard' },
                  ] as const).map(({ v, label }) => (
                    <TouchableOpacity
                      key={v}
                      style={[styles.chip, compact && styles.chipCompact, aiDifficulty === v && styles.chipSel]}
                      onPress={() => setAiDifficulty(v)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.chipText, compact && styles.chipTextCompact, aiDifficulty === v && styles.chipTextSel]}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </View>

          <View style={[styles.rightCol, compact && styles.rightColCompact]}>
            <View style={[styles.playersCard, compact && styles.playersCardCompact]}>
              <Text style={styles.optionsTitle}>PLAYERS</Text>
              {Array.from({ length: LOBBY_MAX_PLAYERS }).map((_, i) => {
                const p = players.find((pl) => pl.id === i)
                const isMe = p && p.id === _myPlayerId
                return (
                  <View key={i} style={[styles.playerRow, compact && styles.playerRowCompact, p && styles.playerRowConnected]}>
                    {p && p.photoURL ? (
                      <Image source={{ uri: p.photoURL }} style={[styles.playerAvatarImg, compact && styles.playerAvatarImgCompact, { width: compact ? 28 : 30, height: compact ? 28 : 30, borderRadius: compact ? 14 : 15 }]} />
                    ) : (
                      <View style={[styles.playerAvatar, compact && styles.playerAvatarCompact, { backgroundColor: PLAYER_COLORS[i] }]}>
                        <Text style={styles.playerAvatarText}>{p ? p.name[0] : 'AI'}</Text>
                      </View>
                    )}
                    <Text style={styles.playerName} numberOfLines={1}>
                      {p ? p.name : 'AI'}
                    </Text>
                    {isMe && (
                      <View style={styles.youBadge}>
                        <Text style={styles.youBadgeText}>YOU</Text>
                      </View>
                    )}
                    {p ? (
                      <View style={[styles.statusDot, p.isConnected ? styles.statusOnline : styles.statusOffline]} />
                    ) : (
                      <View style={styles.aiBadge}>
                        <Text style={styles.aiBadgeText}>AI</Text>
                      </View>
                    )}
                  </View>
                )
              })}
            </View>

            {isHost ? (
              <View style={[styles.startSection, compact && styles.startSectionCompact]}>
                {aiCount > 0 && !forceStart && (
                  <Text style={[styles.aiHint, compact && styles.aiHintCompact]}>{aiCount} AI player{aiCount > 1 ? 's' : ''} will fill empty slots</Text>
                )}
                {fullCountdown !== null && fullCountdown > 0 && (
                  <Text style={styles.aiHint}>Room full — starting in {fullCountdown}s...</Text>
                )}
                {forceStart && (
                  <Text style={styles.aiHint}>A player is offline — you may force start with 2 players</Text>
                )}
                <TouchableOpacity
                  style={[styles.startButton, compact && styles.startButtonCompact, !canStart && styles.startButtonDisabled]}
                  onPress={handleStart}
                  disabled={!canStart}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.startButtonText, compact && styles.startButtonTextCompact]}>
                    {canStart ? 'START GAME' : `Need at least 1 more player (${players.length}/${LOBBY_MAX_PLAYERS})`}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.waitingHost}>Waiting for host to start...</Text>
            )}
          </View>
        </View>

        <View style={[styles.leaveBar, compact && styles.leaveBarCompact]}>
          <TouchableOpacity style={[styles.leaveButton, compact && styles.leaveButtonCompact]} onPress={handleLeave}>
            <Text style={[styles.leaveButtonText, compact && styles.leaveButtonTextCompact]}>✕ Leave Room</Text>
          </TouchableOpacity>
        </View>

        {roomClosed && (
          <View style={styles.closedOverlay}>
            <Text style={styles.closedTitle}>Room Closed</Text>
            <Text style={styles.closedText}>The host closed the room. Returning to the menu...</Text>
            <TouchableOpacity style={styles.closedBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
              <Text style={styles.closedBtnText}>Back to Menu</Text>
            </TouchableOpacity>
          </View>
        )}

        <FriendInviteModal
          visible={inviteOpen}
          roomCode={connectedCode}
          onClose={() => setInviteOpen(false)}
        />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={[styles.center, compact && styles.centerCompact]}>
        <Text style={[styles.title, compact && styles.titleCompact]}>ONLINE</Text>

        {lobbyMode === 'create' && (
          <TouchableOpacity style={[styles.createButton, compact && styles.createButtonCompact]} onPress={handleCreate} activeOpacity={0.8}>
            <Text style={styles.createButtonText}>CREATE ROOM</Text>
          </TouchableOpacity>
        )}

        {lobbyMode === 'join' && (
          <View style={[styles.joinSection, compact && styles.joinSectionCompact]}>
            <Text style={styles.cardTitle}>ENTER ROOM CODE</Text>
            <TextInput
              style={[styles.input, compact && styles.inputCompact]}
              value={joinInput}
              onChangeText={(t) => setJoinInput(t.toUpperCase())}
              placeholder="ABC123"
              placeholderTextColor="#888"
              maxLength={6}
              autoCapitalize="characters"
            />
            <TouchableOpacity style={[styles.joinButton, compact && styles.joinButtonCompact]} onPress={handleJoin} activeOpacity={0.8}>
              <Text style={[styles.joinButtonText, compact && styles.joinButtonTextCompact]}>JOIN ROOM</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08381f',
    overflow: 'hidden',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  centerCompact: {
    paddingHorizontal: 18,
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 12,
    fontWeight: '600',
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#fff',
    marginBottom: 24,
    letterSpacing: 6,
  },
  titleCompact: {
    fontSize: 26,
    marginBottom: 14,
  },
  roomCodeBox: {
    backgroundColor: '#f8faf7',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  roomCodeBoxCompact: {
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  roomCodeLabel: {
    color: '#888',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 2,
  },
  roomCodeText: {
    fontSize: 30,
    fontWeight: '900',
    color: '#0d4a24',
    letterSpacing: 6,
  },
  roomCodeTextCompact: {
    fontSize: 25,
    letterSpacing: 5,
  },
  shareHint: {
    color: '#6abf8a',
    fontSize: 12,
    marginTop: 5,
    fontWeight: '500',
    textAlign: 'center',
  },
  shareHintCompact: {
    display: 'none',
  },
  connectionWrap: {
    alignItems: 'center',
  },
  connectionWrapCompact: {
    alignItems: 'flex-start',
  },
  inviteButton: {
    backgroundColor: 'rgba(46,204,113,0.15)',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(46,204,113,0.3)',
    alignItems: 'center',
  },
  inviteButtonCompact: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  inviteButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  lobbyBody: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  lobbyBodyCompact: {
    gap: 8,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
  },
  leftCol: {
    flex: 1,
    gap: 8,
  },
  leftColCompact: {
    flex: 0.94,
    gap: 5,
  },
  rightCol: {
    flex: 1,
    gap: 8,
  },
  rightColCompact: {
    flex: 1.06,
    gap: 5,
  },
  roomSection: {
    gap: 2,
  },
  playersCard: {
    backgroundColor: 'rgba(4,24,16,0.42)',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 8,
  },
  playersCardCompact: {
    padding: 8,
    gap: 5,
  },
  playerAvatarImg: {
    marginRight: 12,
  },
  playerAvatarImgCompact: {
    marginRight: 8,
  },
  playerList: {
    width: '100%',
    gap: 10,
    marginBottom: 24,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  playerRowCompact: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  playerRowConnected: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.2)',
  },
  playerAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  playerAvatarCompact: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 8,
  },
  playerAvatarText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  playerName: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  youBadge: {
    backgroundColor: '#ffd700',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginRight: 8,
  },
  youBadgeText: {
    color: '#000',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusOnline: {
    backgroundColor: '#2ecc71',
  },
  statusOffline: {
    backgroundColor: '#e74c3c',
  },
  startSection: {
    alignItems: 'center',
  },
  startSectionCompact: {
    alignItems: 'stretch',
  },
  aiHint: {
    color: '#f39c12',
    fontSize: 11,
    marginBottom: 6,
    fontWeight: '600',
    textAlign: 'center',
  },
  aiHintCompact: {
    fontSize: 10,
    marginBottom: 4,
  },
  aiBadge: {
    backgroundColor: 'rgba(243,156,18,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 4,
  },
  aiBadgeText: {
    color: '#f39c12',
    fontSize: 11,
    fontWeight: '700',
  },
  startButton: {
    backgroundColor: '#1a7a3a',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  startButtonCompact: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
  },
  startButtonDisabled: {
    backgroundColor: '#333',
    borderColor: '#444',
  },
  startButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
  startButtonTextCompact: {
    fontSize: 12,
    textAlign: 'center',
  },
  waitingHost: {
    color: '#6abf8a',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  lobbyScroll: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 16,
  },
  leaveBar: {
    position: 'absolute',
    right: 12,
    bottom: 10,
  },
  leaveBarCompact: {
    top: 8,
    right: 8,
    bottom: undefined,
  },
  leaveButton: {
    backgroundColor: '#8b1a1a',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderWidth: 1.5,
    borderColor: '#ff6b6b',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 5,
  },
  leaveButtonCompact: {
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  leaveButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  leaveButtonTextCompact: {
    fontSize: 11,
  },
  createButton: {
    backgroundColor: '#1a7a3a',
    paddingHorizontal: 52,
    paddingVertical: 18,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  createButtonCompact: {
    borderRadius: 8,
    paddingHorizontal: 42,
    paddingVertical: 14,
    marginBottom: 14,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
  },
  joinSection: {
    width: '100%',
    backgroundColor: '#fff',
    maxWidth: 440,
    borderRadius: 8,
    padding: 18,
    marginBottom: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  joinSectionCompact: {
    width: '82%',
    maxWidth: 390,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#666',
    marginBottom: 10,
    letterSpacing: 1,
  },
  input: {
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    padding: 16,
    fontSize: 24,
    color: '#333',
    backgroundColor: '#f8f8f8',
    marginBottom: 14,
    textAlign: 'center',
    letterSpacing: 6,
    fontWeight: '700',
  },
  inputCompact: {
    padding: 12,
    fontSize: 20,
    marginBottom: 10,
  },
  joinButton: {
    backgroundColor: '#2a6abf',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3a8aef',
  },
  joinButtonCompact: {
    paddingVertical: 12,
  },
  joinButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
  },
  joinButtonTextCompact: {
    fontSize: 16,
  },
  backButton: {
    padding: 10,
  },
  backButtonText: {
    color: '#6abf8a',
    fontSize: 14,
    fontWeight: '600',
  },
  optionsCard: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  optionsCardCompact: {
    borderRadius: 8,
    padding: 8,
  },
  optionsTitle: {
    color: '#ffd700',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 6,
  },
  optionLabel: {
    color: '#6abf8a',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  optionLabelCompact: {
    fontSize: 9,
    marginTop: 4,
    marginBottom: 3,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  chipRowCompact: {
    gap: 5,
  },
  chip: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  chipCompact: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    minWidth: 42,
    alignItems: 'center',
  },
  joinCodeInput: {
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderRadius: 12,
    padding: 12,
    fontSize: 20,
    color: '#333',
    backgroundColor: '#f8f8f8',
    marginBottom: 8,
    textAlign: 'center',
    letterSpacing: 6,
    fontWeight: '700',
  },
  chipSel: {
    backgroundColor: 'rgba(26,122,58,0.5)',
    borderColor: '#22a050',
  },
  chipText: {
    color: '#ddd',
    fontSize: 13,
    fontWeight: '700',
  },
  chipTextCompact: {
    fontSize: 12,
  },
  chipTextSel: {
    color: '#fff',
    fontWeight: '900',
  },
  optionHint: {
    color: '#8fa3bd',
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
  },
  closedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(5, 10, 20, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
    zIndex: 2000,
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
})
