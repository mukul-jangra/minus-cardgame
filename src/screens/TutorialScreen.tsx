import React, { useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  StatusBar,
} from 'react-native'
import { SUIT_COLORS, Suit } from '../game/types'

const SECTIONS = [
  {
    id: 'overview',
    title: 'Overview',
    content: `Callbreak is a trick-taking card game for 2 or 4 players. Players bid how many tricks they'll win, then play 13 rounds to try to make their bid.`,
  },
  {
    id: 'cards',
    title: 'The Cards',
    content: `Standard 52-card deck. Each suit has 13 cards: 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K, A. Ace is highest, 2 is lowest.`,
  },
  {
    id: 'suits',
    title: 'Suits & Trump',
    content: `Four suits: Clubs, Diamonds, Hearts, Spades. All suits are EQUAL in value. One suit is chosen as TRUMP during bidding. Trump cards beat ALL non-trump cards. If no trump is chosen, Spades is the default trump.`,
  },
  {
    id: 'dealing',
    title: 'Dealing',
    content: `Phase 1: Each player gets 5 cards. Phase 2: After bidding, remaining 8 cards are dealt. Total: 13 cards per player.`,
  },
  {
    id: 'bidding',
    title: 'Bidding',
    content: `Starting from player right of dealer. Each player bids 5-13 tricks. Must bid higher than previous bid. Choose TRUMP suit with your bid. Can PASS instead of bidding. Highest bidder sets trump and leads first trick.`,
  },
  {
    id: 'finalbidding',
    title: 'Final Bidding',
    content: `After all cards are dealt, players bid again. Trump selector must bid at least their initial bid. Others can bid 2-13. No trump selection (already set). Highest final bidder wins the round.`,
  },
  {
    id: 'playing',
    title: 'Playing',
    content: `13 tricks are played. Winner of previous trick leads. Must follow suit if possible. If you have the led suit and can beat the current winner, you must play a higher led-suit card. If someone trumps because they cannot follow, later players still must play the original led suit if they have it. If can't follow suit: 2nd player must trump if able. Later players must beat current winner's trump if able. Highest card wins trick. Winner leads next trick.`,
  },
  {
    id: 'trump',
    title: 'How Trump Works',
    content: `TRUMP beats everything. Any trump card beats any non-trump card. Higher trump beats lower trump. If no trump played, highest card of led suit wins. Example: If Spades is trump and someone leads Hearts, even a 2 of Spades beats an Ace of Hearts.`,
  },
  {
    id: 'scoring',
    title: 'Scoring',
    content: `After 13 tricks: Make your bid = +bid points. Miss your bid = -bid points. First to target score (default 200) wins!`,
  },
  {
    id: 'tips',
    title: 'Tips',
    content: `Count cards as they're played. Save trump for important tricks. Watch what others bid. Lead strong suits early. Don't waste high trumps on small tricks.`,
  },
]

const SUITS = [
  { symbol: '♣', name: 'Clubs', color: SUIT_COLORS[Suit.Clubs] },
  { symbol: '♦', name: 'Diamonds', color: SUIT_COLORS[Suit.Diamonds] },
  { symbol: '♥', name: 'Hearts', color: SUIT_COLORS[Suit.Hearts] },
  { symbol: '♠', name: 'Spades', color: SUIT_COLORS[Suit.Spades] },
]

export default function TutorialScreen({ navigation }: any) {
  const [openId, setOpenId] = useState<string | null>('overview')

  const toggle = (id: string) => {
    setOpenId(openId === id ? null : id)
  }

  const header = (
    <>
      <Text style={styles.bigTitle}>MINUS CARD</Text>
      <Text style={styles.sub}>Card Game Rules</Text>

      <View style={styles.suitsBox}>
        <Text style={styles.suitsTitle}>SUITS</Text>
        <View style={styles.suitsRow}>
          {SUITS.map((s) => (
            <View key={s.name} style={styles.suitItem}>
              <Text style={[styles.suitSym, { color: s.color }]}>{s.symbol}</Text>
              <Text style={styles.suitName}>{s.name}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.note}>All suits are equal. Trump beats all.</Text>
      </View>
    </>
  )

  const footer = <Text style={styles.footer}>Good luck! ▲ back to menu</Text>

  return (
    <View style={styles.wrap}>
      <StatusBar barStyle="light-content" />

      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>HOW TO PLAY</Text>
        <View style={styles.spacer} />
      </View>

      <FlatList
        data={SECTIONS}
        keyExtractor={(s) => s.id}
        style={styles.list}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.item} onPress={() => toggle(item.id)} activeOpacity={0.8}>
            <View style={styles.itemHead}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.arrow}>{openId === item.id ? '-' : '+'}</Text>
            </View>
            {openId === item.id && <Text style={styles.itemBody}>{item.content}</Text>}
          </TouchableOpacity>
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#0d4a24' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0a3a1c',
  },
  back: { color: '#6abf8a', fontSize: 14, fontWeight: '600', width: 50 },
  spacer: { width: 50 },
  title: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 2 },
  list: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 40, flexGrow: 1 },
  bigTitle: { color: '#fff', fontSize: 32, fontWeight: '900', textAlign: 'center', marginTop: 20, letterSpacing: 4 },
  sub: { color: '#6abf8a', fontSize: 13, textAlign: 'center', marginBottom: 20, letterSpacing: 2 },
  suitsBox: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  suitsTitle: { color: '#ffd700', fontSize: 11, fontWeight: '800', letterSpacing: 2, textAlign: 'center', marginBottom: 10 },
  suitsRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 10 },
  suitItem: { alignItems: 'center' },
  suitSym: { fontSize: 24, fontWeight: '700' },
  suitName: { color: '#fff', fontSize: 10, marginTop: 2 },
  note: { color: '#888', fontSize: 10, textAlign: 'center', fontStyle: 'italic' },
  item: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  itemHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
  },
  itemTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  arrow: { color: '#ffd700', fontSize: 18, fontWeight: '700' },
  itemBody: {
    color: '#ccc',
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    paddingTop: 10,
  },
  footer: { color: '#6abf8a', fontSize: 13, textAlign: 'center', marginTop: 20, marginBottom: 20 },
})
