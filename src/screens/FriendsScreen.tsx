import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuthStore } from '../store/authStore'
import {
  subscribeFriends,
  subscribeIncomingRequests,
  subscribeOutgoingRequests,
  sendFriendRequestCode,
  sendFriendRequestEmail,
  acceptFriendRequest,
  rejectFriendRequest,
  cancelFriendRequest,
  removeFriend,
  FriendEntry,
  FriendRequest,
} from '../networking/friends'
import { subscribeUserOnline } from '../networking/auth'

type Tab = 'requests' | 'friends'

export default function FriendsScreen({ navigation }: any) {
  const user = useAuthStore((s) => s.user)
  const uid = user?.uid ?? null
  const [tab, setTab] = useState<Tab>('requests')

  const [friends, setFriends] = useState<FriendEntry[]>([])
  const [incoming, setIncoming] = useState<FriendRequest[]>([])
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([])
  const [onlineMap, setOnlineMap] = useState<Record<string, boolean>>({})
  const [onlineUnsubs, setOnlineUnsubs] = useState<(() => void)[]>([])

  const [codeInput, setCodeInput] = useState('')
  const [emailInput, setEmailInput] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!uid) return
    const unsubs = [
      subscribeFriends(uid, setFriends),
      subscribeIncomingRequests(uid, setIncoming),
      subscribeOutgoingRequests(uid, setOutgoing),
    ]
    return () => unsubs.forEach((u) => u())
  }, [uid])

  const trackOnline = useCallback(() => {
    setOnlineUnsubs((prev) => {
      prev.forEach((u) => u())
      return []
    })

    const ids = friends.map((f) => f.uid)
    const subs = ids.map((fid) =>
      subscribeUserOnline(fid, (on) =>
        setOnlineMap((m) => ({ ...m, [fid]: on }))
      )
    )
    setOnlineUnsubs(subs)
    return subs
  }, [friends])

  useEffect(() => {
    const subs = trackOnline()
    return () => subs.forEach((u) => u())
  }, [friends.length])

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#ffd700" />
          <Text style={styles.mutedText}>Loading account...</Text>
        </View>
      </SafeAreaView>
    )
  }

  const pendingCount = incoming.length

  const runAdd = async (kind: 'code' | 'email') => {
    setBusy(true)
    try {
      if (kind === 'code') {
        if (codeInput.trim().length !== 6) {
          Alert.alert('Invalid', 'Friend code must be 6 characters')
          return
        }
        await sendFriendRequestCode(codeInput)
        Alert.alert('Request sent', 'Friend request sent.')
        setCodeInput('')
      } else {
        if (!/^\S+@\S+\.\S+$/.test(emailInput.trim())) {
          Alert.alert('Invalid', 'Enter a valid email address')
          return
        }
        await sendFriendRequestEmail(emailInput)
        Alert.alert('Request sent', 'Friend request sent.')
        setEmailInput('')
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not send request')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>FRIENDS</Text>
        <View style={styles.backSpacer} />
      </View>

      <View style={styles.body}>
        <View style={styles.leftCol}>
          <View style={styles.addCard}>
            <Text style={styles.cardLabel}>ADD A FRIEND</Text>
            <View style={styles.addRow}>
              <View style={styles.addField}>
                <Text style={styles.fieldHint}>FRIEND CODE</Text>
                <TextInput
                  style={styles.input}
                  value={codeInput}
                  onChangeText={setCodeInput}
                  placeholder="AB12CD"
                  placeholderTextColor="#888"
                  maxLength={6}
                  autoCapitalize="characters"
                />
              </View>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => runAdd('code')}
                disabled={busy}
                activeOpacity={0.7}
              >
                <Text style={styles.addBtnText}>ADD</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.addRow}>
              <View style={styles.addField}>
                <Text style={styles.fieldHint}>EMAIL</Text>
                <TextInput
                  style={styles.input}
                  value={emailInput}
                  onChangeText={setEmailInput}
                  placeholder="friend@email.com"
                  placeholderTextColor="#888"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                />
              </View>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => runAdd('email')}
                disabled={busy}
                activeOpacity={0.7}
              >
                <Text style={styles.addBtnText}>ADD</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.shareHint}>Your friend code: {user.friendCode ?? '—'} · found in Profile</Text>
          </View>
        </View>

        <View style={styles.rightCol}>
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tab, tab === 'requests' && styles.tabActive]}
              onPress={() => setTab('requests')}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabText, tab === 'requests' && styles.tabTextActive]}>
                Requests {pendingCount > 0 ? `(${pendingCount})` : ''}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, tab === 'friends' && styles.tabActive]}
              onPress={() => setTab('friends')}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabText, tab === 'friends' && styles.tabTextActive]}>
                Friends ({friends.length})
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.listCard}>
            {tab === 'requests' && (
              <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} bounces={false}>
                {incoming.length === 0 && outgoing.length === 0 && (
                  <Text style={styles.empty}>No requests. Add friends to play together!</Text>
                )}
                {incoming.map((r) => (
                  <View key={r.uid} style={styles.row}>
                    <Avatar photoURL={r.photoURL} name={r.name} />
                    <View style={styles.rowBody}>
                      <Text style={styles.rowName}>{r.name}</Text>
                      <Text style={styles.rowSub}>wants to be friends</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.actBtn, styles.acceptBtn]}
                      onPress={async () => {
                        try {
                          await acceptFriendRequest(r.uid)
                        } catch (e: any) {
                          Alert.alert('Error', e?.message ?? 'Failed')
                        }
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.acceptBtnText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actBtn, styles.cancelBtn]}
                      onPress={() => rejectFriendRequest(r.uid).catch(() => {})}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.cancelBtnText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                {outgoing.map((r) => (
                  <View key={r.uid} style={[styles.row, { opacity: 0.75 }]}>
                    <Avatar photoURL={r.photoURL} name={r.name} />
                    <View style={styles.rowBody}>
                      <Text style={styles.rowName}>{r.name}</Text>
                      <Text style={styles.rowSub}>Request pending...</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.actBtn, styles.cancelBtn]}
                      onPress={() => cancelFriendRequest(r.uid).catch(() => {})}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {tab === 'friends' && (
              <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} bounces={false}>
                {friends.length === 0 && (
                  <Text style={styles.empty}>No friends yet. Add someone by their friend code or email.</Text>
                )}
                {friends.map((f) => (
                  <View key={f.uid} style={styles.row}>
                    <Avatar photoURL={f.photoURL} name={f.name} />
                    <View style={styles.rowBody}>
                      <View style={styles.nameRow}>
                        <Text style={styles.rowName}>{f.name}</Text>
                        <View style={[styles.statusDot, onlineMap[f.uid] ? styles.statusOnline : styles.statusOffline]} />
                      </View>
                      <Text style={styles.rowSub}>
                        {onlineMap[f.uid] ? 'Online' : 'Offline'} · Code {f.friendCode}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.actBtn, styles.denyBtn]}
                      onPress={() => {
                        Alert.alert('Remove Friend', `Remove ${f.name}?`, [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Remove', style: 'destructive', onPress: () => removeFriend(f.uid).catch(() => {}) },
                        ])
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.denyBtnText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </View>
    </SafeAreaView>
  )
}

function Avatar({ photoURL, name }: { photoURL: string | null; name: string }) {
  if (photoURL) {
    return <Image source={{ uri: photoURL }} style={styles.avatarImg} />
  }
  return (
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>{(name || '?')[0]}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d4a24',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mutedText: {
    color: '#6abf8a',
    fontSize: 14,
    marginTop: 12,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  backBtn: {
    width: 100,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
  },
  backSpacer: {
    width: 100,
  },
  backBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  leftCol: {
    flex: 1,
  },
  rightCol: {
    flex: 1.2,
    gap: 8,
  },
  addCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  cardLabel: {
    color: '#ffd700',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginBottom: 8,
  },
  addField: {
    flex: 1,
  },
  fieldHint: {
    color: '#888',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#222',
    fontWeight: '600',
  },
  addBtn: {
    backgroundColor: '#1a7a3a',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: '#22a050',
  },
  addBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  shareHint: {
    color: '#888',
    fontSize: 10,
    marginTop: 2,
    fontWeight: '500',
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  tabActive: {
    backgroundColor: 'rgba(255,215,0,0.15)',
    borderColor: '#ffd700',
  },
  tabText: {
    color: '#aaa',
    fontSize: 12,
    fontWeight: '700',
  },
  tabTextActive: {
    color: '#ffd700',
  },
  listCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 8,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12,
    padding: 9,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#3498db',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  rowBody: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowName: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    color: '#888',
    fontSize: 10,
    marginTop: 2,
    fontWeight: '500',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusOnline: {
    backgroundColor: '#2ecc71',
  },
  statusOffline: {
    backgroundColor: '#666',
  },
  actBtn: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  acceptBtn: {
    backgroundColor: '#1a7a3a',
    borderColor: '#22a050',
  },
  acceptBtnText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  cancelBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.25)',
  },
  cancelBtnText: {
    color: '#ccc',
    fontSize: 11,
    fontWeight: '800',
  },
  denyBtn: {
    backgroundColor: '#8b1a1a',
    borderColor: '#ff6b6b',
  },
  denyBtnText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  empty: {
    color: '#888',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 24,
    fontWeight: '500',
  },
})