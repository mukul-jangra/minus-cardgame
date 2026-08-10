import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Image,
  Alert,
} from 'react-native'
import { useAuthStore } from '../store/authStore'
import { subscribeFriends, FriendEntry } from '../networking/friends'
import { sendInvite } from '../networking/invites'
import { subscribeUserOnline } from '../networking/auth'

interface Props {
  visible: boolean
  roomCode: string
  onClose: () => void
}

export default function FriendInviteModal({ visible, roomCode, onClose }: Props) {
  const user = useAuthStore((s) => s.user)
  const [friends, setFriends] = useState<FriendEntry[]>([])
  const [onlineMap, setOnlineMap] = useState<Record<string, boolean>>({})
  const [invited, setInvited] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!visible || !user) return
    setInvited({})
    const unsubs: (() => void)[] = []
    if (user.uid) unsubs.push(subscribeFriends(user.uid, setFriends))
    return () => unsubs.forEach((u) => u())
  }, [visible, user?.uid])

  useEffect(() => {
    if (!visible) return
    const unsubs = friends.map((f) =>
      subscribeUserOnline(f.uid, (on) => setOnlineMap((m) => ({ ...m, [f.uid]: on })))
    )
    return () => unsubs.forEach((u) => u())
  }, [visible, friends])

  const invite = async (friendUid: string, friendName: string) => {
    try {
      await sendInvite(roomCode, friendUid)
      setInvited((m) => ({ ...m, [friendUid]: true }))
      Alert.alert('Invited', `${friendName} has been invited to this room.`)
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not invite')
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>INVITE FRIENDS</Text>
          <Text style={styles.sub}>Room {roomCode} · online friends first</Text>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {friends.length === 0 && (
              <Text style={styles.empty}>No friends yet. Add friends from the Friends screen.</Text>
            )}
            {friends.map((f) => {
              const online = !!onlineMap[f.uid]
              return (
                <View key={f.uid} style={styles.row}>
                  {f.photoURL ? (
                    <Image source={{ uri: f.photoURL }} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatar, !online && styles.avatarOffline]}>
                      <Text style={styles.avatarText}>{(f.name || '?')[0]}</Text>
                    </View>
                  )}
                  <View style={styles.rowBody}>
                    <View style={styles.nameRow}>
                      <Text style={styles.rowName}>{f.name}</Text>
                      <View style={[styles.dot, online ? styles.dotOn : styles.dotOff]} />
                    </View>
                    <Text style={styles.rowSub}>{online ? 'Online' : 'Offline'}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.inviteBtn, invited[f.uid] && styles.invitedBtn]}
                    onPress={() => invite(f.uid, f.name)}
                    disabled={invited[f.uid]}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.inviteBtnText}>{invited[f.uid] ? 'Invited ✓' : 'Invite'}</Text>
                  </TouchableOpacity>
                </View>
              )
            })}
          </ScrollView>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.closeBtnText}>CLOSE</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheet: {
    width: 420,
    maxWidth: '92%',
    backgroundColor: '#123b21',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    maxHeight: '80%',
  },
  title: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
  },
  sub: {
    color: '#888',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  list: {
    maxHeight: 340,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 10,
    padding: 8,
    gap: 10,
    marginBottom: 8,
  },
  avatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#3498db',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOffline: {
    backgroundColor: '#666',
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
    fontSize: 11,
    marginTop: 2,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotOn: {
    backgroundColor: '#2ecc71',
  },
  dotOff: {
    backgroundColor: '#666',
  },
  inviteBtn: {
    backgroundColor: '#1a7a3a',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  invitedBtn: {
    backgroundColor: 'rgba(46,204,113,0.25)',
  },
  inviteBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  empty: {
    color: '#888',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 20,
  },
  closeBtn: {
    marginTop: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  closeBtnText: {
    color: '#6abf8a',
    fontSize: 13,
    fontWeight: '700',
  },
})