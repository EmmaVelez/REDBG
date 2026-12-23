# Engine Gap Fix-List — Audit Follow-up

Status: **in progress** (base `master` @ `3a1b519`). This file tracks the gaps
found by the five-set completeness audit, what has been closed, the deliberate
approximations, and what is still open. It is the companion to
`DAMAGE-PROMPT-FIDELITY.md` (prompt/choice rulings) and
`BACK-FOR-MORE-ENGINE-SPEC.md` (B4M rules coverage).

Legend: ✅ closed · 🟡 implemented as a documented approximation · ⬜ open.

## 1. Closed

### 1.1 Id aliases for duplicated prints (A3) — ✅

The `b4m-` reprints of custom cards now carry the same machine-readable effects
as their originals, so effect lookups no longer miss them:

| B4M print | Mirrors | Where |
|-----------|---------|-------|
| `b4m-ac-005` Combat Medic | `cac-005` | `gainCard.ts` (`healOnFirstGainThisTurn`) |
| `b4m-ac-008` Gather Intel | `cac-008` | `actions.ts`, `explore.ts` (`weaponDamagePerAttachedInfected`) |
| `b4m-ac-009` Welcome to the Club | `cac-009` | `actions.ts` (`allWeaponsDamageThisTurn`) |
| `b4m-ac-010` Onslaught | `cac-010` | `game.ts` begin-turn (`attachToCharacterAndBeginTurnBonus`) |
| `b4m-ac-013` From Bad To Worse | `cac-013` | `actions.ts` (`endOfTurnPeekAndGiveHand`) |

### 1.2 `cw-005` Combat Knife — ✅

"+N Damage if the revealed Infected has X or more Health." Added
`revealedInfectedHps` to `DamageParams` and `plusDamageIfRevealedInfectedHpAtLeast`
to `computeDamage`; the preview (`exploreDamage`) and the single / multi Explore
resolvers all pass the revealed Health. Tests: `combatKnifeCw005.test.ts`.

### 1.3 Non-battle Kevlar prompts (C1) — ✅

Six sites that silently consumed a Kevlar Jacket now use the hold-and-settle
prompt (`queueKevlarJacketPrompt` + `settleHeldDamageLoss`) via a shared
`holdKevlarDamage` helper: multi-Explore trap damage, multi-Explore event
self-damage, B4M on-Reveal self-damage, B4M Viral Gas, Outbreak traps, MA-025.

### 1.4 CE-008 "Low on Ammo" (C2) — ✅

Pistols may Explore for 0 Ammo; when chosen they are trashed at end of turn. The
choice is parked per-Explore (`exploreChoiceAsk` kind `lowOnAmmo`, seat flag
`lowOnAmmoChoice`) and threaded through `requiredAmmoForExplore`, the explore
charge, both `validate.ts` Ammo checks, weapon `ammoReq` gating, and both trash
lists. An unset flag is treated as "free" for backwards compatibility; Decline is
only offered when the player can actually pay. Tests:
`lowOnAmmoCe008.test.ts`.

### 1.5 CS-010 Field Medic (C4) — ✅

No longer auto-heals the lowest-Health Character. `b4mFieldMedicPrompt` asks the
owner (any legal target or Decline); `b4mFieldMedicApply` resolves it.

### 1.6 CS-030 Time Bonus +1 (C5) — ✅

No longer auto-adds turns. `b4mTimeBonusPlusPrompt` asks each owner per Reveal and
`b4mTimeBonusPlus` resolves the answer.

### 1.7 Back For More infected board clauses (A1, batch 1) — ✅

New `infectedEffects` mappings, resolved by `mercenaries.ts`
(`applyMercenariesNotDefeatedEffects`) and the inline on-Defeat hooks in
`actions.ts`:

| Card | Clause | Kind |
|------|--------|------|
| MA-007 / MA-008 | 20 / 40 to all non-Exploring Characters | `onNotDefeatedDamageToNonExploring` |
| MA-012 / MA-017 / MA-064 / MA-074 / MA-077 / MA-081 | N to every Character | `onNotDefeatedDamageToAllCharacters` |
| MA-030JM / MA-063 | 20 to the lowest-Health Character | `onNotDefeatedDamageToLowestHealth` |
| MA-028JM | 10 per Action in the explorer's Play Area | `onNotDefeatedDamagePerActionInPlayArea` |
| MA-046 | Trash 1 used Weapon | `onNotDefeatedTrashUsedWeapon` |
| MA-043 | Put 1 attached "Rasklapanje (Hands)" on the Mansion bottom | `onNotDefeatedReturnAttachedHandsToBottom` |
| MA-024JM | Every Player uses at most 1 Action next turn | `onNotDefeatedAllPlayersActionsCap` |
| MA-060 / MA-072 / MA-067 | Gain 1 "Ammo x10" | `onNotDefeatedExploringPlayerGainsAmmoX10` |
| MA-062 | Gain 1 Knife | `onNotDefeatedGainKnife` |
| MA-080 | Trash the top Inventory card | `onNotDefeatedTrashTopInventory` |
| MA-029JM | Put it on top of the Mansion | `onNotDefeatedInsertIntoMansionAt` (0) |
| MA-009 / MA-061 | Gain 1 "Key Item" from outside the Game | `onDefeatGainKeyItem` |
| MA-010 | Shuffle a Resource Pile | `onDefeatShuffleResourcePile` 🟡 |

