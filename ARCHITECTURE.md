# Callbreak Game — Architecture Overview

## Tech Stack

- **Framework:** React Native (0.85.3) via Expo SDK 56
- **Language:** TypeScript (strict)
- **Navigation:** @react-navigation/native + native-stack
- **State Management:** Zustand
- **Backend (planned):** Firebase (online MP), LAN (same WiFi)
- **Bundler:** Metro (Expo)

---

## Directory Structure

```
callbreak-game/
├── index.ts                  # Entry point — registerRootComponent(App)
├── App.tsx                   # Root: NavigationContainer + Stack (Home, Game)
├── app.json                  # Expo config (landscape lock, icons)
├── tsconfig.json             # Extends expo/tsconfig.base, strict mode
├── package.json
├── AGENTS.md                 # Instructions for AI: use Expo v56 docs
├── CLAUDE.md                 # Points to AGENTS.md
├── ARCHITECTURE.md           # ← This file
├── LICENSE
├── .gitignore
├── .claude/settings.json
├── assets/
│   ├── icon.png
│   ├── splash-icon.png
│   ├── favicon.png
│   ├── android-icon-foreground.png
│   ├── android-icon-background.png
│   └── android-icon-monochrome.png
├── dist/                     # Expo build output
├── node_modules/
└── src/
    ├── ads/                  # Empty — placeholder for ad integration
    ├── networking/           # Empty — placeholder for LAN/online MP
    ├── screens/
    │   ├── HomeScreen.tsx    # Main menu: name input, target score, options, start
    │   └── GameScreen.tsx    # Full game UI: table, hand, trick, bidding, overlays
    ├── components/
    │   ├── CardView.tsx      # Single card render (face-up/down, sizes)
    │   ├── PlayerHand.tsx    # Horizontal scrollable hand of cards
    │   ├── TrickArea.tsx     # Center felt showing current trick cards
    │   ├── BidPanel.tsx      # Bid stepper + suit picker + pass/confirm
    │   └── ScoreBoard.tsx    # Compact score header (round, target, player scores)
    ├── game/
    │   ├── types.ts          # All types, enums, constants
    │   ├── deck.ts           # Deck creation, shuffle, deal, sort, trick eval
    │   ├── gameEngine.ts     # Pure functions: game lifecycle, bids, play, scoring
    │   └── ai.ts             # AI bidding & card-play logic
    ├── store/
    │   └── gameStore.ts      # Zustand store: state + actions + AI turn loop
    └── utils/
        └── soundManager.ts   # Vibration-based haptic feedback
```

---

## Game Flow (Phases)

```
waiting → bidding → drawing → playing ──→ round_end → (loop) → game_over
                        └→ final_bidding ──┘
```

| Phase | Description |
|-------|-------------|
| `waiting` | Lobby before game starts. Options configurable. |
| `bidding` | 4 players bid 5–13 with a trump suit. Highest bid wins. Pass allowed. |
| `drawing` | Remaining cards dealt (initial 5 → full 13). |
| `final_bidding` | If no one bid initially, all players bid tricks (no trump). |
| `playing` | 13 tricks. Highest bidder leads. Must follow suit. |
| `round_end` | Round scores shown. Auto-advance or manual continue. |
| `game_over` | Winner announced when target score or max rounds reached. |

---

## Core Types (`src/game/types.ts`)

- **`Suit`** — Clubs, Diamonds, Hearts, Spades
- **`Rank`** — 2–14 (Ace high)
- **`Card`** — `{ suit, rank }`
- **`Trick`** — `{ cards: {playerId, card}[], leadSuit, winnerId }`
- **`Bid`** — `{ playerId, amount, trumpSuit }`
- **`GamePhase`** — Union of 8 phases
- **`PlayerState`** — id, name, hand, bid, tricksWon, score, isAI
- **`RoundState`** — dealer, trump, bids, tricks, currentPlayer, etc.
- **`GameState`** — phase, players, currentRound, completedRounds, options, logs
- **Constants:** MIN_BID=5, MAX_TRICKS=13, HAND_SIZE_INITIAL=5, HAND_SIZE_TOTAL=13, NUM_PLAYERS=4, DEFAULT_TARGET_SCORE=200

---

## Game Engine (`src/game/gameEngine.ts`)

All functions are **pure** — they take `GameState` and return a new state.

| Function | Purpose |
|----------|---------|
| `createInitialGameState()` | 4 players (1 human + 3 AI) |
| `startNewRound()` | Shuffle, deal 5 cards, set dealer |
| `placeBid()` | Place bid with trump suit |
| `passBid()` | Pass in bidding phase |
| `drawCards()` | Deal remaining 8 cards per player |
| `finalBid()` | Bid without trump (fallback) |
| `playCard()` | Play a card, evaluate trick, advance |
| `scoreRound()` | Calculate round scores (make bid = +bid, miss = -bid) |
| `isValidBid()` | Validate bid amount and turn |
| `getLegalPlays()` | Get playable card indices (follow suit, must-beat) |
| `isCardBetter()` | Compare two cards (trump, lead suit, rank) |

