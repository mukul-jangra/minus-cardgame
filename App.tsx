import React, { useEffect, useState } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { NavigationContainer } from '@react-navigation/native'
import { createStackNavigator } from '@react-navigation/stack'

import HomeScreen from './src/screens/HomeScreen'
import LobbyScreen from './src/screens/LobbyScreen'
import LanScreen from './src/screens/LanScreen'
import GameScreen from './src/screens/GameScreen'
import TutorialScreen from './src/screens/TutorialScreen'
import StatsScreen from './src/screens/StatsScreen'
import FriendsScreen from './src/screens/FriendsScreen'
import ProfileScreen from './src/screens/ProfileScreen'
import ErrorBoundary from './src/components/ErrorBoundary'
import InviteBanner from './src/components/InviteBanner'
import RotateOverlay from './src/components/RotateOverlay'
import { startAuthBootstrap } from './src/networking/auth'
import { useGameStore } from './src/store/gameStore'
import { usePrefsStore } from './src/store/prefsStore'

export type RootStackParamList = {
  Home: undefined
  Lobby: { mode: 'create' | 'join'; playerName: string; autoJoinCode?: string }
  Lan: { mode?: 'host' | 'join'; playerName?: string }
  Game: { mode?: 'offline' | 'online'; roomCode?: string; playerId?: number; isHost?: boolean } | undefined
  Tutorial: undefined
  Stats: undefined
  Friends: undefined
  Profile: undefined
}

const Stack = createStackNavigator<RootStackParamList>()

export default function App() {
  const [appKey, setAppKey] = useState(0)

  useEffect(() => {
    startAuthBootstrap()
    usePrefsStore.getState().loadPrefs()
    if (typeof document !== 'undefined') {
      document.documentElement.style.height = '100%'
      document.documentElement.style.overflow = 'hidden'
      document.body.style.height = '100%'
      document.body.style.overflow = 'hidden'
      const root = document.getElementById('root')
      if (root) {
        root.style.height = '100%'
        root.style.overflow = 'hidden'
      }
    }
    try {
      const ScreenOrientation = require('expo-screen-orientation')
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE)
    } catch {}
  }, [])

  const handleRestart = () => {
    useGameStore.getState().resetGame()
    setAppKey((k) => k + 1)
  }

  return (
    <ErrorBoundary key={appKey} onRestart={handleRestart}>
      <SafeAreaProvider>
        <NavigationContainer>
          <Stack.Navigator
            screenOptions={{ headerShown: false, cardStyle: { flex: 1 }, title: 'Minus Card Game' }}
          >
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="Lobby" component={LobbyScreen} />
            <Stack.Screen name="Lan" component={LanScreen} />
            <Stack.Screen
              name="Game"
              component={GameScreen}
              options={{ gestureEnabled: false }}
            />
            <Stack.Screen name="Tutorial" component={TutorialScreen} />
            <Stack.Screen name="Stats" component={StatsScreen} />
            <Stack.Screen name="Friends" component={FriendsScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
          </Stack.Navigator>
          <InviteBanner />
        </NavigationContainer>
        <RotateOverlay />
      </SafeAreaProvider>
    </ErrorBoundary>
  )
}
