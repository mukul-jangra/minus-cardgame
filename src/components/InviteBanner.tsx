import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useAuthStore } from '../store/authStore'
import { subscribeInvites, acceptInvite, declineInvite, Invite } from '../networking/invites'
import { joinRoom } from '../networking/roomService'
import { db } from '../networking/firebaseConfig'

export default function InviteBanner() {
  const navigation = useNavigation<any>()
  const user = useAuthStore((s) => s.user)
  const [invites, setInvites] = useState<Invite[]>([])
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    if (!user?.uid) {
      setInvites([])
      return
    }
    return subscribeInvites(user.uid, setInvites)
  }, [user?.uid])

  if (invites.length === 0) return null
  const invite = invites[invites.length - 1]

  const join = async () => {
    if (joining) return
    setJoining(true)
    try {
      await acceptInvite(invite.roomCode)
      const me = useAuthStore.getState().user
      const name = me?.name ?? 'Player'
      const result = await joinRoom(db, invite.roomCode, name, me?.photoURL ?? null)
      if (!result) {
        Alert.alert('Room unavailable', 'The room is full or no longer exists.')
        setInvites([])
        return
      }
      setInvites((prev) => prev.filter((i) => i.roomCode !== invite.roomCode))
      navigation.navigate('Lobby', {
        mode: 'join',
        playerName: name,
        autoJoinCode: invite.roomCode,
        joinedBy: 'invite',
      })
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not join the room')
    } finally {
      setJoining(false)
    }
  }

  const dismiss = async () => {
    try {
      await declineInvite(invite.roomCode)
    } catch {
    }
    setInvites((prev) => prev.filter((i) => i.roomCode !== invite.roomCode))
  }

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View style={styles.card}>
        <View style={styles.textWrap}>
          <Text style={styles.text}>
            <Text style={styles.name}>{invite.fromName || 'A friend'}</Text>
            {' invited you to room '}
            <Text style={styles.code}>{invite.roomCode}</Text>
          </Text>
        </View>
        <TouchableOpacity style={styles.joinBtn} onPress={join} disabled={joining} activeOpacity={0.8}>
          <Text style={styles.joinBtnText}>{joining ? 'JOINING...' : 'JOIN'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.closeBtn} onPress={dismiss} disabled={joining} activeOpacity={0.7} accessibilityLabel="Dismiss invite">
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2000,
    alignItems: 'center',
    paddingTop: 14,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(13,26,46,0.95)',
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.5)',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
    maxWidth: 520,
  },
  textWrap: {
    flex: 1,
  },
  text: {
    color: '#ccc',
    fontSize: 13,
    fontWeight: '600',
  },
  name: {
    color: '#ffd700',
    fontWeight: '800',
  },
  code: {
    color: '#fff',
    fontWeight: '900',
    letterSpacing: 1,
  },
  joinBtn: {
    backgroundColor: '#1a7a3a',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#22a050',
  },
  joinBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  closeText: {
    color: '#bbb',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 15,
  },
})