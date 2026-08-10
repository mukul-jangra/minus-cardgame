# Call Break — Game Rules (as implemented)

Source of truth: `src/game/gameEngine.ts`, `src/game/types.ts`, `src/game/ai.ts`.

## Setup

- 52-card deck. 4 players (configurable).
- Each player's final hand is 13 cards, dealt in two stages:
  1. **Initial deal**: 5 cards to each player, dealt face down.
  2. **Final deal**: remaining 8 cards to each player (so each hand ends with 13 total).
- Target score to win: **200 points** (configurable). `DEFAULT_TARGET_SCORE = 200`.

## Bidding (two rounds)

### 1. Initial bidding
- Starts from the player to the right of the dealer.
- Bid range: **5–13**. Must bid **higher** than the previous bid.
- The first bidder who bids (5+) becomes the **trump selector** and chooses the **trump suit** with their bid.
- Any player may **PASS** instead of bidding.
- After passing, a player cannot bid again in this round.

### 2. Final bidding (after the full deal)
- The **trump selector must bid at least their initial bid** (re-bid their minimum or higher).
- Other players can bid **2–13** (`MIN_FINAL_BID = 2`).
- No new trump selection — the trump suit is already set.
- The **highest final bidder** wins the round, sets (already holds) trump, and **leads the first trick**.

## Playing (13 tricks per round)

- 13 tricks are played per round.
- **Winner of the previous trick leads** the next trick.
- The highest bidder leads the first trick.
- The winner of the final trick leads the first trick of the next round.

### Card ranking within a trick
- Trump suit beats everything.
- Any trump beats any non-trump.
- Higher trump beats lower trump.
- If no trump is played, the highest card **of the led suit** wins.
- If a trump is led, only trumps (led suit) can compete; highest trump wins.

### Follow-suit rules (priority order, evaluated in `getLegalPlays`)

1. **Must follow suit if possible** — if you hold a card of the led suit, you must play one of them.
2. **If you can't follow suit**:
   - **2nd player** (2nd to act in the trick) must play a trump if able.
   - **Later players** must beat the current winner's trump if able (must play a higher trump when the current winner is a trump).
   - Otherwise any card may be played.
3. **Must Beat (option `mustBeat`, default ON)**: after following suit rules are applied, if you have a legal card that beats the current winner, you must play a beating card.
4. If a player is the **leader** (no cards on the table), all cards are legal.

Important: follow-suit always has priority. If diamonds are led and another player trumps because they have no diamonds, later players who still have diamonds must play diamonds. They do not switch to trump unless they cannot follow diamonds.

### Example matrix (trump = Diamonds, 8♦ led, you are 2nd player)

| Hand                    | Legal plays      | Reason                          |
|-------------------------|------------------|---------------------------------|
| `[6♦, 10♦]`             | `[10♦]`          | Must beat the 8♦                |
| `[6♦, 5♦]`              | `[6♦, 5♦]`        | Must still follow trump suit    |
| `[6♦, K♣]`              | `[6♦]`            | Must still follow trump suit    |
| `[K♣]` (no diamonds)    | `[K♣]`            | Can't follow → free             |
| `[6♦]` only             | `[6♦]`            | Only card                       |

Non-trump lead example (trump = Diamonds, 9♥ led, you are 2nd player, no hearts): `[2♦]` only → must play `2♦` (2nd player must trump if able).

## Scoring

- After all 13 tricks in a round:
  - **Made bid** (tricks won ≥ bid): `+bid` points.
  - **Missed bid** (tricks won < bid): `-bid` points.
- First player to reach **target score (default 200)** wins.
- Each round adds new score to previous totals (`score += delta`).

## Game Options (`GameOptions` in `types.ts`)

| Option        | Default  | Effect                                                    |
|---------------|----------|-----------------------------------------------------------|
| `mustBeat`    | `true`   | Must play a beating legal card when one exists                        |
| `bidWithSuit` | `true`   | Initial bids select the trump suit                        |
| `maxRounds`   | `0`      | 0 = play until target score; otherwise cap on rounds      |
| `numPlayers`  | `4`      | Player count (2–4 supported)                              |
| `aiDifficulty`| `medium` | AI strength: easy / medium / hard                         |

## Constants (`types.ts`)

- `MIN_BID = 5`, `MIN_FINAL_BID = 2`, `MAX_TRICKS = 13`
- `HAND_SIZE_INITIAL = 5`, `HAND_SIZE_TOTAL = 13`
- `DEFAULT_TARGET_SCORE = 200`
