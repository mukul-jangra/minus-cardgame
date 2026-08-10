import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Image,
  Alert,
  Platform,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuthStore } from '../store/authStore'
import { updateProfileName, signOutCurrent, signInWithGoogle } from '../networking/auth'

export default function ProfileScreen({ navigation }: any) {
  const user = useAuthStore((s) => s.user)
  const [name, setName] = useState(user?.name ?? '')
  const [saving, setSaving] = useState(false)
  const [signingIn, setSigningIn] = useState(false)

  if (!user) return null

  const saveName = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await updateProfileName(user.uid, name)
      Alert.alert('Saved', 'Display name updated.')
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Could not save')
    }
    setSaving(false)
  }

  const handleSignOut = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Sign out of Google?')) {
        signOutCurrent().catch(() => {})
      }
      return
    }
    Alert.alert('Sign out?', 'You will be signed in anonymously.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => signOutCurrent().catch(() => {}),
      },
    ])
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

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>PROFILE</Text>
        <View style={styles.backSpacer} />
      </View>

      <View style={styles.body}>
        <View style={styles.leftCol}>
          {user.photoURL ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(user.name || '?')[0]}</Text>
            </View>
          )}

          <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {user.isAnonymous ? 'Anonymous account' : user.email ?? ''}
          </Text>

          {!user.isAnonymous && user.friendCode && (
            <View style={styles.codeChip}>
              <Text style={styles.codeLabel}>YOUR FRIEND CODE</Text>
              <Text style={styles.codeValue}>{user.friendCode}</Text>
            </View>
          )}
          {user.isAnonymous && (
            <Text style={styles.anonHint}>
              Anonymous account. Sign in with Google for a persistent profile, avatar and friends.
            </Text>
          )}
        </View>

        <View style={styles.rightCol}>
          {user.isAnonymous ? (
            <View style={styles.nameCard}>
              <Text style={styles.cardLabel}>GOOGLE ACCOUNT</Text>
              <Text style={styles.anonDesc}>
                Sync your stats, keep your name and avatar, and play with friends across devices.
              </Text>
              <TouchableOpacity
                style={styles.googleBtn}
                onPress={handleGoogleSignIn}
                disabled={signingIn}
                activeOpacity={0.8}
              >
                <Text style={styles.googleBtnText}>
                  {signingIn ? 'SIGNING IN...' : '🔑 SIGN IN WITH GOOGLE'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.nameCard}>
              <Text style={styles.cardLabel}>DISPLAY NAME</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor="#888"
              />
              <TouchableOpacity style={styles.saveBtn} onPress={saveName} disabled={saving} activeOpacity={0.8}>
                <Text style={styles.saveBtnText}>{saving ? 'SAVING...' : 'SAVE NAME'}</Text>
              </TouchableOpacity>
            </View>
          )}

          {!user.isAnonymous && (
            <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut} activeOpacity={0.8}>
              <Text style={styles.signOutText}>🚪 SIGN OUT</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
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
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  leftCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 14,
  },
  rightCol: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#3498db',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  avatarImg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  avatarText: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '800',
  },
  name: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2,
  },
  sub: {
    color: '#888',
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 8,
  },
  codeChip: {
    backgroundColor: 'rgba(255,215,0,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.4)',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 7,
    alignItems: 'center',
    marginBottom: 10,
  },
  codeLabel: {
    color: '#ffd700',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 2,
  },
  codeValue: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 4,
  },
  anonHint: {
    color: '#888',
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: 8,
    lineHeight: 16,
    marginTop: 6,
  },
  anonDesc: {
    color: '#ccc',
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
    textAlign: 'center',
  },
  googleBtn: {
    backgroundColor: 'rgba(52,152,219,0.2)',
    borderRadius: 10,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(52,152,219,0.5)',
    alignItems: 'center',
  },
  googleBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  nameCard: {
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
  },
  cardLabel: {
    color: '#ffd700',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#222',
    marginBottom: 8,
  },
  saveBtn: {
    backgroundColor: '#1a7a3a',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#22a050',
  },
  saveBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  signOutBtn: {
    backgroundColor: '#8b1a1a',
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1.5,
    borderColor: '#ff6b6b',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  signOutText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
})