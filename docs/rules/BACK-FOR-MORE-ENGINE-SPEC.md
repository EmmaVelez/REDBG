# BACK FOR MORE (RE6 fan expansion) — Engine Spec

Status: **SPEC — nothing engine-side implemented yet.** Card data and art are
done (`game-core/src/data/backForMore.ts`, 229 cards + the Albert promo). This
document defines the rules model, state changes, effect kinds and scenario data
so the mechanics can be built in slices without rework.

Sources (authority order):

1. `docs/rules/back-for-more_rulebook.txt` — transcription of the scanned
   `Back For More Rulebook v2.pdf` (all 48 pages reviewed). This is the primary
   source; page numbers below are book pages.
2. `game-core/src/data/backForMore.ts` + the 229 card faces in
   `game-core/src/data/CARD-ART/` — printed text/stats.
3. The existing engine specs (`ALLIANCE-ENGINE-SPEC.md`,
   `MERCENARIES-ENGINE-SPEC.md`) for consistency of patterns.

Scope confirmed with Manny (2026-12-09): **spec → foundation → campaign**.
Not in this pass: art, card data, lobby UI polish.

---

## 1. What the expansion adds

- **229 cards**: 25 Characters (incl. 2 Civilian cards), 17 Actions, 27 Weapons
  (26 set + the WE-008 promo), 3 Items, 3 Ammo, 30 Campaign Skills, 24
  Locations, 101 Mansion (Infected / Events / Items).