---

## AI (`src/game/ai.ts`)

| Function | Purpose |
|----------|---------|
| `aiBid()` | Estimate hand strength per suit → choose bid |
| `aiPassBid()` | Decide whether to pass |
| `aiFinalBid()` | Bid in no-trump final round |
| `aiPlayCard()` | Lead strongest non-trump or follow weakly |
| `processAITurn()` | Dispatch AI action based on phase |

AI strategy:
- **Bidding:** Analyzes suit strength (high cards, length), estimates tricks
- **Leading:** Plays highest non-trump, then low cards
- **Following:** Tries to beat current winner cheaply; if can't, plays lowest

---

## State Store (`src/store/gameStore.ts`)

Zustand store extending `GameState`. Key actions:

| Action | Trigger | Effect |
|--------|---------|--------|
| `initGame()` | HomeScreen | Reset state |
| `startGame()` | Start button | Begin round 1 |
| `handleBid()` | BidPanel → human | Place bid, trigger AI bidding |
| `handlePass()` | BidPanel → human | Pass, trigger AI bidding |
| `handleFinalBid()` | BidPanel → human | Final bid, start play |
| `handlePlayCard()` | PlayerHand tap | Set `pendingPlay` for animation |
| `resolvePlay()` | After fly anim ends | Execute playCard, score, next round |
| `nextRound()` | Continue button | Start next round |
| `resetGame()` | Main Menu | Back to waiting |

**AI Turn Loop:** `processAITurns()` runs after human actions via `setTimeout`. It processes all consecutive AI turns synchronously (up to 20 iterations), then dispatches to the store.

**Pending Play System:** Human tapping a card sets `pendingPlay` → `GameScreen` animates a flying card → `resolvePlay()` executes the actual `playCard()`.

---

## Screens

### HomeScreen
- Player name input
- Target score input (default 200)
- "Play vs AI" button → starts game
- LAN Multiplayer (coming soon)
- Online Multiplayer (coming soon)
- Brief rules text

### GameScreen
- **Waiting/Lobby:** Shows players, must-beat toggle, bid-with-suit toggle, max rounds selector
- **Game Over:** Winner display, play again / main menu
- **Active Game:** 4-player table layout:
  - Player 0 (human) — bottom hand
  - Player 1 — left side
  - Player 2 — top center
  - Player 3 — right side
- Center: TrickArea (green felt, cards in diamond layout)
- Bottom: PlayerHand (scrollable) + BidPanel when appropriate
- **Overlays:**
  - Trump reveal animation (spring scale)
  - Trick winner flash (gold border)
  - Card fly animation (pending → center)
  - Round end score card
- **Bid timer:** 15s countdown bar → auto-pass/final-bid

---

## Components

### CardView
- Responsive sizing (normal/small/tiny) based on screen
- Face-down: blue back with pattern
- Face-up: white/red tint, rank + suit corners, center symbol
- Highlighted (legal play) lifts card up with gold shadow
- Disabled: 45% opacity

### PlayerHand
- Horizontal ScrollView of cards
- Highlights legal plays
- Dims pending (selected) card
- Optional overlap (negative marginRight)

### TrickArea
- Green felt rectangle with rounded corners
- Cards positioned in diamond pattern (bottom → right → left → top)
- Each card shows rank + suit + player color dot
- Trump suit indicator in corner

### BidPanel
- Suit selector row (4 suits — tap to pick)
- Stepper (− / value / +) for bid amount (5–13)
- Open bid mode: Pass + Bid buttons
- Final bid mode: Bid only (no trump, no pass)

### ScoreBoard
- Compact bar: "R{round} | Target: {score}" + per-player score/bid/tricks

---

## Sound / Haptics (`src/utils/soundManager.ts`)

Uses `Vibration` API since native sound libraries are complex:
- `playCardSound()` → light vibration (15ms)
- `playTrumpReveal()` → medium vibration (30ms)
- `playTrickWin()` → medium vibration (30ms)
- `playRoundEnd()` → heavy vibration (50ms)

---

## Placeholder Directories

- `src/ads/` — empty, for future ad integration
- `src/networking/` — empty, for future LAN (same WiFi) and online (Firebase) multiplayer

---

## Key Constants

| Constant | Value |
|----------|-------|
| `NUM_PLAYERS` | 4 |
| `MIN_BID` | 5 |
| `MAX_TRICKS` | 13 |
| `HAND_SIZE_INITIAL` | 5 |
| `HAND_SIZE_TOTAL` | 13 |
| `DEFAULT_TARGET_SCORE` | 200 |
| `PLAYER_COLORS` | `[#3498db, #e74c3c, #2ecc71, #f39c12]` |
