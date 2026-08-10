import AsyncStorage from '@react-native-async-storage/async-storage'

const STATS_KEY = '@callbreak_stats'
const LAST_GAME_KEY = '@callbreak_last_game'

let lastRecordedGameId: string | null = null

export interface GameStats {
  gamesPlayed: number
  gamesWon: number
  totalScore: number
  highestScore: number
  longestWinStreak: number
  currentWinStreak: number
  lastPlayed: string
  roundsPlayed: number
}

const DEFAULT_STATS: GameStats = {
  gamesPlayed: 0,
  gamesWon: 0,
  totalScore: 0,
  highestScore: 0,
  longestWinStreak: 0,
  currentWinStreak: 0,
  lastPlayed: '',
  roundsPlayed: 0,
}

export async function loadStats(): Promise<GameStats> {
  try {
    const json = await AsyncStorage.getItem(STATS_KEY)
    if (json) {
      return { ...DEFAULT_STATS, ...JSON.parse(json) }
    }
  } catch (e) {
    console.error('Failed to load stats:', e)
  }
  return DEFAULT_STATS
}

export async function saveStats(stats: GameStats): Promise<void> {
  try {
    await AsyncStorage.setItem(STATS_KEY, JSON.stringify(stats))
  } catch (e) {
    console.error('Failed to save stats:', e)
  }
}

export async function recordGameResult(
  gameId: string,
  won: boolean,
  score: number,
  rounds: number
): Promise<GameStats | null> {
  if (gameId === lastRecordedGameId) return null
  try {
    const stored = await AsyncStorage.getItem(LAST_GAME_KEY)
    if (stored === gameId) return null
  } catch {}

  const stats = await loadStats()

  stats.gamesPlayed++
  stats.totalScore += score
  stats.roundsPlayed += rounds

  if (score > stats.highestScore) {
    stats.highestScore = score
  }

  if (won) {
    stats.gamesWon++
    stats.currentWinStreak++
    if (stats.currentWinStreak > stats.longestWinStreak) {
      stats.longestWinStreak = stats.currentWinStreak
    }
  } else {
    stats.currentWinStreak = 0
  }

  stats.lastPlayed = new Date().toISOString()

  await saveStats(stats)
  lastRecordedGameId = gameId
  try {
    await AsyncStorage.setItem(LAST_GAME_KEY, gameId)
  } catch {}
  return stats
}

export async function resetStats(): Promise<void> {
  await saveStats(DEFAULT_STATS)
}

export function getWinRate(stats: GameStats): number {
  if (stats.gamesPlayed === 0) return 0
  return Math.round((stats.gamesWon / stats.gamesPlayed) * 100)
}

export function getAverageScore(stats: GameStats): number {
  if (stats.gamesPlayed === 0) return 0
  return Math.round(stats.totalScore / stats.gamesPlayed)
}