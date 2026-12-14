# Speed Mini-Game — Engine Spec & Rulings

Status: **implemented** (2026-12-13). Resident Evil: Mercenaries, **Game Mode 3**
(RE5 rulebook pp. 33–35). A fast 2-player race, 2–5 minutes.

## Sources (authority order)

1. `docs/rules/mercenaries/RE5_Rulebook.pdf` — the official Bandai manual,
   "(Game Mode 3) Speed Mini-Game" (printed pp. 33–35). Clean text extraction in
   `speed_pages.txt` (PDF pages 16–18 of the spread). The printed mini-game rules
   are loose; the digital interpretations below are documented as rulings R1–R9.
2. Card ids/counts cross-checked against the Mercenaries card data
   (`game-core/src/data/mercenaries.ts`).

## What the mode is (and is not)

- **2 players only.** Setup throws for any other count.
- **NO Characters, NO Resource Area, NO Buy phase, NO XP, NO Skills.** The
  rulebook: *"Players will ignore all effects for this Game Mode."* Every card
  effect is ignored; only the printed Ammo Requirement / Damage / Health numbers
  matter.
- Each player has a private **20-card Inventory** (Ammo + Weapons), a **Hand**, a
  **Discard Pile**, and a side area of **Defeated Infected**.
- A shared central **Mansion Area** holds **TWO face-down 10-card stacks**; the top
  card of each is revealed face-up.

## Setup (rulebook p. 34)

**Mansion — 20 cards**, shuffled then split into two 10-card stacks:

| Card | id | Count | Health |
|------|----|-------|--------|
| Venomous Snake | ma-087 | 3 | 10 |
| Town Majini | ma-073 | 3 | 10 |
| Los Ganados (Female) | ma-084 | 3 | 10 |
| Town Majini (Shovel) | ma-074 | 2 | 20 |
| Los Ganados (Handscythe) | ma-093 | 3 | 20 |
| Los Illuminados (Bow) | ma-096 | 3 | 30 |
| Los Illuminados (Shield) | ma-081 | 1 | 30 |
| Big Man Majini | ma-079 | 2 | 40 |

Total Mansion Health = 390.

**Each player's Inventory — 20 cards**, shuffled:

| Card | id | Count | Ammo Req | Damage |
|------|----|-------|----------|--------|
| Ammo x10 | am-005 | 5 | — | — |
| Ammo x20 | am-006 | 4 | — | — |
| Ammo x30 | am-007 | 2 | — | — |
| Custom Standard Sidearm | we-049 | 4 | 20 | 10 |
| Custom Pump-Action Shotgun | we-044 | 2 | 40 | 30 |
| Custom Lightning Hawk | we-046 | 1 | 40 | 40 |
| Custom Full-Bore Machine Gun | we-045 | 2 | 30 | 20 |

Total weapon Damage per player = 180; total Ammo Requirement = 260; total Ammo
available = 190. So a player must Reload at least 3 times to fire every weapon,
and can never Defeat all 20 Infected (390 HP) with 180 Damage — the race is about
emptying your 20 cards efficiently, not clearing the Mansion.

Each player draws an opening Hand of 5.

## Rules rulings (R1–R9)

The printed rules leave several points ambiguous; these are the documented digital
interpretations. They mirror the header of `game-core/src/engine/speedMiniGame.ts`.

- **R1 — Shared mansions.** *"each flip over the top card of each of the Mansions"*
  + *"turn over the next Infected in the same Mansion"* ⇒ TWO shared face-up
  stacks. Either player may Defeat either revealed Infected; on Defeat the next
  card of THAT stack is revealed.
- **R2 — Simultaneous turns.** *"Players will perform their turns simultaneously"*
  ⇒ no turn gating: either seat may act at any time and each action resolves
  atomically. The game ends the instant a player has played every card (Hand AND
  Inventory empty), checked after every action.
- **R3 — An attack MUST Defeat.** Total Weapon Damage ≥ target Health. One Weapon
  may overkill; a 2nd Weapon is allowed only if the 1st alone is insufficient
  (*"may not play a 2nd Weapon unless it is required to Defeat"*). Max 2 Weapons
  (40 + 30 = 70 ≥ the 40-HP max, so 2 always suffice when affordable).