- **Co-Op Story Mode** (the set's focus): team survival, variable Rounds,
  2 (or 4) safe Rounds, mandatory Explore from Round 3, all-lose on any
  permanent defeat, all-win on BOSS defeat.
- **Campaigns**: 4 campaigns × 3 Chapters = **12 scenarios**, each with its own
  Resource setup, Mansion parts, Location pair, BOSS, Side cards and Basic
  Infected scaling. Campaign Skills bought with Skill Points between Chapters.
- **New mechanics**: Assist, Locations, Countdown Area, Campaign Skills,
  Basic Infected scaling, Final Battle.
- **Classic/Mercenary support**: 3 Classic Resource setups, 3 Mansion setups
  (incl. the Mutation Mayhem randomizer), 2 Combo Bonus + 3 Time Bonus cards for
  Mercenary Mode.

The 17 existing hand-implemented customs (`b4m-ch-002..012,015..018`,
`b4m-we-008p`, `b4m-we-025`) stay in `custom.ts`; everything else is data-only
until this spec is implemented.

---

## 2. Data model changes

### 2.1 Card types

Extend `CardType`:

```ts
export type CardType =
  | 'character' | 'weapon' | 'action' | 'item' | 'ammunition' | 'infected'
  | 'event' | 'token' | 'counter' | 'location' | 'skill'
  | 'campaignSkill'   // NEW
  | 'b4mLocation';    // NEW (distinct from the fan `location` board cards)
```

`CardDef['set']` += `'b4m'` (currently the data uses `set: 'custom'`; switch to
`'b4m'` so scenario pools can reason about provenance).

`BackForMoreCardDef` already carries `printedCode`; rename
`skillLevel` → `decorationRequirement` (done in the data pass) and add:

```ts
interface BackForMoreCardDef extends Omit<CardDef, 'type'> {
  type: BackForMoreType;
  printedCode?: string;
  skillPointCost?: number;      // campaign skill
  decorationRequirement?: number; // campaign skill (shield badge)
  assist?: AssistEffect;        // AC-003/017, WE-016/019
}

interface AssistEffect {
  /** Timing window during which the Assist may be used. */
  readonly when: 'infectedRevealed';
  /** Printed cost paid from the hand. */
  readonly cost: 'trashSelf' | 'discardSelf';
  /** Effect applied to the exploring player's battle. */
  readonly effect: AssistOutcome;
}

type AssistOutcome =
  | { kind: 'bottomRevealedIfTougher' }        // AC-003
  | { kind: 'topRevealedNoDamage' }            // AC-017
  | { kind: 'explorePlusDamage'; amount: 10 }; // WE-016 / WE-019
```

Only four cards have Assist in the set; the four outcomes above cover them.

### 2.2 Character abilities

The 10 new character cards need `abilities` like the existing customs. The
campaign references **Ada (CH-019/020/021)**, **Agent (CH-022)**,
**Carla (CH-023)** and the **Civilians (CH-024/025)**, so those must be
implemented before the Ada campaign is playable. New ability kinds only where
the printed text has no existing equivalent.

### 2.3 Campaign Skill effects

Implemented as pure helpers in `engine/campaignSkills.ts` (no new
`campaignSkillEffects` union): a Skill is **always active while the Decoration
Requirement is met** (no XP), checked against the controlling Character's total
attached Decorations, exactly like Character Level gates. The explore-damage
family is a single `b4mCampaignExploreDamage(state, seat, weaponDefs)` call
added to both the reducer and the picker preview, so the shown total matches.

Wired (24 of 30):

- **Weapon Mastery pairs (12 kinds + 6 Lv.2 upgrades live):** CS-001/002
  Assault Rifle, CS-005/006 Crossbow (printed `weaponType: "bow"`), CS-013/014
  Handgun/Pistol, CS-018/019 Knife/Melee, CS-023/024 Rifle, CS-027/028 Shotgun.
  Lv.1 = +5 only when EVERY weapon matches; Lv.2 = +5 with any match, +10 when
  every weapon matches.
- **Explore damage:** CS-012 Grenade Power Up (+5 with any Explosive), CS-016
  Limit Breaker (+5 explore, +1 end-of-turn card), CS-021 Piercing (+10 when
  Damage spills into the Countdown Area), CS-025 Rock Steady (+5 per 5
  Inventory cards), CS-026 Shooting Wild (+5 with 2 Weapon types, +10 at 3+).
- **Damage reduction:** CS-007 Defense Lv.1 (first Infected hit each of your
  turns -10, latched per turn), CS-020 Pharmacist (-10 after an Item healed you
  this turn).
- **Economy/position:** CS-003 Blitz Play (+10 while strictly lowest
  Decorations; removes itself at 6 Decorations), CS-011 Go For Broke! (+10 Gold
  on Defeat).
- **Passive/Assist:** CS-008 Defense Lv.2 (+20 Maximum Health at setup), CS-017
  Lone Wolf (blocks Assist in both directions), CS-029 Team Up (draw 1 on the
  first Assist each Round).
- **Remaining hooks:** CS-004 Breakout (once-per-game optional bottom-on-reveal,
  offered before combat), CS-009 Eagle Eye (end-of-turn Mansion peek, +1 card on
  any existing peek), CS-010 Field Medic (Item heal also heals the lowest missing
  other Character for 10), CS-015 Item Drop Increase (after a Defeat: shuffle a
  Resource Pile or shuffle the Discard Pile into the Inventory), CS-022 Quick
  Reload (free action: discard a hand card, return an Ammunition from the Discard
  Pile), CS-030 Time Bonus + (M7 Mercenaries).

All 30 Skills now have effect hooks.

Tests: `engine/campaignSkills.test.ts` (5: gating/purchase/carry-over) and
`engine/campaignSkillEffects.test.ts` (22: the wired hooks above).

### 2.4 Scenario data

Extend `ScenarioDef` (new optional block; existing scenarios unaffected):

```ts
interface B4mScenarioDef extends ScenarioDef {
  readonly b4m: {
    readonly mode: 'coop' | 'classic' | 'mercenary';
    readonly campaign?: 'jake' | 'chris' | 'leon' | 'ada';
    readonly chapter?: 1 | 2 | 3;
    readonly resourceSetup: 'javoHunter' | 'zombieHunter';
    readonly mansion: {
      readonly core: CardCount[];
      readonly partA: CardCount[];
      readonly partB: CardCount[];
      readonly side?: CardCount[];
      readonly locationA: string;   // b4m-lo-* id
      readonly locationB: string;   // b4m-lo-* id
      /** Basic Infected: 2 copies +2 per Player beyond the first, capped at 6. */
      readonly basicInfected?: { readonly cardId: string };
    };
    readonly boss: string;          // win condition Infected id
    readonly safeRounds: number;    // 2 (coop), 4 with Easy Mode
    readonly startingDeck: CardCount[];
    /** Chapter-specific setup/notes, e.g. Leon 3 adds Rocket Launcher. */
    readonly extraResourceCards?: Array<{ pileId: string; cardIds: string[] }>;
  };
}
```

`CardCount = { cardId: string; count: number }`.

Classic B4M setups use only `piles` + `mansionCards` (plus the new
`basicInfected`) and `mode: 'classic' | 'mercenary'`.

---

## 3. Board zones & state

Add to `GameState` (namespaced to avoid colliding with the fan `locations`
field):

```ts
readonly b4mRound?: {
  readonly number: number;
  readonly safeRounds: number;
  /** round number from which every Player must Explore at least once. */
  readonly mandatoryFrom: number;
  readonly exploredThisTurn: readonly number[]; // seats that explored
};

readonly b4mMansion?: {
  /** Which stack the next reveal comes from. The physical deck is flat; this
   *  records the Core-A / Location-B / Core-B structure. */
  readonly phase: 'partA' | 'locationB' | 'partB' | 'finalBattle';
  readonly partA: readonly string[]; // remaining, top = 0
  readonly partB: readonly string[];
  readonly side: readonly string[];  // Side cards, outside the game
  readonly locationA: string;        // instance id currently in play
  readonly locationB?: string;       // instance id (until revealed)
  readonly removedMansion?: boolean; // LO-006 removes the Mansion
};

readonly b4mActiveLocation?: {
  readonly instanceId: string;
  readonly cardId: string;
  readonly counters: Readonly<Record<string, number>>; // e.g. flood/corrupted
};

readonly b4mCountdown?: readonly {
  readonly instanceId: string;
  readonly cardId: string;
  readonly timeCounters: number;
  readonly damage: number;
  readonly revealed: boolean; // 0 counters at an explore
}[];

readonly b4mCivilians?: readonly {
  readonly seat: number;          // owner (the Location controller)
  readonly hp: number;
  readonly rescued: boolean;
  readonly locationInstanceId: string;
  readonly sourceCardId: string;  // CH-024 or CH-025
}[];
```

`PlayerState` +=:

```ts
readonly campaignSkills?: readonly string[]; // card ids (CS-*)
```

Campaign progression (Skill Points, purchases, chapter index) lives **outside**
a single game: the room/server owns it and passes the resulting
`campaignSkills` / `campaignPoints` through `GameSetup`. A game only needs the
resulting skill ids. The Chapter is derived from the scenario id.

> Reuse note: `GameState.locationDeck` / `GameState.locations` are the *fan
> Locations* feature from the Unofficial Expansion and are unrelated. Keep the
> `b4m*` prefix for everything new.

---

## 4. Rule mechanics

### 4.1 Basic Infected scaling (p.27)

Mansion lists use **"2-6"**: `copies = min(2 + 2 × (players − 1), 6)`.
Only the entry flagged `basicInfected` scales; every other count is literal.
Setup expands the count into instances like any other Mansion card.

### 4.2 Mansion preparation (p.28)

Given `core`, `partA`, `partB`, `locationA`, `locationB`:

1. Build + shuffle all `core` instances, split into two equal halves.
2. `partA` + half 1 → shuffle → stack **A**.
3. `partB` + half 2 → shuffle → stack **B**.
4. Mansion order (top → bottom): `stack A`, `Location B` (face down),
   `stack B`. Location A starts face up as the active Location.
5. `side` cards go to `b4mMansion.side` and never enter the deck.
6. `basicInfected` instances are added to `core` before step 1 (rulebook:
   "Mansion setups will include Infected with amounts stated as 2-6").
7. The BOSS is wherever the list puts it (usually Part B); it is not special
   beyond `boss` being the win condition when defeated.

Revealing **Location B** during an Explore: apply its "When this Location is
Revealed" effect, replace Location A (remove it from the game), no battle and
no damage for that reveal. Enter `phase: 'partB'` when the next reveal would
come from stack B.

### 4.3 Location cards (p.28)

A `b4mLocation` reveal never deals damage. On reveal:

1. Resolve "When this Location is Revealed" (if any).
2. Set `b4mActiveLocation`; move the previous Location to `removed`.

Locations cannot be removed by any other effect. Their ongoing effects are
implemented as `locationEffects` (see §5).

### 4.4 Countdown Area (p.29–30)

- **Start of each Player's turn:** remove 1 Time Counter from every Countdown
  card. Skip this for a seat whose Character is face down.
- **When a Character Explores:** every Countdown card with `timeCounters === 0`
  is *Revealed* for that battle. Resolve these together with the normal Mansion
  reveal (see §4.10).
- If a revealed Countdown Infected is not defeated it deals damage and goes to
  the bottom of the Mansion (normal rule).
- **Excess damage:** after all revealed Infected are defeated, any leftover
  damage may be assigned to Countdown Infected (persistent `damage`).
  Defeated Countdown Infected are removed from the Countdown Area and attached
  to the exploring Character as normal.
- **Battling:** Countdown Infected count as battled for "when Battling / when
  an Infected is Revealed / not Defeated" effects even when not damaged.
- **Insertion effects** keep any existing damage: an Infected that goes into
  Countdown from "revealed and not defeated" keeps its damage counters.
- `timeCounters` may be set by card text (e.g. 4, or `Decorations + 1`), and
  LO-006 puts the Final Battle Ustanak back with one fewer counter each time.
- **Chapter 3 Final Battle summons are implemented**
  (`b4mLocationDefeatEffects` / `b4mResolveCountdownLeavers`):
  LO-006 (3 Ustanaks, Mansion removed), LO-012 (Haos + Side cards shuffled in),
  LO-018 (3 Simmons + Lightning Rod), LO-024 (90+ Health Carla Spore or empty
  Mansion). A not-Defeated Final Battle BOSS returns to the Countdown Area
  instead of the Mansion; LO-024 also tracks Corrupted Counters and buffs
  Carla Spore by +10 Health each.

### 4.5 Assist (p.27)

- Assist effects are usable **only on another Player's turn**.
- **Implemented (M3):** after the first Infected of an Explore is Revealed and
  before damage is assigned, the Explore is parked (`GameState.b4mAssistAsk`)
  and each OTHER seat holding a card with `when: 'infectedRevealed'` is offered
  the `b4mAssist` prompt in seat order (`engine/backForMore.ts`:
  `b4mAssistPromptFor` / `b4mPayAssistCost` / `b4mEligibleAssistSeats`). The
  four printed Assist cards are AC-003 Assault or Assist, AC-017 Last Stand,
  WE-016 Combat Gloves and WE-019 Crossbow.
- The user pays the printed cost (`trashSelf` → removed from the game,
  `discardSelf` → Discard Pile), then the outcome applies:
  - AC-003: if the Infected has more Health than the exploring Character, it is
    put on the bottom of the Mansion; the Explore is spent and deals no Damage.
  - AC-017: the Infected stays on top of the Mansion; the Explore is spent and
    deals no Damage (works for the BOSS too).
  - WE-016 / WE-019: +10 Damage to the parked Explore; multiple Assists stack.
  After the queue empties the Explore is re-dispatched with the accumulated
  Damage (`PlayerState.b4mAssistBonusDamage`). The parked log entry strips its
  weapons so the re-dispatch is not rejected as "weapon already used".
- Assist is disabled when:
  - the active Location has an odd number of Flood Counters (LO-016),
  - the user controls CS-017 (`cannotUseAssist`) with its Decoration
    requirement met,
  - LO-023 groups differ (`GameState.b4mGroups`; `b4mSameGroup` gates the
    eligible-seat list).
- CS-029 Team Up ("Once per round when you use an ASSIST ability, you get +1
  card") is wired in the Assist resolver: the user draws 1 card the first time
  they Assist in a Round (`PlayerState.b4mAssistDrawRound`).

### 4.6 Rounds & safe Rounds (p.26)

- A **Round** ends after every seat has taken one turn → increment
  `b4mRound.number`, reset `exploredThisTurn`, fire round-start effects
  (e.g. Flood Counter on LO-016).
- **Safe Rounds:** the first `safeRounds` (2, or 4 on Easy Mode) allow a Player
  to skip Explore.
- From `mandatoryFrom = safeRounds + 1`, ending a turn without having
  Explored is illegal (turn-end action rejected; bot explores).
- **Variable turn order** (rulebook: choose order each Round) is **deferred**:
  first pass keeps the existing fixed left-to-right order and still tracks the
  Round count. Add order selection later as a round-start prompt; note it in
  the client so players aren't surprised.

### 4.7 Co-Op game end (p.26)

- **Any** Character Permanently Defeated → all players lose
  (`endReason: 'coopPermanentDefeat'`), unless an active Location overrides it
  (LO-012: "any remaining Players can continue the Game").
- **BOSS Defeated** → all players win (`endReason: 'coopBossDefeated'`), then
  the campaign advances. In Mercenary solo, defeating a BOSS does **not** end
  the game.
- Decorations are kept for Campaign Skill points; there is no single winner.

### 4.8 Campaigns & Campaign Skills (p.31–32)

- Campaign metadata lives in `data/backForMoreScenarios.ts`:
  `B4M_CAMPAIGNS` (4 campaigns × 3 Chapters), `B4M_CAMPAIGN_IDS/NAMES`,
  `B4M_CHAPTERS = 3`, and the helpers `b4mCampaignOfScenario`,
  `b4mChapterOfScenario`, `b4mScenarioForChapter`, `b4mNextChapterScenario`,
  `b4mCampaignName`. The Chapter is derived from the scenario id (no separate
  counter), so a lobby always shows the Chapter it is about to play.
- Progress lives in the room (`campaign`, `campaignSkills`, `campaignPoints`,
  `easyMode` on `Room`/`RoomSnapshot`), not `GameState`; pass-and-play keeps the
  same shape in the client store (`CampaignProgress`).
- After a Chapter: `points += decorationsEarned × playersInGame` (per seat).
  Leftover points carry over. Starting a Chapter in a different campaign resets
  skills + points; visiting a Classic scenario preserves the current campaign.
- **Next Chapter:** a won `coopBossDefeated` Chapter offers Next Chapter (host /
  shared device). It banks points, opens the scenario after the current one in
  the lobby (so points can be spent), and drops the finished host. On Chapter 3
  there is no next Chapter; only Back to lobby.
- **Purchase UI:** between Chapters, a seat spends points on any CS card whose
  `skillPointCost` is affordable; there is no prerequisite chain (Lv.2 does not
  need Lv.1).
- In-game: each seat's `campaignSkills` are attached to their Character.
  Effects only apply while total Decorations ≥ `decorationRequirement`.
- **CS-030 Time Bonus +**: adds +1 turn to every Time Bonus in a Mercenary
  Mansion (inert in Co-Op, where there are no Time Bonus turns). Recorded as Q2.
- Easy Mode: `safeRounds = 4`; heal every Character to full when Location B is
  revealed (p.32). Host lobby toggle (B4M only) and pass-and-play option; the
  choice is carried into the next Chapter.

### 4.9 Mercenary Mode deltas (p.24–25)

Implemented as the derived `b4mZombieApocalypseMerc` / `b4mNeoUmbrellaMerc` /
`b4mMutationMayhemMerc` scenarios (`mode: 'mercenary'`), reusing the Classic
Mansion + Resource setups:

- Start with `7 × players` turns (solo 15). Teams are fixed: 2v2 at four
  Players, otherwise one seat per Team (1v1 / 1v1v1 / solo).
- Combo Pile per Team (`b4mMercenary.teams[*].comboPile`): defeated Infected go
  there instead of the trophy row. At the end of a Round where the Team
  defeated at least one Infected, total = Σ printed Decorations × card count is
  added to the Team score, then the cards attach round-robin to living Team
  seats. A Round with no kill breaks the Combo: it scores nothing and the pile
  still attaches.
- Combo Bonus (MA-098) adds +1 per Infected in the Combo and is removed;
  Time Bonus cards are removed and offer +1/+2/+3 turns (CS-030 adds one more).
- Defeating a BOSS does not end a solo game. Win = highest Team score (tie:
  Team total Health), Mansion empty, turns depleted, or only one Team left.
- **Elimination:** in B4M Mercenary Mode a Character at 0 Health is
  eliminated immediately (`applyDownedHooks` converts the seat to `dead`
  instead of turning it face down), matching p.24 ("A Character at 0 Health is
  eliminated; if all of a Team's Characters are at 0, that Team loses"). Co-Op
  Story Mode keeps the normal face-down/revive penalty (p.26).

### 4.10 Battling multiple Infected in Co-Op (p.30)

Classic "all at once" requires enough damage for the **combined** Health or the
Character takes **all** their damage.

**Co-Op:** allocate damage among revealed Infected; defeat as many as the
damage allows; each **undefeated** Infected deals its own damage and goes to the
bottom. Countdown-zero cards join the revealed set.

Implementation: when >1 Infected is revealed and the pooled Damage is short,
the exploring seat gets a `b4mAllocation` prompt (`b4mAllocationAsk`) listing
every feasible Defeat set, best (most incoming Damage blocked) first, plus
"Defeat none". The Explore is parked and re-dispatched with
`b4mAllocationChoice`, exactly like the Assist window. Bots never prompt and
keep the deterministic greedy allocation (cheapest Health first, BOSS last).
`coopAllocationChoices` and `resolveMultiExplore` share
`computeMultiExploreTotals`, so the prompt's HP/Attack numbers and the resolved
battle can never drift. Excess goes to Countdown Infected.

The choices are computed by a throwaway **preview run** of the same Explore
(`b4mAllocationPreviewMode`): it stops right after the Reveal effects have
produced the real targets, and the untouched state is then parked. This keeps
the choice exact without splitting the very large Explore resolver.

---

## 5. Location effect catalogue

Most Locations are still data-only. Group them by the seam they need; `L`
marks how hard the effect is.

Implemented so far (in `engine/backForMore.ts` unless noted):
`LO-001` Ogroman diversion (explore case), `LO-002` +10 Gold Weapon/Item
surcharge (until an Ustanak trophy exists), `LO-003`/`LO-017`/`LO-019` Key
Items (setup shuffle into the Weapon piles, attach-on-Gain + Decoration,
`Key Item`-text cleanup, replacement thresholds incl. forced loss / 100-Card
damage / Break out! Resource gain), `LO-005`, `LO-007` J'avo Mutation
Health bonus (explore case), `LO-008`/`LO-010`/`LO-011`/`LO-023` d6 + Complete
Mutation pulls, `LO-009`/`LO-014` Civilians (tokens, damage,
rescue/replacement Gold, attached-Infected bottoming, Viral Gas Cloud),
`LO-013`/`LO-015` Zombie/Shrieker triggers, `LO-016` Flood Counters,
`LO-017` Rasklapanje Countdown = Decorations, `LO-019` Twisted Puzzles on top
of the Mansion + the pre-reveal Decoration guess / Key Item grant, `LO-020`,
`LO-021` Ammo gain + discard-trash prompt, `LO-022`
Run!, `LO-023` two groups + cross-group Assist lock, `LO-024` Corrupted
Counters + Final Battle BOSS. `LO-004` Crash Site is a parked pre-reveal
reaction (`b4mExplosiveAsk`): another Player may discard a hand card and
remove an Explosive from the Resource Area to make the explorer take 10
Damage and gain +10 Damage for the turn. `LO-002` also accepts the free
`b4mShufflePile` action once per Round; `LO-017` automatically shuffles a
Resource pile when a Rasklapanje is Defeated, and `LO-019` 5+ Key Items offers
the optional per-seat "Secret Room" (discard the Inventory, then trash up to
2 from the Discard Pile).

| Code | Location | Effect summary | Seam | Difficulty |
|------|----------|----------------|------|-----------|
| LO-001 | Edonia – City Center | Ogroman revealed → Countdown 4 | reveal trigger | S |
| LO-002 | Edonia – Mountain | Weapons/Items cost +10 until an Ustanak is defeated (live); once/round `b4mShufflePile` action (live) | cost modifier + market action | M |
| LO-003 | Lanshiang – Test Facility | start: 1 Key Item into each Weapon pile; on next Location: 0-1 → lose, 2-3 → 30 dmg, 4-5 → nothing, 6+ → Gain a Resource | setup + location-replaced check | L |
| LO-004 | Lanshiang - Crash Site | once/turn another Player may discard + remove an Explosive to give +10 dmg / take 10 (live) | assist-like reaction | M |
| LO-005 | Neo Umbrella – Deep Sea Base | Rasklapanje not defeated → Countdown 4 (or 3 if occupied) | reveal trigger | S |
| LO-006 | Neo Umbrella – Power Plant | 3 Ustanaks attached → Final Battle Ustanak to Countdown 4, remove Mansion; repeat with −1 counter | defeat trigger + Final Battle | L |
| LO-007 | Edonia – Bridge | JM revealed: +5 HP per J'avo Militia attached to explorer | reveal stat modifier | S |
| LO-008 | Edonia – City Hall | J'avo defeated: d6=1 → random CM to Countdown 4 | defeat trigger + d6 | M |
| LO-009 | Lanshiang – Tower Blocks | 4 Civilians; all dead → lose; not-defeated → 10 to a Civilian; Noga-Trchanje defeat rescues; next Location → +10 Gold/civilian | civilians + win/lose | L |
| LO-010 | Lanshiang – Walled City | J'avo defeated: d6≤2 → random CM to Countdown 4 | defeat trigger + d6 | M |
| LO-011 | Neo Umbrella – Hangar Bay | J'avo defeated: d6≤2 (3 for Green Eyes) → random CM to Countdown 4 | defeat trigger + d6 | M |
| LO-012 | Neo Umbrella – Abyssal Lab | Haos defeated → Haos Final Battle Countdown 4 + 3 Haos Heart + Enhanced C-Virus to Mansion; permanent defeat no longer loses | defeat trigger + Final Battle + override | L |
| LO-013 | Tall Oaks – Ivy University | Zombie not defeated → Countdown Decorations+1; Shrieker defeated → clear Countdown | reveal/defeat trigger | M |
| LO-014 | Tall Oaks – Cathedral | 4 Civilians; not-defeated → 10 to Civilian; Civilian dead → each Player bottoms an attached Infected; once/game Lepotica not defeated → Viral Gas Cloud to Mansion | civilians + triggers | L |
| LO-015 | Tall Oaks – Family Catacombs | Zombie not defeated → Countdown Decorations+1; Shrieker not defeated → Zombies +10 dmg next turn | trigger + next-turn buff | M |
| LO-016 | Tall Oaks – Flooded Caves | Flood Counter on reveal and each round; odd → no Assist | counters + Assist lock | S |
| LO-017 | Lanshiang – Outdoor Market | start: Key Item into each Weapon pile; next Location <3 Key Items → lose; Rasklapanje not defeated → Countdown Decorations; Rasklapanje defeated → shuffle the largest Resource pile (live) | setup + location check + triggers | L |
| LO-018 | Lanshiang – Quad Tower | 3 Simmons attached → Derek Simmons Final Battle Countdown 4 + Lightning Rod to Mansion; Zombie not defeated → Countdown Decorations+1 | defeat/reveal triggers | L |
| LO-019 | Tall Oaks – Crypt | start: Twisted Puzzles on top (live); guess decorations before reveal (live); all guesses right since the last Event → Gain Key Item (live); next Location: 0-1 lose / 2 → 100 dmg / 3-4 nothing / 5+ optional Secret Room: discard Inventory then trash up to 2 (live) | guessing + location check | L |
| LO-020 | Tall Oaks – Underground Lab | Napad (CM) not defeated → Countdown 4 | reveal trigger | S |
| LO-021 | Lanshiang – City Streets | Zombie not defeated → Gain 2 Ammo x10; J'avo defeated → may trash 1 discard | trigger | S |
| LO-022 | Lanshiang – Harbour | first Ubistvo not defeated → RUN! to Countdown 8; text replace ustanak→Ubistvo for the game | trigger + text rewrite | M |
| LO-023 | Neo Umbrella – Aircraft Carrier | start: split into 2 groups (live); no cross-group Assist (live); J'avo defeated d6≤2 → random CM Countdown 4 (live) | groups + trigger | L |
| LO-024 | Neo Umbrella – Corrupted Ship | Carla Spore defeated → Corrupted Counter; Spores +10 HP each; Spore ≥90 HP defeated or Mansion empty → Carla Radames Final Battle Countdown 4, clear counters | counters + Final Battle | L |

Recommended effect representation: a `locationEffects` array of discriminated
union actions with hooks `onGameStart`, `onReveal`, `onInfectedRevealed`,
`onInfectedDefeated`, `onInfectedNotDefeated`, `onLocationReplaced`,
`onRoundStart`, `onExploreStart`. Most cards need only one hook.

---

## 6. Scenario registry (12 Co-Op + 3 Classic + Intro)

Campaign resource setups (p.21, p.34–43):

- **J'avo Hunter** (Jake, Chris): Fateful Encounter, Assault or Assist,
  Combat Medic, Gather Intel, High-Speed Chase, Global Battle,
  This Shit Ends Now!, Survival Knife +, Triple Shot +; Assault Rifle FST &
  Bear Commander, Shotgun & Assault Shotgun, Sniper Rifle & Anti-Materiel
  Rifle, Combat Gloves & Survival Gloves, Hand Grenades & Grenade Launcher.
- **Zombie Hunter** (Leon): Can't Let Go, Assault or Assist, Destroy the
  Evidence, Welcome to the Club, Pursue and Evade, Global Battle, Last Stand,
  Survival Knife +, Wing Shooter +; Assault Rifle FST & Assault Rifle RN,
  Shotgun & Hydra, Sniper Rifle & Anti-Materiel Rifle, Crossbow & Crossbow –
  Pipe Bomb, Incendiary Grenades & Remote Bomb.
- **Ada's Story** (Ada): Can't Let Go, Assault or Assist, Destroy the Evidence,
  Onslaught, Pursue and Evade, Global Battle, Last Stand, Survival Knife +,
  Ammo Box 50 +; Assault Rifle FST & Assault Rifle RN, Shotgun & Hydra,
  Sniper Rifle & Anti-Materiel Rifle, Crossbow & Crossbow – Pipe Bomb,
  Incendiary Grenades & Rocket Launcher.

**Basic Resources (every B4M game, p.10):** Ammo x10, Ammo x20, Ammo x30,
Standard Combat Knife (×10), Standard Sidearm 909 (×6), Green Herb & First Aid
Spray in one pile (Green Herb on top). "+" cards shuffle **under** the Knife /
Pistol basic resource (basic resource on top).

Starting deck: map the classic starter to B4M equivalents (7× Ammo x10,
1× Standard Sidearm 909, 2× Standard Combat Knife) — confirm against the
intro setup page before coding (Q1).

| # | Scenario id | Campaign / Ch | Location A → B | BOSS | Basic Infected |
|---|-------------|---------------|----------------|------|----------------|
| 0 | `b4mIntro` | — (Easy) | none | Deborah Harper | — |
| 1 | `b4mJake1` | Jake 1 | Edonia – City Center → Edonia – Mountain | Ustanak (Drill) | J'avo |
| 2 | `b4mJake2` | Jake 2 | Lanshiang – Test Facility → Lanshiang – Crash Site | Ustanak (Cage) | J'avo |
| 3 | `b4mJake3` | Jake 3 | Neo Umbrella – Deep Sea Base → Neo Umbrella – Power Plant | Ustanak (FINAL BATTLE, via LO-006) | J'avo |
| 4 | `b4mChris1` | Chris 1 | Edonia – Bridge → Edonia – City Hall | Napad Horde | J'avo |
| 5 | `b4mChris2` | Chris 2 | Lanshiang – Tower Blocks → Lanshiang – Walled City | Iluzija | J'avo |
| 6 | `b4mChris3` | Chris 3 | Neo Umbrella – Hangar Bay → Neo Umbrella – Abyssal Lab | Haos (FINAL BATTLE, via LO-012) | J'avo |
| 7 | `b4mLeon1` | Leon 1 | Tall Oaks – Ivy University → Tall Oaks – Cathedral | Lepotica | C-Virus Zombie |
| 8 | `b4mLeon2` | Leon 2 | Tall Oaks – Family Catacombs → Tall Oaks – Flooded Caves | Brzak | C-Virus Zombie |
| 9 | `b4mLeon3` | Leon 3 | Lanshiang – Outdoor Market → Lanshiang – Quad Tower | Derek Simmons (FINAL BATTLE, via LO-018) | C-Virus Zombie |
| 10 | `b4mAda1` | Ada 1 | Tall Oaks – Crypt → Tall Oaks – Underground Lab | Napad Horde | C-Virus Zombie |
| 11 | `b4mAda2` | Ada 2 | Lanshiang – City Streets → Lanshiang – Harbour | Ubistvo | C-Virus Zombie |
| 12 | `b4mAda3` | Ada 3 | Neo Umbrella – Aircraft Carrier → Neo Umbrella – Corrupted Ship | Carla Radames (FINAL BATTLE, via LO-024) | J'avo |

Classic B4M setups:

| Scenario id | Name | Mansion |
|-------------|------|---------|
| `b4mZombieApocalypse` | Zombie Apocalypse (Normal) | 15-card list (p.22) |
| `b4mNeoUmbrella` | Neo Umbrella (Hard) | 16-card list (p.22) |
| `b4mMutationMayhem` | Mutation Mayhem (Varied) | random JM/CM by Decoration value (p.23) |

Mercenary uses any of the above + 2 Combo Bonus, Time Bonus +1/+2/+3, and the
turn counter (§4.9).

The **Chapter 3 BOSS is spawned by its Location B**, not pre-placed:

- Jake 3 → LO-006 spawns *Ustanak (FINAL BATTLE)* after 3 Ustanaks are attached.
- Chris 3 → LO-012 spawns *Haos (FINAL BATTLE)* when Haos is defeated.
- Leon 3 → LO-018 spawns *Derek Simmons (FINAL BATTLE)* after 3 Simmons attached.
- Ada 3 → LO-024 spawns *Carla Radames (FINAL BATTLE)* when a 90+ HP Spore is
  defeated (or the Mansion empties).

This is why `boss` for those scenarios is the Final Battle card id even though
it never appears in the Mansion list.

---

## 7. Engine implementation plan

### 7.1 Types (`game-core/src/types.ts`)

- `CardType` += `campaignSkill` / `b4mLocation`; `CardDef['set']` += `'b4m'`.
- `AssistEffect`, `LocationEffect`, `CampaignSkillEffect` unions.
- `GameState.b4mRound`, `.b4mMansion`, `.b4mActiveLocation`,
  `.b4mCountdown`, `.b4mCivilians`, `.b4mGroups`.
- `PlayerState.campaignSkills`.
- `Action` += `useAssist`, `allocateDamage`, `resolveCountdown`,
  `activateCampaignSkill`, `shuffleResourcePile`, `guessDecorations`.
- `GameSetup` += `campaign?` (skills/points), `easyMode?`, `safeRounds?`.

### 7.2 Setup (`engine/game.ts` / new `engine/backForMore.ts`)

- Build the B4M Resource Area from the resource setup: Basic Resources +
  combined "&" piles + "+" cards under the basic pile top.
- Build the split Mansion (§4.2), with Basic Infected scaling and Side pile.
- Seed Location A face up, Location B in the deck, `b4mRound.safeRounds`.
- Attach `campaignSkills` and validate requirements lazily.

### 7.3 Reveal / explore (`engine/explore.ts`)

- Branch for `b4mLocation` (replace Location, no damage).
- Gather revealed = Mansion reveal + Countdown zero-counter cards.
- Classic combined-damage rule vs Co-Op allocation (§4.10, with the
  player-facing `b4mAllocation` prompt; greedy for bots).
- Open the Assist window before damage (done: the Explore is parked in
  `b4mAssistAsk`, then re-dispatched with `b4mAssistBonusDamage`).
- Route excess damage to Countdown.
- Infected defeat triggers (locations/events) and BOSS → win.
- `mantle` countdown insertion queues.
- `onLocationReplaced` checks (Key Item / Civilian outcomes, lose conditions).

### 7.4 Turn / rounds (`engine/turn.ts`)

- Countdown decrement at turn start.
- Round increment + round-start hooks; `exploredThisTurn` reset.
- Enforce mandatory Explore from `mandatoryFrom`.
- Co-Op permanent-defeat loss check.

### 7.5 Campaign (`engine/campaign.ts`, new)

- `applyChapterResults(campaign, decorationsBySeat, players)` → points.
- `purchaseSkill(campaign, seat, cardId)` with cost/requirement validation.
- `campaignScenario(campaign, chapter)` → `ScenarioId`.
- Serialization for the room (server/client).

### 7.6 Client

- Done: Countdown Area panel (`ui/B4mStatus.tsx`: art, Time Counters, marked
  damage, "fighting" badge), active Location tile with counters, face-down
  Location B, Civilian row, Round / safe-Round / "Explore required" chips,
  Mansion phase + Side count, the LO-002 free pile shuffle, and Mercenary
  Team panels (shared turn pool, Combo Pile thumbnails, score, kill-this-Round).
- Done (M6): campaign between-game shop, Points, Reset.
- Done: campaign progression UI — `CampaignProgress` bar (campaign name +
  Chapter n / 3), Easy Mode toggle (host lobby + pass-and-play), "Restart
  campaign (Chapter 1)", and a game-over **Next Chapter** button that returns to
  the lobby with the next Chapter preselected. Pass-and-play remembers the last
  players/options across Chapters.
- Assist / allocation / guess / Key Item prompts render through the generic
  ActionBar prompt panel.
- Still open: Location A→B swap animation, a campaign-skill area on the
  Character card, and a stronger "must Explore" warning beyond the status chip.

### 7.7 Server

- `RoomSnapshot`/`createRoom`: `campaign`, `easyMode`, `safeRounds`.
- Persist campaign Skills/points across Chapters in the room; the Chapter index
  is derived from `room.scenario`.
- Wire messages: `setEasyMode` (host), `nextChapter` (host), `returnToLobby`,
  `setCampaignPoints`, `resetCampaign`, `buyCampaignSkill` (any seated player).
  `advanceChapter` flips the room to the lobby on the next scenario; a change to
  another B4M campaign resets Skills/points.
- `view.ts`: hide other seats' campaign shop picks/hands until committed.

---

## 8. Tests

- `data/backForMore.test.ts` — already covers inventory/art/shape.
- New `engine/backForMoreSetup.test.ts`:
  - Basic Infected scaling for 1–4 players (2/4/6/6).
  - Mansion split: Part A first, Location B at the boundary, Part B after.
  - Combined "&" piles and "+" cards under the basic resource top.
  - Side cards excluded from the Mansion.
  - Campaign scenario counts (12) + each has Location A/B + BOSS.
- `engine/backForMore.test.ts` covers the Countdown Area and Co-Op rounds:
  decrement, zero-counter reveal, excess damage, persistence across turns,
  not-defeated → bottom + damage, safe rounds, mandatory explore, allocation
  rule, all-lose on permanent defeat, all-win on BOSS, and MA-006's shuffled
  Round order boundary.
- `engine/assist.test.ts` (13): only on another turn, cost payment (trash vs
  discard), disabled by LO-016/CS-017, all four card outcomes, seat order and
  stacking +Damage, and CS-029's once-per-Round Assist draw (active vs unmet
  requirement).
- `engine/allocation.test.ts` (10): feasible Defeat-set enumeration (best
  first, "Defeat none" included), no prompt when the Damage covers everything
  or only one Infected is revealed, explicit chosen set vs greedy default,
  human prompt → re-dispatch → resolved battle, "Defeat none", bot greedy,
  no prompt on an all-Defeat explore, and the parked preview preserving a
  one-shot Greenhouse bonus.
- `engine/b4mLocationTriggers.test.ts` (18): LO-005 Rasklapanje Countdown
  (occupied vs empty), LO-013/015 Zombie + Shrieker, LO-017 Defeated
  Rasklapanje → Resource pile shuffle, LO-020 Napad, LO-021
  Ammo gain + the optional discard-trash prompt, LO-022 Run!, LO-008/010/011/023
  d6 Complete Mutation pulls, LO-023's 2-group split / cross-group Assist lock,
  the LO-007 J'avo Mutation +5 Health per attached J'avo Militia, the LO-001
  Ogroman diversion end-to-end, the parked-Assist guard (the trigger waits
  for the re-dispatched Explore), Countdown → `supply` cleanup, and LO-016
  Flood Counters on reveal and each round.
- `engine/b4mCivilians.test.ts` (7): LO-009 setup seeding, LO-014 reveal
  seeding (idempotent), the lowest-Health Civilian taking 10, all Civilians
  Defeated → `coopPermanentDefeat`, Noga-Trchanje rescue + +10 Gold per rescue
  at the next Location, LO-014 civilian-death bottoming one attached Infected
  per Player, and the once-per-game Viral Gas Cloud shuttle.
- `engine/b4mKeyItems.test.ts` (22): LO-002 Weapon/Item surcharge (also when an
  Ustanak trophy lifts it) and the real buy/validate charging it, LO-003 setup
  (1 Key Item per Weapon pile, Side remainder), Key Item attach-on-buy with
  its Decoration, LO-003 0-1 lose / 2-3 30 damage / 4-5 safe / 6+ Resource
  gain prompts (one per seat), Key Item cleanup on the next Location, LO-017
  <3 lose + Rasklapanje Countdown = Decorations, LO-019 Twisted Puzzles on
  top plus 2 Key Items = 100 damage and 0-1 = lose, the LO-019 pre-reveal
  guess (correct Event → Key Item from outside the game, wrong Event → none,
  correct non-Event keeps the streak without granting), the LO-019 5+ Secret
  Room accept/decline, and LO-002's once-per-Round `b4mShufflePile` action.
- `engine/b4mCrashSite.test.ts` (6): LO-004 only offers the reaction on the
  Crash Site with an Explosive in the Resource Area, only to other Players,
  accepting discards + removes + 10 Damage / +10 this turn, declining resolves
  unchanged, and the accepted reaction is once per turn.
- `engine/b4mCardEffects.test.ts` (13): AC-002 trash + pile shuffle, AC-006's
  three branches, AC-007 cost-gated Action, AC-011 Explore debt, AC-012
  opponent-discard move + once-per-turn rejection, and WE-006/008/009/010/011/
  013's damage, Gold and Explore behaviour.
- `engine/b4mEvents.test.ts` (25): MA-088 below/at the 80-Damage split (the
  below branch grants +1 Explore and +30 Damage for the turn), MA-094 per-Action
  Damage, MA-090 entering the Countdown Area with 5 Time Counters and paying 10
  to every Character on reveal, MA-091's 6-Counter / 20-to-one-Character
  payoff, MA-089's Countdown-bottom prompt and +30 Gold / +1 Buy fallback,
  MA-096's auto +1 Explore / +20 Damage and Countdown-Zombie removal,
  MA-093's Siege Round (+1 Buy, no mandatory) that opens immediately after the
  revealing turn (mid-cycle and last-seat cases) and its following Round
  (+1 Explore, two mandatory Explores) plus its optional end-of-turn
  Discard → Inventory shuffle (accept and decline), MA-092's attach/full-heal/
  Weapon lock, its single- and multi-Explore Character choice and its
  carrier-only pre-Explore Trash-for-Damage window, MA-097's
  remove-and-restore order, MA-087's search + Countdown parking + bottoming,
  and MA-095's three-attached-Simmons removal.
- `engine/b4mInfected.test.ts` (32): tag resistance flips a Melee hit to
  not-Defeated while an equal Knife hit wins, "Knife and Melee" applies once,
  Melee weakness, MA-036CM immunity, pooled multi-Explore resistance, single-
  and multi-Explore area damage, MA-047 most-Decorations targeting and MA-049's
  not-Defeated damage to non-Exploring Characters; plus MA-016/MA-070
  attached-name HP scaling, MA-041's first/last seat 20-vs-10 split, MA-042's
  +10 for the last seat, MA-019's Action-card lock and its validation,
  MA-066/MA-055 Knife gifts, MA-071 cheapest-Weapon gift, MA-020's random
  Weapon-pile removal, MA-058's pass-right prompts, MA-049's reveal half,
  MA-036CM's Explosive-Weapon auto-Defeat, MA-048's random Weapon lock and its
  ASSIST cancel, MA-082's Carla-Spore removal/shuffle, MA-025JM's
  80+ / 20-75 Damage branches, MA-006's random Round order, MA-050's
  top-3 Mansion removal and MA-037CM's human Weapon choice.
- `engine/campaignSkills.test.ts`: requirement gating, point purchase, carry-over.
- One bot-soak test per campaign scenario (12) like the existing expansion soak.
  `ai/b4mSoak.test.ts` now plays all 15 B4M Mansions once (seed 7, 2 hard
  bots, 1200-action cap), asserting no throw, sane pools/HP, no duplicate
  placements, and a decided/capped result; a second test pins determinism.
  The strict natural-win floor stays on the ten established scenarios because
  a B4M Chapter is lost as soon as one Character is Permanently Defeated.
- Update scenario-union assertions in `ai/soak.test.ts` and `engine/game.test.ts`.

---

## 8a. Per-card effect wiring status (B4M Actions / Items / Weapons)

The B4M set reprints the JP-2025 fan line, so most cards map onto effect
kinds the engine already implements. Wired so far:

- **Items:** IT-001 Green Herb (`healFixed20OrTrashWithSecondFor60`), IT-002
  First Aid Spray (`healToFull`), IT-003 Key Item (attach / Decoration /
  cleanup, special-cased).
- **Actions:** AC-001, AC-004, AC-005, AC-008, AC-009, AC-010, AC-013,
  AC-014, AC-015, AC-016 (direct reuse of the CAC effect kinds); AC-003 /
  AC-017 are the Assist cards. AC-002 (`trashHandThenOptionalShufflePile`),
  AC-006 (`hunnigansResearch`, three-way prompt), AC-007
  (`trashHandGainActionIfCostAboveZero`), AC-011
  (`gainActionAndExploreMustUseAll`) and AC-012
  (`moveOtherPlayerDiscardToInventoryTop`, once-per-turn validated) are now
  live too.
- **Weapons:** WE-001-005, WE-007, WE-012, WE-014, WE-016-020, WE-022-026,
  WE-008P (all map to existing kinds: on-defeat gold, per-knife/melee
  scaling, pay-ammo, trash-ammo, gain cards/actions, explores + per-infected
  damage, bottom-of-Mansion reveal, Assist, Stun Rod bottoming, Discard
  instead of Trash, Trash-after-use, Remote Bomb hold, Albert draw).
  WE-006 (`plusDamageIfMultiplePistols`), WE-008
  (`onDefeatGainGoldThisTurn`, once per turn), WE-009/010
  (`buffOtherWeaponsByTagThisTurn`), WE-011/013 (`grantExplores` + the
  low-HP suppression kind), WE-015 (`revealFromMansionTopOrBottom`, prompted)
  and WE-021 (`optionalBottomRevealedLowHpInfected`) are wired.

Approximations / still pending:

- **WE-009/010** apply the tag buff in the same Explore batch and also persist
  it for the rest of the turn (`PlayerState.b4mWeaponTagBonusesThisTurn`), so a
  different "Knife" / "Explosive" Weapon used in a later Explore gets it too.
  The entry is keyed by the source instance (never self-applied) and cleared at
  the seat's next turn start.
- **WE-011/013** now suppress exactly 1 / up to 2 Revealed Infected at or below
  30 Health in a multi-Infected battle, choosing the highest-Attack candidates
  (always the exploring Player's best choice). Single-Infected battles are
  unchanged. The Nightmare Flashbang keeps its printed "all revealed" wording
  (no `count`).
- **WE-015 Anti-Materiel Rifle** now prompts for the printed top-or-bottom
  choice (`b4mRevealDirectionAsk` + `PlayerState.b4mRevealFromBottomChoice`);
  the choice is stored before the reveal so the Assist / Flash Grenades peeks
  and the multi-card batch use the same edge. `b4m-we-014` (mandatory bottom)
  keeps the plain `revealFromMansionBottom` kind and never prompts.
- **WE-021 Flash Grenades** grant +1 Explore, trash after use, and now offer
  the printed "put a 40-or-less-Health Revealed Infected on the bottom of the
  Mansion" clause. The window is offered only on a **single-card** Explore
  (the card is peeked, the Explore is parked before anything is spent, and
  accepting ends the Explore with no battle); a multi-card Explore still
  resolves the batch normally. This matches the same-batch scope used by
  WE-009/010 and is covered by `engine/b4mFlashGrenades.test.ts`.
- **Characters (25):** all printed abilities are wired. CH-001 Jake
  (`jakeGoldDiscardForDamage` L1, `exploreBonusIfZeroAmmoWeapon` L2); CH-013
  Leon (`trashCardFromDiscardOnInfectedDefeat` L1,
  `pistolsExploreAmmoDiscountAndDamage` L2); CH-014 Leon
  (`gainItemOrAmmoToOtherInventoryOnGain` L1,
  `infectedDamageReductionOncePerRoundSelfDamage` L2); CH-019 Ada
  (`halveMaxHpReduction` L1, `fullHpBowBuffAndMansionPeek` L2); CH-020 Ada
  (`peekAnyInventoryTopDiscard` L1, `turnStartCardsAndDamageIfHpAtMost` L2);
  CH-021 Ada (`nameTypeRevealInventoryTopBuy` L1/L2); CH-022 Agent
  (`chosenCardTypeBuyDiscount` L1, `knifeAndChosenWeaponTypeBonus` L2); CH-023
  Carla (`removeDefeatedInfectedFromGameForDamage`). CH-024/025 Civilians have
  no abilities. Covered by `engine/b4mCharacters.test.ts` (18 tests).
- **Campaign Skills (30):** all stat/level/cost data present; purchase/gating
  framework live; all 30 effects wired (see §2.3) and covered by
  `engine/campaignSkillEffects.test.ts` (22). CS-030 Time Bonus + is verified in
  `engine/b4mMercenary.test.ts`.

Character approximations:

- **CH-001 L1** runs inside the Explore flow: before EVERY Jake Explore, the
  chosen other Player may Discard a Gold-icon card from their own hidden hand
  for +10 Damage. The Explore is parked while they answer and then re-dispatched;
  it no longer exists as a manual pre-Explore button.
- **CH-014 L2** holds the whole Infected hit and on acceptance applies
  `max(loss - 20, 0) + 10` to the leading Character (so the self-damage can
  itself down Leon).
- **CH-019 L2** gives Bow Weapons +10 when activated. When Ada (at full Health)
  next Explores with a Bow, a pre-Reveal window shows the Mansion's top card so
  it can stay or move one card down, exactly as printed.
- **CH-021** reuses one manual ability for both levels; at L2 a match draws the
  card and grants +1 Buy.
- **CH-022** now prompts for its card type / Weapon type immediately when the
  resolving Explore reaches the level (the engine recomputes level inline), and
  stores the answers on the seat for the rest of the game.
- **CH-023** pauses BEFORE the defeated Infected's on-defeat abilities resolve:
  Carla chooses "leave it" or a Character to take the removal damage, and only
  then does the chosen branch run. Removing the Infected suppresses its
  on-defeat abilities, skips the trophy/Decoration gain, moves it to `removed`,
  and deals 10 Damage to the chosen Character.

### Mansion Events & Infected coverage (2026-12-10)

**Events.** These resolve from the Mansion (single- and multi-Explore paths):

| Event | Printed clause | Status |
|---|---|---|
| MA-086 Mounted Turret | on Reveal put it in your Play Area; it is not discarded at end of turn; when you Explore it may be used as an X-Ammo / X-Damage Weapon; if used, remove it at end of that turn | wired (play-area Event weapon: X Ammo is both cost and Damage, one use per turn, retained between turns and removed after a turn it was used) |
| MA-087 Run! | search the Mansion for the first "Ustanak" card, shuffle the rest, park the Event in the Countdown Area with 8 Time Counters, Reveal the Ustanak, bottom every other Revealed Infected | wired; a lone reveal is routed through the batch path |
| MA-088 Explosive Barrel | ≥80 total Damage → explorer takes 30; otherwise +30 Damage and +1 Explore. Removed. | wired (same branch as Alliance `ma-038`) |
| MA-089 Environmental Kill | remove; if the Countdown Area has Infected, may bottom one, otherwise +30 Gold and +1 Buy this turn | wired (prompt + fallback) |
| MA-090 Tank Blockade | Countdown Area, 5 Time Counters; on reveal from Countdown every Character takes 10. | wired (countdown entry + reveal) |
| MA-091 Aerial Assault | Countdown Area, 6 Time Counters; on reveal one random Character takes 20. | wired (countdown entry + reveal) |
| MA-092 Enhanced C-Virus | attach to a Character, turn face up, heal Health/Maximum Health to full, that Character cannot use Weapons; may Trash cards when Exploring for +10 Damage each | wired (a human explorer picks any seated Character, including a Permanently Defeated one; a carrier-only Trash window opens immediately before that Character Explores) |
| MA-093 Siege | remove; next Round +1 Buy, no mandatory Explore, optional end-of-turn Discard→Inventory shuffle; following Round +1 Explore and two mandatory Explores | wired (starts the new Round immediately after the revealing turn; shuffle offered) |
| MA-094 Viral Gas Cloud | explorer takes 10 per Action in their Play Area; removed. | wired (same branch as `bfmm-003`) |
| MA-095 Rapid Mutation | remove when 3 attached "Simmons"; otherwise search like Run! with 6 Time Counters | wired (same branch as MA-087) |
| MA-096 Lightning Rod | remove; choose +1 Explore / +20 Damage this turn, or remove a Countdown Zombie from the game | wired (auto-picks the buff when no Zombie is present) |
| MA-097 Twisted Puzzles | show the top 4; shuffle itself into them when the Location/one shown card mentions Twisted Puzzles, otherwise remove and restore the shown order | wired (LO-019 Crypt is the only matching Location) |

Approximated / text-only this pass: none for the Mansion Events. **MA-086
Mounted Turret** now uses its printed X/X profile as a Play-Area Weapon (pay X
Ammo, deal X Damage), stays in the Play Area across turns, and leaves the game
at the end of the turn it was used. **MA-093** now starts its Round at the end of
the revealing turn (mid-cycle included) rather than at the next natural Round
boundary; the following Round still grants +1 Explore and requires two.
MA-099/100/101 Time Bonus are handled by the Mercenary mode.

**Infected.** `infectedEffects` now covers the tag-modifier cluster plus the
on-Reveal / on-Not-Defeated clauses below (32 cards); the rest of the B4M
Infected carry only their printed HP / Attack / Decorations, which is all their
cards print.

| Effect | Cards | Wiring |
|---|---|---|
| `damageReductionFromTag` / `damageBonusFromTag` | MA-015, 021, 023JM, 031JM, 032JM, 035JM, 036CM (cannot be damaged by Knife/Melee → 999), 038CM, 039CM, 050, 055, 067 | `resolveExplore` + `computeMultiExploreTotals`; a weapon matching several tags applies the largest clause once ("from Knife and Melee" = −5, not −10) |
| `onRevealDamageToAllCharacters` | MA-038CM, 041 (see next row), 045, 079 | `applyB4mRevealEffects`, both explore paths |
| `onRevealDamageToAllCharactersFirstPlayer` | MA-041 | same module: 20 when its explorer is the first living seat this Round, otherwise 10 |
| `onRevealDamageMostDecorations` | MA-047 | same module (ties → earliest living seat) |
| `onNotDefeatedDamageToNonExploring` | MA-049 | `applyMercenariesNotDefeatedEffects` |
| `plusHpAndDamagePerAttachedNamed` | MA-016 (each "J'avo Mutation"), MA-070 (every two "Zombie") | `resolveExplore` / `computeMultiExploreTotals` count the printed names of the exploring Character's attached Infected |
| `onRevealPlusAttackIfLastPlayer` | MA-042 | `actions.ts` adds +10 to the revealed Infected's Attack when the explorer is the last living seat this Round |
| `onRevealNextPlayerNoActionCards` | MA-019, MA-027JM | `applyMercenariesRevealEffects` arms `b4mNoActionCardsNextTurn`; `startTurnInternal` moves it to `b4mNoActionCardsThisTurn`, which `validate.playActionCard` enforces and the seat's end-of-turn clears |
| `onRevealRandomPlayerDiscardsHandCard` | MA-034JM | random living Player with a Hand; that Player picks the discarded card (`quintDiscardChosen`) |
| `onRevealEachPlayerPassesHandCardRight` | MA-058 | every living Player with a Hand gets a pass-right prompt (`ma086PassCard`) |
| `onRevealAllPlayersGainKnife` / `onNotDefeatedGainKnife` | MA-066 / MA-055 | `gainCopy` of `b4m-we-001` to every living seat / to the explorer |
| `onRevealAllPlayersGainLowestCostWeapon` | MA-071 | reads Weapon pile tops; ties raise a per-seat `ma092ChooseCard` prompt |
| `onRevealRemoveRandomWeaponPileTop` | MA-020, MA-049 | random Weapon pile loses its top card from the game; folded into `removedAfter` so both explore paths keep it |
| `onRevealZeroDamageHighestDamageWeapon` | MA-037CM | lowers exactly one used Weapon to 0 Damage for the battle: a human explorer with 2+ used Weapons gets a `b4mZeroWeapon` prompt (preview run detects the Reveal, parked Explore re-dispatches with `PlayerState.b4mZeroWeaponChoice`); bots/previews fall back to the highest-Damage Weapon |
| `onNotDefeatedTrashUsedWeaponCostAtMost` (cap 9999) | MA-050 | reuses the Tribal Majini (Shield) prompt for "Trash 1 Weapon in their Play Area" |
| explosive auto-Defeat | MA-036CM | both Explore paths remove it from the battle and add it to the Defeat pool when any used Weapon is Explosive ("Defeat this Infected") |
| Countdown Zombie Heal | MA-079 | a Zombie Revealed from the Countdown Area removes 20 marked Damage from MA-079 while it waits there |
| `onNotDefeatedRandomPlayerNoWeaponCards` | MA-048 | random living Player is armed with `b4mNoWeaponCardsNextTurn`; queued `b4mUstanakCage` prompts let any ASSIST holder Trash a card to cancel it (`validate.playWeapon`/use blocks the turn) |
| `onRevealRemoveCarlaSporesShuffleIntoMansion` | MA-082 | strips every "Carla Spore" trophy off the Players (adjusting Decorations) and shuffles them back into the live Mansion pile |
| MA-025JM conditional buff | MA-025JM | 80+ Damage deals 30 to the exploring Character; 20–75 Damage grants +1 Explore and +30 Damage for the turn (multi-Explore uses the pooled batch Damage) |
| `onRevealRandomTurnOrderNextRound` | MA-006 | arms `b4mRandomTurnNextRound`; `b4mTurnStart` shuffles the next Round's order (first seat kept) and `advanceTurn` follows `B4mRoundState.order` |
| `onNotDefeatedTrashMansionTop` | MA-050 | removes the top 3 cards of the live Mansion pile to `removed` (the engine has no per-pile identity; documented reading of "the Resource Pile it was placed in") |

Remaining Infected clause: the MA-082 "not Defeated" heal is a no-op in
practice because a returning Final Battle BOSS re-enters the Countdown Area
with Damage 0. It does not change the printed battle math.

**Reachability.** The two printed campaign Resource setups contain only the
Basic Resources plus the Weapons/Items listed on p.33–46. Consequently
`b4m-ac-004/006/010/013/016` and `b4m-we-005/007/018/021` (and promo
`b4m-we-008p`) never enter a campaign Resource Area; their implementations are
kept for Classic/Mercenary pools and custom setups, not forced into the printed
piles. This is expected, not a wiring gap.

---

## 9. Milestones

| M | Deliverable | Gate |
|---|-------------|------|
| M0 | This spec + rulebook digest | done |
| M1 | Types + B4M setup (mansion split, Basic Infected, resource setups, scenario defs) + `b4mMansion`/`b4mRound` state (no card effects) | setup tests | done (2026-12-10) |
| M2 | Countdown Area + Location reveal/replacement + Co-Op rounds/mandatory explore + win/lose | engine tests | done: rounds + mandatory explore + countdown tick + Location B reveal + zero-counter Countdown battle/excess spill + Co-Op allocation + BOSS/team win-lose (`coopBossDefeated`/`coopPermanentDefeat`, LO-012 override) |
| M3 | Assist + multiple-Infected allocation + Location counters/civilians | engine tests | done: Chapter 3 BOSS summon/return + LO-024 Corrupted Counters + Assist window (`engine/assist.test.ts`) + player-facing multiple-Infected allocation prompt (`engine/allocation.test.ts`) + Location battle triggers LO-001/005/007/008/010/011/013/015/016/017/020/021/022/023 (`engine/b4mLocationTriggers.test.ts`) + Civilians LO-009/014 (`engine/b4mCivilians.test.ts`) + LO-002/003/017/019 Key Items & guessing/Secret Room + LO-002 pile shuffle (`engine/b4mKeyItems.test.ts`) + LO-004 Crash Site (`engine/b4mCrashSite.test.ts`) |
| M4 | Campaign Skills framework + 10 new characters | engine tests | done: Skills plumbing (setup carries bought Skills/points, `campaignSkills.ts` gates on owned + Decorations, points x players, no-prerequisite purchase); all 10 new Character cards' printed abilities wired (`engine/b4mCharacters.test.ts`); all 30 Skill effects wired (`engine/campaignSkillEffects.test.ts`, 22 tests) |
| M5 | 12 campaign scenarios data + per-location effect implementations + Final Battle | bot soak per scenario | data + split Mansion + Location A/B + BOSS summon/return done; `ai/b4mSoak.test.ts` plays all 15 B4M Mansions to a decided/capped state; all 24 Locations and all Mansion Events live; every reachable Infected clause is wired, including MA-086's X-Ammo Play-Area Weapon profile |
| M6 | Campaign persistence + skill shop + client/server wiring | end-to-end | done 2026-12-10: room carries `campaignSkills`/`campaignPoints`/`campaign`/`easyMode`; host-only `setCampaignPoints`/`resetCampaign`/`returnToLobby`/`setEasyMode`/`nextChapter`, any seated player may `buyCampaignSkill`; points banked (`decorations x occupied seats`) on return/next Chapter and on pass-and-play quit; `CampaignShop` in the lobby for B4M rooms and Pass & Play; game-over Continue returns the host to the lobby. `server/src/b4mCampaign.test.ts` (12) + `ws.test.ts` nextChapter + client store/prompt-label tests. |
| M7 | Mercenary B4M (Combo Pile, turns, Time Bonus) | bot soak | done 2026-12-10: derived `*Merc` scenarios reuse the Classic Mansions + 2 Combo Bonus + Time Bonus; `engine/b4mMercenary.ts` (teams, shared turn pool, Combo scoring/break, MA-098/099/100/101 effects, CS-030); win/tiebreak via `mercenaryScore`; `engine/b4mMercenary.test.ts` (15) + `ai/b4mMercenarySoak.test.ts` (3). |
| M8 | B4M board UI (public table state) | component tests | done 2026-12-10: `ui/B4mStatus.tsx` renders Round / safe-Round / Explore-required, Mansion phase + Side count, Countdown Area (Time Counters, damage, fighting badge), active Location + counters, face-down Location B, Civilians, LO-002 free pile shuffle, and Mercenary turn pool / Team Combo Piles + scores; wired into `Board`; `ui/B4mStatus.test.tsx` (6). |
| M9 | Campaign progression flow (campaign/chapter, Next Chapter, Easy Mode) | client tests | done 2026-12-10: metadata/helpers (`B4M_CAMPAIGNS`, `b4mNextChapterScenario`, …); lobby `CampaignProgress` bar + Chapter 1 restart; host lobby + pass-and-play Easy Mode; game-over **Next Chapter** returns to the lobby with the next Chapter preselected; pass-and-play keeps last names/options; cross-campaign reset. Client 348 tests, build OK. |

M1–M2 make the first Chapter *set up* and *flow* correctly even while most card
effects are inert; that is the first visible milestone.

### Playtest findings (2026-12-10, hard bots)

The 15 B4M Mansions were played with the sim bots over several seeds
(`MAX_ACTIONS 800`, two hard seats): every run terminated normally with no
exceptions, invalid state, or duplicated card instance.

- **12 Co-Op Chapters x 3 seeds:** all 36 runs ended `coopPermanentDefeat`
  within 100-300 actions. Two distinct printed loss paths fired:
  a Character reached max Health 0 after repeated downs (the normal -20 revive
  penalty), or the LO-003/017/019 Key-Item threshold triggered
  `b4mForcedLoss` when the next Location was revealed.
- **Control run (2 and 4 seats, easy/normal, 4 Chapters):** still losses for the
  same two reasons. This is a **bot limitation, not an engine failure**: the
  bots have no B4M strategy (they do not stock Key Items before LO-003/017/019
  and do not heal before the -20 attrition), while the Co-Op rule loses the
  Chapter for the whole team when one Character is Permanently Defeated.
- **3 Classic Mansions x 3 seeds:** all 9 runs hit the 800-action cap with 2
  seats (their printed player counts are higher), which is why they stay a
  smoke/termination soak rather than a natural-win gate.
- **3 Mercenary Mansions x 3 seeds:** all 9 runs ended `mercenaryScore` in
  66-115 actions with a defined winner/tiebreak.

No rule changes came out of this pass; the finding is recorded so a future bot
pass can add B4M-aware Key-Item/heal priorities before treating the soak as a
balance signal.

---

## 10. Open questions / rulings needed

| # | Question | Proposed default |
|---|----------|------------------|
| Q1 | B4M standalone starting deck: 7 Ammo x10 + 1 Sidearm 909 + 2 Combat Knife? | Mirror the classic starter with B4M ids; verify on the intro page. |
| Q2 | CS-030 "Time Bonus +" in Co-Op (it is a Mercenary card) | Inert in Co-Op; +1 turn per Time Bonus in Mercenary. |
| Q3 | Variable turn order each Round (p.26) | Defer; fixed order first, then a round-start order prompt. |
| Q4 | Countdown-zero reveal order vs the Mansion reveal | Resolve Countdown reveals first, then the Mansion reveal, in one battle. |
| Q5 | Do excess-damage allocations need a player prompt in Co-Op? | Implemented: `b4mAllocation` prompt with every feasible Defeat set when >1 target and the pooled Damage is short; greedy for bots. |
| Q6 | LO-019 "guess Decorations" UI | Free-number guess before reveal; auto-check after. |
| Q7 | Does a Chapter end immediately when the BOSS is defeated even with Infected attached/Countdown cards? | Yes — BOSS defeat ends the game; remaining state is ignored. |
| Q8 | "Remove the Mansion from the Game" (LO-006) followed by Final Battle only | Mansion no longer revealed; Countdown is the only source of Infected. |

---

## 11. Deliberately out of scope (this pass)

- Variable turn order (Q3).
- Campaign narrative/flavour text.
- Any change to existing scenario pools until M1 lands; the 229 cards stay
  exported but outside `CUSTOM_CARDS` so current lobby/seed behavior is
  untouched.