Damage aimed at the **exploring** Character is returned as
`MercenariesResult.explorerSelfDamage` and folded into the rebuilt seat by both
Explore paths (the multi-Explore rebuild would otherwise drop it). Tests:
`b4mInfected.test.ts` (`on-not-defeated board effects`).


### 1.8 Kevlar at the Versus / Infected-character attack site — ✅

The Versus/Infected attack path no longer auto-consumes the target's Kevlar
Jacket: the hit is held behind the same hold-and-settle window the Explore
reducers use (`queueKevlarJacketPrompt` + `settleHeldDamageLoss`, shared with
the non-battle sites). Kevlar is offered first and takes priority — the Slough
Armor / HUNK / AC-012 / AC-008 windows act on the Damage the jacket would
prevent, so they yield while the jacket is held. The killer seat rides along so
a declined lethal hit still scores the Versus Decoration / trophy transfer.

## 2. Deliberate approximations

- **HUNK (CH-045)** — poison counters deal their Damage immediately (EX-009) and
  a lethal redirect is not offered once the Character is downed (CH-015). Ruled
  deliberately; see `DAMAGE-PROMPT-FIDELITY.md`.
- **B4M "when not Defeated" board clauses** that grant choices are resolved without
  a prompt where a bot/preview cannot answer: MA-010 shuffles a random non-trivial
  Resource Pile instead of asking which.
- **MA-050 "the Resource Pile it was placed in"** — the engine keeps the Mansion as
  one flat deck, so the top-3 removal targets the live Mansion pile.
- **Non-battle Kevlar ordering** — where the loss is held and the player Declines,
  the fatal settlement can land one step after the triggering effect; the total
  Health loss is identical.
- **FCH-003 Richard L2** fatal-wound reduction is folded into the held loss for
  non-battle Kevlar sites as well as the battle path.

## 3. Still open

### 3.2 Back For More infected clauses not yet structured — ⬜

These remain acknowledged text-only approximations. Each needs machinery the
engine does not have yet (mid-Explore peeks, damage-time redirection, or
"outside the game" spawns):

- **MA-002 Chrysalid** — spawn a random "Complete Mutation" Infected into the
  Countdown Area (needs the outside-game spawn helper for the Countdown Area).
- **MA-005 Oko** — peek the Mansion top and optionally reorder 1 card.
- **MA-018 Telo-Eksplozija** — damage-threshold Reveal clause (30–75 / 80+).
  MA-025JM, the related print, is handled inline in the Explore reducer.
- **MA-022 Smech-Oklop** — trash all Actions with another Player's prevent.
- **MA-026 Glava-Begunats** — redirect the battle Damage to a random Character
  (needs the Damage target decided before it is applied).
- **MA-052 Napad Horde** — shuffle a fresh "Napad (Complete Mutation)" into the
  top 4 of the Mansion.
- **MA-053 Iluzija** — "exactly 90 Damage is not a Defeat" (needs a battle-result
  hook).
- **MA-054 Haos** — −20 Maximum Health on a lethal hit, preventable by another
  Player revealing 60+ Weapon Damage.
- **MA-068 C-Virus Zombie Cop** — per-Player "Ammo x10 or 10 Damage" choice.
- **MA-069 Shrieker** — peek the Mansion top and Reveal it if it is a Zombie.
- **MA-075 Brzak** — +30 Damage when the explorer has 8+ Inventory cards.
- **MA-076 Derek Simmons (Beast)** — every Player Gains a cost-0 card.
- **MA-085 Item Crate** — on-Reveal +1 Buy / +1 Card / +1 Explore / +20 Gold, then
  remove from the game (item Reveal path).

### 3.3 Complex Countdown clauses — ⬜

Countdown-side "when this leaves / when the boss spawns" clauses that depend on
per-card pile identity are still approximated by the flat Mansion deck; see
`BACK-FOR-MORE-ENGINE-SPEC.md` §8a.