- **R4 — Ammo.** Play Ammo cards from Hand to pay the Weapons' total Ammo
  Requirement; overpay is allowed (*"Players can 'overpay' and play too much
  Ammunition if they wish"*). An active Reload Counter adds +30 toward that attack.
  Ammo does NOT carry over (unused ammo / the +30 are spent on the attack).
- **R5 — Draw.** Draw up to 5 from Inventory ONLY after a Defeat (and the initial
  5). Draws never auto-reshuffle the Discard — the Mulligan is the only reshuffle.
- **R6 — Mulligan.** Allowed when the Hand is all-Ammunition or all-Weapons
  (printed rule), OR — anti-deadlock extension — when no defeating attack is
  possible on either revealed Infected with the current Hand. Shuffle Hand +
  Discard into Inventory, then draw a new Hand of 5.
- **R7 — Reload Counter.** Allowed when at least one Weapon is in Hand but NONE is
  affordable from the Ammo in Hand (+ active bonus), and no bonus is already
  active. Gain 1 counter (cumulative, −1 Decoration each at scoring) and an active
  +30 charge consumed by the next attack.
- **R8 — Scoring.** Each Defeated Infected is worth `floor(Health / 10)`
  Decorations (NOT its printed Decoration value). Each Reload Counter taken is −1.
  Each card left in Hand + Inventory at game end is −1. Highest total wins; equal
  totals tie.
- **R9 — Termination guard.** The game ALSO ends when both Mansions are exhausted
  (no revealed Infected and no face-down cards left). Because a Mulligan recycles
  played Weapons, the 20 Infected can all be Defeated before a player empties
  their 20 cards; with no target left, remaining cards could never be played.
  Normal play ends via R8 (emptying cards) first; R9 only guards this edge.
  Leftover cards are still penalized.

## Engine architecture

Speed is a **self-contained state machine** (`engine/speedMiniGame.ts`: its own
`SpeedGameState` + reducer), independent of the main turn/explore/buy machinery,
because the mode uses none of those systems.

It is surfaced as a **scenario** (`speedMini`, `ScenarioId` + `SCENARIOS` entry,
`speedMini?: boolean` on `ScenarioDef`). It therefore flows through
`createRoom` / `setScenario` / `host.start` / hotseat with **no new mode flag,
setter, protocol message, or ws case**. `GameSetup.speedMiniMode` also forces it on
any setup.

The wrapper `GameState` embeds `speedMini: SpeedGameState`:

- Main `seats` = 2 minimal stubs (hp 100; decorations mirror the Speed score).
- Main `cards {}` is EMPTY (secrecy — instance ids encode cardIds), `marketPiles
  {}`, `mansionDeck []`.
- `phase` 'main' → 'gameOver'; `turnNumber` stays 0 (so `startTurnIfReady` is a
  no-op); `endReason` 'speedMini'.

**activeSeat ALTERNATION** reconciles simultaneous turns (R2) with the sequential
machinery: after every applied action the wrapper flips `activeSeat`. The server's
`advanceBots` steps a bot once per human action; hotseat passes the device per
action; bot-vs-bot runs to completion within budget. **Zero `ws.ts` logic changes**
— `seatAwaitingAction` returns `activeSeat` (no prompts/draft). Legality is NOT
gated on `activeSeat` (either seat may act, R2); the seat-authority check still
applies (you may only send actions for your own seat).

**Secrecy:** `sanitize` scrubs the `speedMini` sub-structure — hides the other
seat's hand/inventory and both face-down decks, keeps revealed/discard/defeated/
viewer-hand, and REMOVES hidden instance ids from the `speedMini.cards` map.

**Bot policy** (`ai/speedPolicy.ts`): attack > reload > mulligan, with a
minimal-ammo subset search. Exactly 2 players.

## Tests

- `engine/speedMiniGame.test.ts` — 24 pure-rules tests (R1–R9).
- `engine/speedIntegration.test.ts` — 10 wrapper/secrecy/win tests.
- `ai/soak.test.ts` — dedicated 2-bot Speed soak to a natural end (Speed is
  excluded from the 4-bot conservation soak; it has no main zones/turns).
- `server/src/speedMini.test.ts` — 5 room→host→bot-stepping→completion tests.
- `client/src/ui/SpeedMiniBoard.test.tsx` — 6 UI tests.
