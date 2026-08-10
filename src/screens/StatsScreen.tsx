import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { loadStats, resetStats, getWinRate, getAverageScore, GameStats } from '../utils/stats'

export default function StatsScreen({ navigation }: any) {
  const [stats, setStats] = useState<GameStats | null>(null)

  useEffect(() => {
    loadStats().then(setStats)
  }, [])

  const handleReset = () => {
    Alert.alert(
      'Reset Stats',
      'Are you sure you want to reset all statistics?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            await resetStats()
            setStats(await loadStats())
          },
        },
      ]
    )
  }

  if (!stats) return null

  const winRate = getWinRate(stats)
  const avgScore = getAverageScore(stats)

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>STATISTICS</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, styles.statCardLarge]}>
            <Text style={styles.statValue}>{stats.gamesPlayed}</Text>
            <Text style={styles.statLabel}>Games Played</Text>
          </View>

          <View style={[styles.statCard, styles.statCardLarge, styles.statCardWin]}>
            <Text style={[styles.statValue, { color: '#2ecc71' }]}>{stats.gamesWon}</Text>
            <Text style={styles.statLabel}>Games Won</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#ffd700' }]}>{winRate}%</Text>
            <Text style={styles.statLabel}>Win Rate</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{avgScore}</Text>
            <Text style={styles.statLabel}>Avg Score</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#e74c3c' }]}>{stats.highestScore}</Text>
            <Text style={styles.statLabel}>Highest Score</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#3498db' }]}>{stats.currentWinStreak}</Text>
            <Text style={styles.statLabel}>Win Streak</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={[styles.statValue, { color: '#9b59b6' }]}>{stats.longestWinStreak}</Text>
            <Text style={styles.statLabel}>Best Streak</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.roundsPlayed}</Text>
            <Text style={styles.statLabel}>Rounds Played</Text>
          </View>
        </View>

        {stats.lastPlayed && (
          <View style={styles.lastPlayedCard}>
            <Text style={styles.lastPlayedLabel}>Last Played</Text>
            <Text style={styles.lastPlayedDate}>
              {new Date(stats.lastPlayed).toLocaleDateString()}{' '}
              {new Date(stats.lastPlayed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        )}

        {stats.gamesPlayed > 0 && (
          <TouchableOpacity style={styles.resetButton} onPress={handleReset}>
            <Text style={styles.resetButtonText}>Reset Statistics</Text>
          </TouchableOpacity>
        )}

        {stats.gamesPlayed === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyText}>No games played yet</Text>
            <Text style={styles.emptySubtext}>Play a game to see your stats!</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d4a24',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  backBtn: {
    width: 70,
  },
  backBtnText: {
    color: '#6abf8a',
    fontSize: 14,
    fontWeight: '600',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
  },
  scroll: {
    flex: 1,
    padding: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  statCardLarge: {
    width: '100%',
  },
  statCardWin: {
    backgroundColor: 'rgba(46,204,113,0.1)',
    borderColor: 'rgba(46,204,113,0.3)',
  },
  statValue: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '900',
  },
  statLabel: {
    color: '#888',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  lastPlayedCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  lastPlayedLabel: {
    color: '#888',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  lastPlayedDate: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
  },
  resetButton: {
    backgroundColor: 'rgba(231,76,60,0.15)',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(231,76,60,0.3)',
  },
  resetButtonText: {
    color: '#e74c3c',
    fontSize: 14,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptySubtext: {
    color: '#888',
    fontSize: 14,
  },
})
