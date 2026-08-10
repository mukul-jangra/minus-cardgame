import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getLanBaseUrl, setLanBaseUrl, lanCreateRoom, lanJoinRoom, lanFetchState, lanLeave, lanHeartbeat, LAN_PORT } from '../networking/lanApi'
import { PLAYER_COLORS } from '../game/types'
import { useAuthStore } from '../store/authStore'

const MAX_LAN_PLAYERS = 4

export default function LanScreen({ navigation, route }: any) {
  const { width: winW, height: winH } = useWindowDimensions()
  const compact = winH < 430 || winW < 760
  const routeMode = route.params?.mode ?? 'host'
  const [serverUrl, setServerUrl] = useState(`http://192.168.1.100:${LAN_PORT}`)
  const [playerName, setPlayerName] = useState('')
  const [mode, setMode] = useState<'host' | 'join'>('host')
  const [roomCode, setRoomCode] = useState<string | null>(null)
  const [mySeat, setMySeat] = useState<number | null>(null)
  const [players, setPlayers] = useState<{ seat: number; name: string; connected: boolean }[]>([])
  const [loading, setLoading] = useState(false)
  const [joinInput, setJoinInput] = useState('')
  const [joined, setJoined] = useState(false)
  const navigatedRef = useRef(false)

  const user = useAuthStore((s) => s.user)
  const defaultName = user && !user.isAnonymous ? user.name : route.params?.playerName || 'Player'

  useEffect(() => {
    setMode(routeMode === 'join' ? 'join' : 'host')
    getLanBaseUrl().then((url) => setServerUrl(url))
    setPlayerName(defaultName)
  }, [routeMode, defaultName])

  const goToGame = useCallback(
    (code: string, seat: number, isHost: boolean) => {
      if (navigatedRef.current) return
      navigatedRef.current = true
      navigation.replace('Game', {
        mode: 'online',
        roomCode: `lan-${code}`,
        playerId: seat,
        isHost,
      })
    },
    [navigation]
  )

  const handleHost = async () => {
    setLoading(true)
    try {
      await setLanBaseUrl(serverUrl)
      const result = await lanCreateRoom(playerName || defaultName)
      setRoomCode(result.code)
      setMySeat(result.seat)
      setPlayers([{ seat: result.seat, name: playerName || defaultName, connected: true }])
    } catch (e: any) {
      Alert.alert('Could not reach server', e?.message ?? 'Check the IP address and that the server is running')
    }
    setLoading(false)
  }

  const handleJoin = async () => {
    const code = joinInput.trim().toUpperCase()
    if (code.length !== 4) {
      Alert.alert('Invalid', 'Room code must be 4 characters')
      return
    }
    setLoading(true)
    try {
      await setLanBaseUrl(serverUrl)
      const result = await lanJoinRoom(code, playerName || defaultName)
      if (!result) {
        Alert.alert('Room not found', 'Check the code or wait for the host to create it')
        setLoading(false)
        return
      }
      setRoomCode(code)
      setMySeat(result.seat)
      setJoined(true)
    } catch (e: any) {
      Alert.alert('Could not reach server', e?.message ?? 'Check the IP address and that the server is running')
    }
    setLoading(false)
  }

  useEffect(() => {
    if (!roomCode || mySeat === null) return
    const code = roomCode
    const beat = setInterval(() => {
      lanHeartbeat(code, mySeat, playerName || defaultName).catch(() => {})
    }, 4000)
    const poll = setInterval(async () => {
      try {
        const payload = await lanFetchState(code)
        setPlayers(payload.players)
        if (mode === 'join' && payload.state?.currentRound) {
          goToGame(code, mySeat, false)
        }
      } catch {}
    }, 700)
    return () => {
      clearInterval(beat)
      clearInterval(poll)
    }
  }, [roomCode, mySeat, mode, playerName, defaultName, goToGame])

  const handleStart = async () => {
    if (!roomCode || mySeat === null) return
    goToGame(roomCode, mySeat, true)
  }

  useEffect(() => {
    return () => {
      if (roomCode && mySeat !== null && !navigatedRef.current) {
        lanLeave(roomCode, mySeat).catch(() => {})
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, mySeat])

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

  const canStart = mode === 'host' && players.length >= 2 && players.some((p) => p.seat !== mySeat && p.connected)

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={[styles.screen, compact && styles.screenCompact]}>
        <Text style={[styles.title, compact && styles.titleCompact, compact && roomCode !== null && styles.titleRoomCompact]}>LAN MULTIPLAYER</Text>

        {roomCode === null && (
          <View style={[styles.panel, compact && styles.panelCompact]}>
            <Text style={[styles.hint, compact && styles.hintCompact]}>
              Relay server: node server/lan-server.mjs
            </Text>
            <TextInput
              style={[styles.input, compact && styles.inputCompact]}
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder={`http://192.168.1.100:${LAN_PORT}`}
              placeholderTextColor="#888"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <TextInput
              style={[styles.input, compact && styles.inputCompact]}
              value={playerName}
              onChangeText={setPlayerName}
              placeholder="Your name"
              placeholderTextColor="#888"
              maxLength={20}
            />
            <View style={[styles.modeRow, compact && styles.modeRowCompact]}>
              {([
                { v: 'host', label: compact ? 'HOST' : 'HOST A ROOM' },
                { v: 'join', label: compact ? 'JOIN' : 'JOIN A ROOM' },
              ] as const).map(({ v, label }) => (
                <TouchableOpacity
                  key={v}
                  style={[styles.modeBtn, compact && styles.modeBtnCompact, mode === v && styles.modeBtnSel]}
                  onPress={() => setMode(v)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.modeBtnText, compact && styles.modeBtnTextCompact, mode === v && styles.modeBtnTextSel]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {mode === 'join' && (
              <TextInput
                style={[styles.input, compact && styles.inputCompact]}
                value={joinInput}
                onChangeText={(t) => setJoinInput(t.toUpperCase())}
                placeholder="ABCD"
                placeholderTextColor="#888"
                maxLength={4}
                autoCapitalize="characters"
              />
            )}

            <TouchableOpacity
              style={[styles.actionBtn, compact && styles.actionBtnCompact]}
              onPress={mode === 'host' ? handleHost : handleJoin}
              activeOpacity={0.8}
            >
              <Text style={[styles.actionBtnText, compact && styles.actionBtnTextCompact]}>{mode === 'host' ? 'CREATE LAN ROOM' : 'JOIN LAN ROOM'}</Text>
            </TouchableOpacity>
          </View>
        )}

        {roomCode !== null && (
          <View style={[styles.panel, styles.roomPanel, compact && styles.panelCompact]}>
            <View style={[styles.roomCodeBox, compact && styles.roomCodeBoxCompact]}>
              <Text style={[styles.roomCodeText, compact && styles.roomCodeTextCompact]}>{roomCode}</Text>
            </View>
            <Text style={[styles.shareHint, compact && styles.shareHintCompact]}>
              Shown on the same WiFi. Everyone sets the same server IP above.
            </Text>

            <View style={[styles.playerList, compact && styles.playerListCompact]}>
              {Array.from({ length: MAX_LAN_PLAYERS }).map((_, i) => {
                const p = players.find((pl) => pl.seat === i)
                return (
                  <View key={i} style={[styles.playerRow, compact && styles.playerRowCompact, p && styles.playerRowConnected]}>
                    <View style={[styles.playerAvatar, compact && styles.playerAvatarCompact, { backgroundColor: PLAYER_COLORS[i] }]}>
                      <Text style={styles.playerAvatarText}>{p ? p.name[0] : 'AI'}</Text>
                    </View>
                    <Text style={[styles.playerName, compact && styles.playerNameCompact]} numberOfLines={1}>{p ? p.name : 'AI'}</Text>
                    {p ? (
                      <View style={[styles.statusDot, p.connected ? styles.statusOnline : styles.statusOffline]} />
                    ) : (
                      <View style={styles.aiBadge}>
                        <Text style={styles.aiBadgeText}>AI</Text>
                      </View>
                    )}
                  </View>
                )
              })}
            </View>

            {mode === 'host' ? (
              <View style={[styles.startSection, compact && styles.startSectionCompact]}>
                {players.length < 2 && (
                  <Text style={[styles.aiHint, compact && styles.aiHintCompact]}>Need at least 1 more real player to start</Text>
                )}
                <TouchableOpacity
                  style={[styles.startButton, compact && styles.startButtonCompact, !canStart && styles.startButtonDisabled]}
                  onPress={handleStart}
                  disabled={!canStart}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.startButtonText, compact && styles.startButtonTextCompact]}>
                    {canStart ? 'START GAME' : `Waiting for players (${players.length}/${MAX_LAN_PLAYERS})`}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={[styles.waitingHost, compact && styles.waitingHostCompact]}>Joined. Waiting for the host to start...</Text>
            )}
          </View>
        )}

        <TouchableOpacity style={[styles.backButton, compact && styles.backButtonCompact]} onPress={() => navigation.goBack()}>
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
  loadingText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 12,
    fontWeight: '600',
  },
  screen: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 10,
    justifyContent: 'center',
  },
  screenCompact: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
  },
  panel: {
    width: '100%',
    maxWidth: 520,
    alignItems: 'center',
    backgroundColor: 'rgba(4,24,16,0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    padding: 14,
  },
  panelCompact: {
    maxWidth: 420,
    padding: 10,
  },
  roomPanel: {
    maxWidth: 460,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    color: '#fff',
    marginBottom: 12,
    letterSpacing: 3,
  },
  titleCompact: {
    fontSize: 24,
    marginBottom: 8,
  },
  titleRoomCompact: {
    display: 'none',
  },
  hint: {
    color: '#6abf8a',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 16,
    fontWeight: '700',
  },
  hintCompact: {
    fontSize: 11,
    marginBottom: 8,
  },
  input: {
    width: '100%',
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    padding: 11,
    fontSize: 16,
    color: '#fff',
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginBottom: 10,
    textAlign: 'center',
  },
  inputCompact: {
    paddingVertical: 8,
    fontSize: 14,
    marginBottom: 7,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  modeRowCompact: {
    gap: 7,
    marginBottom: 8,
  },
  modeBtn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  modeBtnCompact: {
    paddingVertical: 8,
  },
  modeBtnSel: {
    backgroundColor: 'rgba(46,204,113,0.25)',
    borderColor: '#2ecc71',
  },
  modeBtnText: {
    color: '#ccc',
    fontSize: 13,
    fontWeight: '800',
  },
  modeBtnTextCompact: {
    fontSize: 11,
  },
  modeBtnTextSel: {
    color: '#fff',
  },
  actionBtn: {
    width: '100%',
    backgroundColor: '#1a7a3a',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#22a050',
  },
  actionBtnCompact: {
    paddingVertical: 11,
  },
  actionBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  actionBtnTextCompact: {
    fontSize: 14,
  },
  roomCodeBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 36,
    paddingVertical: 12,
    marginBottom: 10,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  roomCodeBoxCompact: {
    paddingHorizontal: 22,
    paddingVertical: 8,
    marginBottom: 6,
  },
  roomCodeText: {
    fontSize: 36,
    fontWeight: '900',
    color: '#0d4a24',
    letterSpacing: 8,
  },
  roomCodeTextCompact: {
    fontSize: 28,
    letterSpacing: 6,
  },
  shareHint: {
    color: '#6abf8a',
    fontSize: 13,
    marginBottom: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  shareHintCompact: {
    display: 'none',
  },
  playerList: {
    width: '100%',
    gap: 8,
    marginBottom: 12,
  },
  playerListCompact: {
    gap: 6,
    marginBottom: 8,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  playerRowCompact: {
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  playerRowConnected: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.2)',
  },
  playerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  playerAvatarCompact: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 9,
  },
  playerAvatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  playerName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  playerNameCompact: {
    fontSize: 14,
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
  aiBadge: {
    backgroundColor: 'rgba(243,156,18,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  aiBadgeText: {
    color: '#f39c12',
    fontSize: 11,
    fontWeight: '700',
  },
  startSection: {
    alignItems: 'center',
    marginBottom: 12,
  },
  startSectionCompact: {
    marginBottom: 4,
    alignSelf: 'stretch',
  },
  aiHint: {
    color: '#f39c12',
    fontSize: 12,
    marginBottom: 8,
    fontWeight: '600',
  },
  aiHintCompact: {
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 6,
  },
  startButton: {
    backgroundColor: '#1a7a3a',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  startButtonCompact: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
  },
  startButtonDisabled: {
    backgroundColor: '#333',
    borderColor: '#444',
  },
  startButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  startButtonTextCompact: {
    fontSize: 13,
    textAlign: 'center',
  },
  waitingHost: {
    color: '#6abf8a',
    fontSize: 14,
    marginBottom: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  waitingHostCompact: {
    fontSize: 12,
    marginBottom: 6,
  },
  backButton: {
    padding: 10,
  },
  backButtonCompact: {
    paddingVertical: 6,
  },
  backButtonText: {
    color: '#6abf8a',
    fontSize: 14,
    fontWeight: '600',
  },
})
