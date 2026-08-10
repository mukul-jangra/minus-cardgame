import React, { useState, useRef, useEffect } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Alert,
  Image,
  ActivityIndicator,
  useWindowDimensions,
  Animated,
  Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useGameStore } from '../store/gameStore'
import { useAuthStore } from '../store/authStore'
import { signInWithGoogle, signOutCurrent } from '../networking/auth'
import { DEFAULT_TARGET_SCORE, TARGET_SCORE_OPTIONS } from '../game/types'

export default function HomeScreen({ navigation }: any) {
  const { width: winW, height: winH } = useWindowDimensions()
  const compact = winH < 500
  const [playerName, setPlayerName] = useState('You')
  const [targetScore, setTargetScore] = useState(DEFAULT_TARGET_SCORE)
  const [numPlayers, setNumPlayers] = useState(4)
  const [signingIn, setSigningIn] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const sheetAnim = useRef(new Animated.Value(0)).current
  const { initGame, setPlayerName: setName } = useGameStore()
  const user = useAuthStore((s) => s.user)
  const isGoogle = useAuthStore((s) => s.isGoogle)

  const openMenu = () => {
    setMenuOpen(true)
    sheetAnim.setValue(0)
    Animated.spring(sheetAnim, { toValue: 1, friction: 8, tension: 80, useNativeDriver: true }).start()
  }

  const closeMenu = () => {
    Animated.timing(sheetAnim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
      setMenuOpen(false)
    })
  }

  useEffect(() => {
    if (!menuOpen) sheetAnim.setValue(0)
  }, [menuOpen, sheetAnim])

  const goTo = (screen: string) => {
    closeMenu()
    navigation.navigate(screen)
  }

  const handleOffline = () => {
    initGame(targetScore, numPlayers)
    setName(0, playerName || 'You')
    navigation.navigate('Game')
  }

  const handleGoogleSignIn = async () => {
    setSigningIn(true)
    try {
      await signInWithGoogle()
    } catch (e: any) {
      Alert.alert('Sign in failed', e?.message ?? 'Could not sign in')
    }
    setSigningIn(false)
  }

  const handleSignOut = () => {
    closeMenu()
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Sign out of Google?')) {
        signOutCurrent().catch(() => {})
      }
      return
    }
    Alert.alert('Sign out?', 'You will be signed out of your Google account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOutCurrent().catch(() => {}) },
    ])
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.bgPattern}>
        <View style={styles.bgLine1} />
        <View style={styles.bgLine2} />
        <View style={styles.bgLine3} />
      </View>

      <View style={styles.topBar}>
        <View style={styles.identity}>
          {user && user.photoURL ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatarImg} />
          ) : user && user.name ? (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{user.name[0]}</Text>
            </View>
          ) : null}
          <Text style={styles.identityName} numberOfLines={1}>
            {isGoogle ? user?.name ?? 'Player' : 'Guest'}
          </Text>
          {!isGoogle && (
            <TouchableOpacity
              style={styles.googleBtn}
              onPress={handleGoogleSignIn}
              disabled={signingIn}
              activeOpacity={0.8}
            >
              {signingIn ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.googleBtnText}>Sign in with Google</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={styles.menuBtn}
          onPress={openMenu}
          activeOpacity={0.8}
          accessibilityLabel="Menu"
        >
          <Text style={styles.menuBtnText}>☰</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <View style={[styles.logoContainer, compact && styles.logoContainerCompact]}>
          {compact ? (
            <View style={styles.logoRow}>
              <View style={styles.logoIcon}>
                <Text style={styles.logoSuit1}>♠</Text>
                <Text style={styles.logoSuit2}>♥</Text>
              </View>
              <Text style={styles.titleCompact}>MINUS CARD</Text>
              <Text style={styles.subtitleCompact}>GAME</Text>
            </View>
          ) : (
            <>
              <View style={styles.logoIcon}>
                <Text style={styles.logoSuit1}>♠</Text>
                <Text style={styles.logoSuit2}>♥</Text>
              </View>
              <Text style={styles.title}>MINUS CARD</Text>
              <Text style={styles.subtitle}>GAME</Text>
            </>
          )}
        </View>

        <View style={[styles.col2, compact && styles.col2Compact]}>
          <View style={[styles.card, compact && styles.cardCompact]}>
            <Text style={[styles.cardTitle, compact && styles.cardTitleCompact]}>YOUR NAME</Text>
            <TextInput
              style={[styles.input, compact && styles.inputCompact]}
              value={playerName}
              onChangeText={setPlayerName}
              placeholder="Enter your name"
              placeholderTextColor="#888"
            />

            <Text style={[styles.cardTitle, compact && styles.cardTitleCompact]}>TARGET SCORE</Text>
            <View style={styles.playerCountRow}>
              {TARGET_SCORE_OPTIONS.map((v) => (
                <TouchableOpacity
                  key={v}
                  style={[styles.playerCountBtn, compact && styles.playerCountBtnCompact, targetScore === v && styles.playerCountBtnSel]}
                  onPress={() => setTargetScore(v)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.playerCountBtnText, compact && styles.playerCountBtnTextCompact, targetScore === v && styles.playerCountBtnTextSel]}>
                    {v === 0 ? '∞' : v}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {targetScore === 0 && (
              <Text style={styles.targetHint}>
                No score target — game ends when Max Rounds is reached.
              </Text>
            )}

            <Text style={[styles.cardTitle, compact && styles.cardTitleCompact]}>PLAYERS</Text>
            <View style={styles.playerCountRow}>
              {[2, 4].map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[styles.playerCountBtn, compact && styles.playerCountBtnCompact, numPlayers === n && styles.playerCountBtnSel]}
                  onPress={() => setNumPlayers(n)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.playerCountBtnText, compact && styles.playerCountBtnTextCompact, numPlayers === n && styles.playerCountBtnTextSel]}>
                    {n} Players
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={[styles.offlineButton, compact && styles.offlineButtonCompact]} onPress={handleOffline} activeOpacity={0.8}>
              <Text style={[styles.offlineButtonText, compact && styles.offlineButtonTextCompact]}>PLAY VS AI</Text>
              <Text style={styles.offlineButtonSub}>Offline</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.rightCol}>
            <TouchableOpacity
              style={[styles.multiButton, compact && styles.multiButtonCompact]}
              onPress={() => navigation.navigate('Lan', { mode: 'host', playerName })}
              activeOpacity={0.7}
            >
              <Text style={[styles.multiIcon, compact && styles.multiIconCompact]}>📡</Text>
              <Text style={[styles.multiButtonText, compact && styles.multiButtonTextCompact]}>LAN Multiplayer</Text>
              <Text style={[styles.multiButtonSub, compact && styles.multiButtonSubCompact]}>Same WiFi</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.multiButton, styles.multiButtonPrimary, compact && styles.multiButtonCompact]}
              onPress={() => navigation.navigate('Lobby', { mode: 'create', playerName })}
              activeOpacity={0.7}
            >
              <Text style={[styles.multiIcon, compact && styles.multiIconCompact]}>🌐</Text>
              <Text style={[styles.multiButtonText, compact && styles.multiButtonTextCompact]}>Online Multiplayer</Text>
              <Text style={[styles.multiButtonSub, compact && styles.multiButtonSubCompact]}>Host a Game</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.multiButton, styles.multiButtonSecondary, compact && styles.multiButtonCompact]}
              onPress={() => navigation.navigate('Lobby', { mode: 'join', playerName })}
              activeOpacity={0.7}
            >
              <Text style={[styles.multiIcon, compact && styles.multiIconCompact]}>🔗</Text>
              <Text style={[styles.multiButtonText, compact && styles.multiButtonTextCompact]}>Join Game</Text>
              <Text style={[styles.multiButtonSub, compact && styles.multiButtonSubCompact]}>Enter Room Code</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={[styles.rulesText, compact && styles.rulesTextCompact]}>
          Callbreak: 2 or 4 players, bid 5-13, set trump, play 13 tricks.{'\n'}Make your bid = +bid points. Miss = -bid points.
        </Text>
      </View>

      {menuOpen && (
        <View style={styles.menuOverlay}>
          <TouchableOpacity style={styles.menuScrim} onPress={closeMenu} activeOpacity={1} />
          <Animated.View
            style={[
              styles.menuSheet,
              {
                transform: [
                  { translateY: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [360, 0] }) },
                  { scale: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
                ],
                opacity: sheetAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }),
              },
            ]}
          >
            <View style={styles.menuGrabber} />
            <Text style={styles.menuSheetTitle}>MENU</Text>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('Tutorial')} activeOpacity={0.7}>
              <Text style={styles.menuItemIcon}>📖</Text>
              <View style={styles.menuItemBody}>
                <Text style={styles.menuItemText}>How to Play</Text>
                <Text style={styles.menuItemSub}>Learn the rules</Text>
              </View>
              <Text style={styles.menuItemChevron}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('Stats')} activeOpacity={0.7}>
              <Text style={styles.menuItemIcon}>📊</Text>
              <View style={styles.menuItemBody}>
                <Text style={styles.menuItemText}>Statistics</Text>
                <Text style={styles.menuItemSub}>Your game history</Text>
              </View>
              <Text style={styles.menuItemChevron}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('Friends')} activeOpacity={0.7}>
              <Text style={styles.menuItemIcon}>👥</Text>
              <View style={styles.menuItemBody}>
                <Text style={styles.menuItemText}>Friends</Text>
                <Text style={styles.menuItemSub}>Add and play with friends</Text>
              </View>
              <Text style={styles.menuItemChevron}>›</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('Profile')} activeOpacity={0.7}>
              <Text style={styles.menuItemIcon}>⚙️</Text>
              <View style={styles.menuItemBody}>
                <Text style={styles.menuItemText}>Profile & Settings</Text>
                <Text style={styles.menuItemSub}>Account and preferences</Text>
              </View>
              <Text style={styles.menuItemChevron}>›</Text>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            {isGoogle ? (
              <TouchableOpacity style={styles.menuItem} onPress={handleSignOut} activeOpacity={0.7}>
                <Text style={styles.menuItemIcon}>🚪</Text>
                <View style={styles.menuItemBody}>
                  <Text style={[styles.menuItemText, styles.menuSignOutText]}>Sign Out</Text>
                  <Text style={styles.menuItemSub}>{user?.name ?? 'Google account'}</Text>
                </View>
                <Text style={styles.menuItemChevron}>›</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  closeMenu()
                  handleGoogleSignIn()
                }}
                disabled={signingIn}
                activeOpacity={0.7}
              >
                <Text style={styles.menuItemIcon}>🔑</Text>
                <View style={styles.menuItemBody}>
                  <Text style={styles.menuItemText}>Sign in with Google</Text>
                  <Text style={styles.menuItemSub}>Sync stats and play with friends</Text>
                </View>
                <Text style={styles.menuItemChevron}>›</Text>
              </TouchableOpacity>
            )}
          </Animated.View>
        </View>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08381f',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    minHeight: 52,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '70%',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#3498db',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  avatarText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  identityName: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    maxWidth: 130,
  },
  googleBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    minWidth: 120,
    alignItems: 'center',
  },
  googleBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  menuBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  menuBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginTop: -1,
  },
  bgPattern: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    opacity: 0.07,
  },
  bgLine1: {
    position: 'absolute',
    width: '200%',
    height: 2,
    backgroundColor: '#fff',
    top: '20%',
    left: '-50%',
    transform: [{ rotate: '30deg' }],
  },
  bgLine2: {
    position: 'absolute',
    width: '200%',
    height: 2,
    backgroundColor: '#fff',
    top: '50%',
    left: '-50%',
    transform: [{ rotate: '-30deg' }],
  },
  bgLine3: {
    position: 'absolute',
    width: '200%',
    height: 2,
    backgroundColor: '#fff',
    top: '80%',
    left: '-50%',
    transform: [{ rotate: '30deg' }],
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  logoContainerCompact: {
    marginBottom: 10,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleCompact: {
    fontSize: 30,
    fontWeight: '900',
    color: '#fff',
    letterSpacing: 4,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  subtitleCompact: {
    fontSize: 14,
    color: '#6abf8a',
    letterSpacing: 3,
    fontWeight: '600',
  },
  logoIcon: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  logoSuit1: {
    fontSize: 32,
    color: '#fff',
    fontWeight: '700',
  },
  logoSuit2: {
    fontSize: 32,
    color: '#e74c3c',
    fontWeight: '700',
  },
  title: {
    fontSize: 42,
    fontWeight: '900',
    color: '#fff',
    letterSpacing: 6,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 6,
  },
  subtitle: {
    fontSize: 16,
    color: '#6abf8a',
    letterSpacing: 4,
    fontWeight: '600',
    marginTop: 4,
  },
  card: {
    flex: 1,
    backgroundColor: '#f8faf7',
    borderRadius: 8,
    padding: 16,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  cardCompact: {
    borderRadius: 8,
    padding: 12,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#666',
    marginBottom: 6,
    marginTop: 10,
    letterSpacing: 1,
  },
  cardTitleCompact: {
    fontSize: 10,
    marginTop: 5,
    marginBottom: 3,
  },
  input: {
    borderWidth: 1.5,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
    backgroundColor: '#f8f8f8',
    marginBottom: 4,
  },
  inputCompact: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    marginBottom: 0,
  },
  playerCountRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 6,
  },
  playerCountBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
  },
  playerCountBtnCompact: {
    paddingVertical: 7,
    borderRadius: 8,
  },
  playerCountBtnSel: {
    backgroundColor: '#1a7a3a',
    borderColor: '#22a050',
  },
  playerCountBtnText: {
    color: '#666',
    fontSize: 14,
    fontWeight: '700',
  },
  playerCountBtnTextCompact: {
    fontSize: 13,
  },
  playerCountBtnTextSel: {
    color: '#fff',
  },
  targetHint: {
    color: '#8fa3bd',
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
  },
  offlineButton: {
    backgroundColor: '#1a7a3a',
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  offlineButtonCompact: {
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 10,
  },
  offlineButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
  },
  offlineButtonTextCompact: {
    fontSize: 16,
  },
  offlineButtonSub: {
    color: '#8fbc8f',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  col2: {
    flexDirection: 'row',
    gap: 16,
    width: '100%',
    maxWidth: 720,
    marginBottom: 12,
  },
  col2Compact: {
    gap: 12,
    marginBottom: 10,
  },
  rightCol: {
    flex: 1,
    gap: 10,
    justifyContent: 'center',
  },
  multiButton: {
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  multiButtonCompact: {
    borderRadius: 8,
    padding: 9,
  },
  multiButtonPrimary: {
    backgroundColor: 'rgba(52,152,219,0.2)',
    borderColor: 'rgba(52,152,219,0.4)',
  },
  multiButtonSecondary: {
    backgroundColor: 'rgba(46,204,113,0.15)',
    borderColor: 'rgba(46,204,113,0.3)',
  },
  multiIcon: {
    fontSize: 20,
    marginBottom: 4,
  },
  multiIconCompact: {
    fontSize: 16,
    marginBottom: 2,
  },
  multiButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  multiButtonTextCompact: {
    fontSize: 13,
  },
  multiButtonSub: {
    color: '#6abf8a',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
  },
  multiButtonSubCompact: {
    fontSize: 10,
    marginTop: 0,
  },
  rulesText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 20,
  },
  rulesTextCompact: {
    fontSize: 10,
    lineHeight: 13,
  },
  menuOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  menuScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  menuSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0d1a2e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderBottomWidth: 0,
    paddingHorizontal: 14,
    paddingBottom: 18,
    paddingTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 20,
  },
  menuGrabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginBottom: 10,
  },
  menuSheetTitle: {
    color: '#ffd700',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 3,
    textAlign: 'center',
    marginBottom: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  menuItemIcon: {
    fontSize: 20,
    width: 28,
    textAlign: 'center',
  },
  menuItemBody: {
    flex: 1,
  },
  menuItemText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  menuItemSub: {
    color: '#8fa3bd',
    fontSize: 11,
    marginTop: 1,
  },
  menuSignOutText: {
    color: '#ff8a8a',
  },
  menuItemChevron: {
    color: '#4a6a9a',
    fontSize: 20,
    fontWeight: '700',
  },
  menuDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginVertical: 4,
  },
})
