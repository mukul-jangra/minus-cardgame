export type CardBackId = 'classic' | 'royal' | 'emerald' | 'crimson'
export type TableThemeId = 'classic' | 'midnight' | 'royal' | 'crimson'

export interface CardBackTheme {
  id: CardBackId
  name: string
  bg: string
  border: string
  inner: string
  symbol: string
  diamond: string
  diamondText: string
}

export interface TableTheme {
  id: TableThemeId
  name: string
  screenBg: string
  felt: string
  feltBorder: string
  feltBorderInner: string
}

export const CARD_BACKS: Record<CardBackId, CardBackTheme> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    bg: '#1a2744',
    border: '#0d1b2e',
    inner: '#1e3355',
    symbol: '#4a7aac',
    diamond: '#2a4570',
    diamondText: '#5a8abf',
  },
  royal: {
    id: 'royal',
    name: 'Royal',
    bg: '#241447',
    border: '#150a2e',
    inner: '#332060',
    symbol: '#c9a3ff',
    diamond: '#4a2f86',
    diamondText: '#e0c8ff',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    bg: '#0f3d22',
    border: '#062516',
    inner: '#1b5631',
    symbol: '#7adca0',
    diamond: '#2c7a4a',
    diamondText: '#b0f0c8',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    bg: '#4a1018',
    border: '#2a070d',
    inner: '#6b1c26',
    symbol: '#ff9fa8',
    diamond: '#8c2330',
    diamondText: '#ffc0c8',
  },
}

export const TABLE_THEMES: Record<TableThemeId, TableTheme> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    screenBg: '#08381f',
    felt: '#1a6b35',
    feltBorder: '#2a7a40',
    feltBorderInner: '#3a9a55',
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    screenBg: '#0d1b2e',
    felt: '#17325a',
    feltBorder: '#27507f',
    feltBorderInner: '#3a7ab5',
  },
  royal: {
    id: 'royal',
    name: 'Royal',
    screenBg: '#1b0f38',
    felt: '#352367',
    feltBorder: '#52428f',
    feltBorderInner: '#7060b0',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    screenBg: '#26080c',
    felt: '#4a1018',
    feltBorder: '#6e1a24',
    feltBorderInner: '#9a2838',
  },
}