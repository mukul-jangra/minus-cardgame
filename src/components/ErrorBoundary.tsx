import React from 'react'
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native'
import { reportError } from '../networking/reportError'

interface ErrorBoundaryProps {
  children: React.ReactNode
  onRestart?: () => void
}

interface ErrorBoundaryState {
  error: Error | null
  showDetails: boolean
  reportState: 'idle' | 'sending' | 'sent' | 'failed'
}

export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, showDetails: false, reportState: 'idle' }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error, showDetails: false, reportState: 'idle' }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info.componentStack)
  }

  handleReport = async () => {
    const { error } = this.state
    if (!error) return
    this.setState({ reportState: 'sending' })
    const { ok } = await reportError(error)
    this.setState({ reportState: ok ? 'sent' : 'failed' })
  }

  handleRestart = () => {
    this.props.onRestart?.()
  }

  render() {
    const { error, showDetails, reportState } = this.state
    const { onRestart, children } = this.props

    if (!error) {
      return children
    }

    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.icon}>😕</Text>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.subtitle}>
            An unexpected error occurred. Your game data is safe — you can report it or restart the app.
          </Text>

          <TouchableOpacity
            style={styles.detailsToggle}
            onPress={() => this.setState((s) => ({ showDetails: !s.showDetails }))}
            activeOpacity={0.7}
          >
            <Text style={styles.detailsToggleText}>
              {showDetails ? 'Hide details' : 'Show details'}
            </Text>
          </TouchableOpacity>

          {showDetails && (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
              <Text style={styles.message}>{error.message || String(error)}</Text>
              <Text style={styles.stack}>{error.stack}</Text>
            </ScrollView>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.reportButton}
              onPress={this.handleReport}
              disabled={reportState === 'sending'}
              activeOpacity={0.8}
            >
              <Text style={styles.reportButtonText}>
                {reportState === 'sending'
                  ? 'Sending…'
                  : reportState === 'sent'
                    ? 'Report sent ✓'
                    : 'Report bug'}
              </Text>
            </TouchableOpacity>

            {onRestart ? (
              <TouchableOpacity
                style={styles.restartButton}
                onPress={this.handleRestart}
                activeOpacity={0.8}
              >
                <Text style={styles.restartButtonText}>Restart app</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.dismissButton}
                onPress={() => this.setState({ error: null })}
                activeOpacity={0.8}
              >
                <Text style={styles.dismissButtonText}>Dismiss</Text>
              </TouchableOpacity>
            )}
          </View>

          {reportState === 'failed' && (
            <Text style={styles.reportFail}>Couldn't send the report — you may be offline.</Text>
          )}
        </View>
      </View>
    )
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d4a24',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#0d1a2e',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2a3a5e',
    paddingVertical: 20,
    paddingHorizontal: 20,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  icon: {
    fontSize: 44,
    marginBottom: 8,
  },
  title: {
    color: '#ff6b6b',
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 8,
    letterSpacing: 1,
  },
  subtitle: {
    color: '#ccc',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 12,
  },
  detailsToggle: {
    marginBottom: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  detailsToggleText: {
    color: '#85c1a9',
    fontSize: 12,
    fontWeight: '700',
  },
  scroll: {
    alignSelf: 'stretch',
    maxHeight: 160,
    backgroundColor: '#12121f',
    borderRadius: 10,
    marginBottom: 12,
  },
  content: {
    padding: 12,
  },
  message: {
    color: '#ffd700',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  stack: {
    color: '#888',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'monospace',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  reportButton: {
    backgroundColor: '#2a6abf',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#3a8aef',
  },
  reportButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  restartButton: {
    backgroundColor: '#1a7a3a',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  restartButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  dismissButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  dismissButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  reportFail: {
    color: '#e74c3c',
    fontSize: 11,
    marginTop: 10,
    fontStyle: 'italic',
  },
})
