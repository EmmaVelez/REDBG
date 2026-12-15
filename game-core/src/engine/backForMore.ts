/**
 * Back For More — Co-Op Story Mode engine rules.
 *
 * Kept out of `game.ts` / `actions.ts` so the campaign-only bookkeeping is one
 * small module: round counting, the mandatory-Explore rule and the Countdown
 * Area's Time Counters (B4M p.26-29).
 */

import type { B4mCivilianState, B4mCountdownEntry, CardDef, GameState, Prompt } from '../types';
import { makeRng, nextInt, shuffle } from '../util/rng';
import { isTurnEligible } from './turn';
import { b4mCampaignSkillActive } from './campaignSkills';
import { gainAmmoCard, dealDamageToCharacter } from './mercenaries';

/**
 * Start-of-turn bookkeeping. Runs for every seat, before the seat's normal
 * turn-start effects:
 *
 * - ROUND: the Round ends when play circles back to the first living seat, so
 *   the Round number goes up and the per-Round Explore marks reset there.
 *   `startTurnNumber` guards the very first turn (setup already starts it).
 * - COUNTDOWN: remove one Time Counter from every card in the Countdown Area.
 *   A seat whose Character is face down (downed or dead) skips this step.
 */

/** Turn order for the current B4M Round (MA-006 may shuffle it). */
export function b4mTurnOrder(state: GameState): readonly number[] | undefined {
  return state.b4mRound?.order;
}

export function b4mTurnStart(state: GameState): GameState {
  const round = state.b4mRound;
  if (round === undefined) {
    return state;
  }

  let next = state;

  const aliveSeats = state.seats.filter(isTurnEligible).map(s => s.seat);
  const firstAliveSeat = aliveSeats.length > 0 ? Math.min(...aliveSeats) : state.activeSeat;
  const aliveSet = new Set(aliveSeats);
  // The Round resets when play returns to the seat that started it. A
  // shuffled Round (MA-006) starts wherever its order does.
  const roundFirstSeat = round.order === undefined
    ? firstAliveSeat
    : (round.order.find(s => aliveSet.has(s)) ?? firstAliveSeat);
  const wrapped = state.activeSeat === roundFirstSeat && state.turnNumber > round.startTurnNumber;
  // MA-093 Siege is printed "at the end of this turn, start a new Round", so
  // the turn right after the reveal must open a fresh Round even when the
  // reveal happened mid-cycle (the natural wrap only fires on the first seat).
  const forcedSiegeRound = state.b4mSiege?.startRoundTurn === state.turnNumber;
  if (wrapped || forcedSiegeRound) {
    // MA-006 J'avo Militia (Rifle): the Round after its reveal shuffles the
    // turn order. The seat that is starting this Round stays first so the
    // Round boundary remains well defined; everyone else is shuffled after it.
    let order: readonly number[];
    if (next.b4mRandomTurnNextRound === true) {
      const rest = shuffle(makeRng(next.rngState), aliveSeats.filter(s => s !== state.activeSeat));
      order = [state.activeSeat, ...rest.value];
      next = { ...next, rngState: rest.rng.s, b4mRandomTurnNextRound: undefined };
    } else {
      // Otherwise keep the same starting seat and go ascending from there.
      // Storing the rotation keeps the wrap-around detection correct when a
      // shuffled Round did not start on the lowest living seat.
      const asc = [...aliveSeats].sort((a, b) => a - b);
      const at = Math.max(asc.indexOf(state.activeSeat), 0);
      order = [...asc.slice(at), ...asc.slice(0, at)];
    }
    next = {
      ...next,
      b4mRound: {
        ...round,
        number: round.number + 1,
        exploredThisTurn: [],
        startTurnNumber: state.turnNumber,
        order,
      },
      // The per-Round Explore count feeds MA-093 Siege's "must Explore at
      // least twice" Round; it resets with the Round.
      seats: next.seats.map(s => (s.dead ? s : { ...s, b4mExploredThisRound: 0 })),
    };
    // A forced Siege Round has now opened; the marker must not fire again.
    if (forcedSiegeRound && state.b4mSiege !== undefined) {
      next = { ...next, b4mSiege: { ...state.b4mSiege, startRoundTurn: undefined } };
    }
    // LO-016 Flooded Caves: one Flood Counter at the start of every Round.
    if (next.b4mActiveLocation?.cardId === 'b4m-lo-016') {
      const loc = next.b4mActiveLocation;
      next = {
        ...next,
        b4mActiveLocation: { ...loc, counters: { ...loc.counters, flood: (loc.counters.flood ?? 0) + 1 } },
      };
    }
  }

  // Clear any pre-reveal markers left over from an unfinished Explore so a
  // fresh turn can offer them again.
  const activeAtStart = next.seats[next.activeSeat];
  if (activeAtStart !== undefined
    && (activeAtStart.b4mGuessPending === true
      || activeAtStart.b4mPendingGuess !== undefined
      || activeAtStart.b4mExplosivePending === true
      || activeAtStart.b4mFlashGrenadeBottom !== undefined
      || activeAtStart.b4mFlashGrenadeSkip === true
      || activeAtStart.b4mRevealFromBottomChoice !== undefined)) {
    next = {
      ...next,
      seats: next.seats.map(s => (s.seat === next.activeSeat
        ? {
            ...s,
            b4mGuessPending: undefined,
            b4mPendingGuess: undefined,
            b4mExplosivePending: undefined,
            b4mFlashGrenadeBottom: undefined,
            b4mFlashGrenadeSkip: undefined,
            b4mRevealFromBottomChoice: undefined,
          }
        : s)),
    };
  }

  const active = next.seats[next.activeSeat];
  const faceDown = active === undefined || active.downed === true || active.dead === true;
  const countdown = next.b4mCountdown;
  if (!faceDown && countdown !== undefined && countdown.length > 0) {
    next = {
      ...next,
      b4mCountdown: countdown.map(entry => (
        entry.revealed || entry.timeCounters <= 0
          ? entry
          : { ...entry, timeCounters: entry.timeCounters - 1 }
      )),
    };
  }

  // MA-092 Enhanced C-Virus is offered by the Explore flow itself, right
  // before the carrier battles (carrier-only, once per Explore).

  return next;
}

/** Countdown cards whose Time Counters ran out: they count as Revealed by the
 *  next Explore and join that battle (B4M p.29). */
export function b4mCountdownRevealable(state: GameState): readonly B4mCountdownEntry[] {
  return (state.b4mCountdown ?? []).filter(entry => !entry.revealed && entry.timeCounters <= 0);
}

/** Drop ids from the `supply` list (the shared "not in a deck/hand" registry).
 *
 *  A card that enters the Countdown Area is registered there (and in
 *  `supply`); once it leaves the Countdown Area — Defeated into a trophy row,
 *  removed from the game, or sent back to the Mansion — the stale `supply`
 *  entry must go too, or the card would sit in two zones at once. */
function b4mWithoutSupply(state: GameState, ids: ReadonlySet<string>): GameState {
  const supply = state.supply ?? [];
  const filtered = supply.filter(id => !ids.has(id));
  return filtered.length === supply.length ? state : { ...state, supply: filtered };
}

/** Remove cards from the Countdown Area (Defeated or sent to the Mansion). */
export function b4mClearCountdown(state: GameState, instanceIds: readonly string[]): GameState {
  const ids = new Set(instanceIds);
  const list = state.b4mCountdown ?? [];
  if (!list.some(entry => ids.has(entry.instanceId))) return state;
  return b4mWithoutSupply(
    { ...state, b4mCountdown: list.filter(entry => !ids.has(entry.instanceId)) },
    ids,
  );
}

/**
 * Spend a successful Explore's excess Damage on Infected still waiting in the
 * Countdown Area. Cheapest remaining Health first (deterministic until the
 * player-facing allocation prompt exists). Marked Damage persists, but only
 * full defeats are taken here; a partial spill is dropped.
 */
export function b4mApplyCountdownExcess(
  state: GameState,
  excessDamage: number,
): { state: GameState; defeatedIds: readonly string[] } {
  const list = state.b4mCountdown ?? [];
  if (excessDamage <= 0 || list.length === 0) return { state, defeatedIds: [] };
  const candidates = list
    .map((entry, index) => {
      const def = state.cardDefs[state.cards[entry.instanceId]?.cardId ?? ''];
      return { entry, index, def };
    })
    .filter(x => x.def?.type === 'infected');
  const hpOf = (x: (typeof candidates)[number]): number =>
    Math.max((x.def?.hp ?? 0) - x.entry.damage, 0);
  const order = [...candidates].sort((a, b) => (hpOf(a) - hpOf(b)) || (a.index - b.index));
  let remaining = excessDamage;
  const defeatedIds: string[] = [];
  const damaged = new Map<string, number>();
  for (const x of order) {
    if (remaining <= 0) break;
    const hp = hpOf(x);
    if (hp <= remaining) {
      remaining -= hp;
      defeatedIds.push(x.entry.instanceId);
    } else {
      // B4M p.29: marked Damage persists in the Countdown Area, so a partial
      // spill is kept even when it does not Defeat the card.
      damaged.set(x.entry.instanceId, x.entry.damage + remaining);
      remaining = 0;
    }
  }
  if (defeatedIds.length === 0 && damaged.size === 0) return { state, defeatedIds };
  const gone = new Set(defeatedIds);
  const nextList = list
    .filter(entry => !gone.has(entry.instanceId))
    .map(entry => {
      const damage = damaged.get(entry.instanceId);
      return damage === undefined ? entry : { ...entry, damage };
    });
  return {
    state: b4mWithoutSupply(
      { ...state, b4mCountdown: nextList },
      gone,
    ),
    defeatedIds,
  };
}

/**
 * MA-079 Derek Simmons (FINAL BATTLE): while it waits in the Countdown Area,
 * every Infected with "Zombie" in its name that is Revealed from the Countdown
 * Area Heals it by 20 (i.e. removes 20 marked Damage).
 */
export function b4mHealCountdownZombieReveal(
  state: GameState,
  revealed: readonly B4mCountdownEntry[],
): GameState {
  const zombies = revealed.filter(entry => {
    const def = state.cardDefs[state.cards[entry.instanceId]?.cardId ?? ''];
    return def?.type === 'infected' && def.name.toLowerCase().includes('zombie');
  }).length;
  if (zombies === 0) return state;
  const list = state.b4mCountdown ?? [];
  if (!list.some(entry => entry.cardId === 'b4m-ma-079')) return state;
  return {
    ...state,
    b4mCountdown: list.map(entry => (
      entry.cardId === 'b4m-ma-079'
        ? { ...entry, damage: Math.max(0, entry.damage - 20 * zombies) }
        : entry
    )),
  };
}

/** Record that `seat` has Explored this Round (satisfies the Co-Op rule). */
export function recordB4mExplore(state: GameState, seat: number): GameState {
  const round = state.b4mRound;
  if (round === undefined) return state;
  // Count every Explore: MA-093 Siege's following Round requires two, so the
  // plain "has Explored" list cannot answer it.
  const current = state.seats[seat];
  const nextCount = (current?.b4mExploredThisRound ?? 0) + 1;
  const seats = state.seats.map(s => (s.seat === seat ? { ...s, b4mExploredThisRound: nextCount } : s));
  if (round.exploredThisTurn.includes(seat)) {
    return { ...state, seats };
  }
  return {
    ...state,
    seats,
    b4mRound: { ...round, exploredThisTurn: [...round.exploredThisTurn, seat] },
  };
}

/**
 * The face-down Location B reached the top of the Mansion (B4M p.28). It
 * replaces Location A as the active Location, the Mansion moves to Part B, and
 * Easy Mode heals every Character to full ("when the 2nd Location is
 * Revealed"). Location cards never consume the Explore that turned them up.
 */
// ---------------------------------------------------------------------------
// Civilian tokens (LO-009 Tower Blocks / LO-014 Cathedral)
// ---------------------------------------------------------------------------

/** The four Civilian Characters both Locations place: 2x CH-024, 2x CH-025. */
const B4M_CIVILIAN_SOURCE_IDS = ['b4m-ch-024', 'b4m-ch-024', 'b4m-ch-025', 'b4m-ch-025'] as const;

function b4mNewCivilians(state: GameState, locationInstanceId: string): readonly B4mCivilianState[] {
  const hp = state.cardDefs['b4m-ch-024']?.maxHp ?? 50;
  return B4M_CIVILIAN_SOURCE_IDS.map(sourceCardId => ({
    locationInstanceId,
    hp,
    rescued: false,
    sourceCardId,
  }));
}

/** LO-014 Cathedral: place the 4 Civilian Characters when it is Revealed. */
export function b4mSeedCivilians(state: GameState, locationInstanceId: string): GameState {
  const existing = state.b4mCivilians ?? [];
  if (existing.some(c => c.locationInstanceId === locationInstanceId)) return state;
  return { ...state, b4mCivilians: [...existing, ...b4mNewCivilians(state, locationInstanceId)] };
}

/** Index of the living Civilian that must take Damage: the lowest Health one
 *  (the Civilian card's own rule). -1 when none is left. */
function b4mLowestCivilianIndex(civilians: readonly B4mCivilianState[]): number {
  let idx = -1;
  for (let i = 0; i < civilians.length; i += 1) {
    const c = civilians[i]!;
    if (c.rescued || c.hp <= 0) continue;
    if (idx === -1 || c.hp < civilians[idx]!.hp) idx = i;
  }
  return idx;
}

/** "When an Infected is not Defeated, 1 Civilian takes N Damage." */
function b4mHitOneCivilian(state: GameState, amount: number): { state: GameState; defeated: boolean } {
  const list = state.b4mCivilians ?? [];
  const idx = b4mLowestCivilianIndex(list);
  if (idx === -1) return { state, defeated: false };
  const hp = list[idx]!.hp - amount;
  const civilians = list.map((c, i) => (i === idx ? { ...c, hp: Math.max(0, hp) } : c));
  return { state: { ...state, b4mCivilians: civilians }, defeated: hp <= 0 };
}

/** LO-009: "you can Rescue a Civilian (remove it from the Game face up)."
 *  Auto-rescues the lowest-Health living Civilian. */
function b4mRescueOneCivilian(state: GameState): GameState {
  const list = state.b4mCivilians ?? [];
  const idx = b4mLowestCivilianIndex(list);
  if (idx === -1) return state;
  return {
    ...state,
    b4mCivilians: list.map((c, i) => (i === idx ? { ...c, rescued: true } : c)),
  };
}

/** LO-014: "When a Civilian is Defeated, each Player chooses an Infected
 *  attached to their Character and puts it on the bottom of the Mansion."
 *  The choice is automated as the first attached Infected for each seat. */
function b4mCivilianDefeatedBottomsInfected(state: GameState): GameState {
  let next = state;
  for (const seat of state.seats) {
    const chosen = seat.attached.find(id =>
      next.cardDefs[next.cards[id]?.cardId ?? '']?.type === 'infected');
    if (chosen === undefined) continue;
    const inst = next.cards[chosen];
    next = {
      ...next,
      seats: next.seats.map(s => (s.seat === seat.seat
        ? { ...s, attached: s.attached.filter(id => id !== chosen) }
        : s)),
      mansionDeck: [...next.mansionDeck, chosen],
      ...(inst === undefined
        ? {}
        : { cards: { ...next.cards, [chosen]: { ...inst, location: { zone: 'mansionDeck' as const, index: next.mansionDeck.length } } } }),
    };
  }
  return next;
}

/** LO-014: shuttle a named Side card into the Mansion (shuffled), once per
 *  game because it leaves the Side pile. */
function b4mShuttleSideIntoMansion(state: GameState, needle: string): GameState {
  const id = (state.b4mMansion?.side ?? []).find(sid => b4mNameMatches(state, sid, needle));
  if (id === undefined) return state;
  const inst = state.cards[id];
  if (inst === undefined) return state;
  const mixed = shuffle(makeRng(state.rngState), [...state.mansionDeck, id]);
  return {
    ...state,
    cards: { ...state.cards, [id]: { ...inst, location: { zone: 'mansionDeck', index: 0 } } },
    mansionDeck: mixed.value,
    rngState: mixed.rng.s,
    supply: (state.supply ?? []).filter(sid => sid !== id),
    b4mMansion: state.b4mMansion === undefined
      ? undefined
      : { ...state.b4mMansion, side: state.b4mMansion.side.filter(sid => sid !== id) },
  };
}

// ---------------------------------------------------------------------------
// Key Items (LO-003 / LO-017 / LO-019) and LO-002's Buy surcharge
// ---------------------------------------------------------------------------

const B4M_KEY_ITEM_ID = 'b4m-it-003';

/** LO-002 Edonia - Mountain: "Weapons and Items cost 10 more Gold to Buy. If an
 *  Infected with \"Ustanak\" in its name has been Defeated this Game, ignore
 *  this effect." Defeated Infected stay attached as trophies, so their names
 *  can be read back from `attached`. */
export function b4mBuyCostSurcharge(state: GameState, def: CardDef | undefined): number {
  if (state.b4mActiveLocation?.cardId !== 'b4m-lo-002' || def === undefined) return 0;
  if (def.type !== 'weapon' && def.type !== 'item') return 0;
  const ustanakDefeated = attachedDefs(state).some(d => d.name.toLowerCase().includes('ustanak'));
  return ustanakDefeated ? 0 : 10;
}

/** Key Items attached to all Characters (the LO-003/017/019 thresholds). */
export function b4mKeyItemCount(state: GameState): number {
  return state.seats.reduce((sum, seat) => sum + seat.attached.filter(id =>
    state.cards[id]?.cardId === B4M_KEY_ITEM_ID).length, 0);
}

/** Key Item: "When you Gain this Item, attach it to your Character." Takes the
 *  card out of whatever zone the normal Gain routed it to and counts its
 *  Decoration. */
export function b4mAttachKeyItem(state: GameState, seat: number, instanceId: string): GameState {
  const inst = state.cards[instanceId];
  if (inst === undefined || inst.cardId !== B4M_KEY_ITEM_ID) return state;
  const decorations = state.cardDefs[inst.cardId]?.decorations ?? 1;
  const stripped: GameState = {
    ...state,
    seats: state.seats.map(s => ({
      ...s,
      hand: s.hand.filter(id => id !== instanceId),
      discard: s.discard.filter(id => id !== instanceId),
      playArea: s.playArea.filter(id => id !== instanceId),
      inventory: s.inventory.filter(id => id !== instanceId),
    })),
  };
  return {
    ...stripped,
    cards: { ...stripped.cards, [instanceId]: { ...inst, location: { zone: 'attached', index: 0, seat } } },
    seats: stripped.seats.map(s => (s.seat === seat
      ? { ...s, attached: [...s.attached, instanceId], decorations: s.decorations + decorations }
      : s)),
  };
}

/** LO-019 Tall Oaks - Crypt: "the Exploring Player Gains 1 \"Key Item\" card
 *  from outside the Game." Creates a fresh copy and attaches it. */
export function b4mGainKeyItemFromOutside(state: GameState, seat: number): GameState {
  let n = Object.keys(state.cards).length;
  let id = `${B4M_KEY_ITEM_ID}#outside-${n}`;
  while (state.cards[id] !== undefined) {
    n += 1;
    id = `${B4M_KEY_ITEM_ID}#outside-${n}`;
  }
  const seeded: GameState = {
    ...state,
    cards: { ...state.cards, [id]: { instanceId: id, cardId: B4M_KEY_ITEM_ID, location: { zone: 'supply', index: 0 } } },
  };
  return b4mAttachKeyItem(seeded, seat, id);
}

/** LO-019 Tall Oaks - Crypt: after an Explore resolves, compare the recorded
 *  guess with the Decorations of the cards it Revealed. If an Event was among
 *  them and every guess since the previous Event was correct, the exploring
 *  Player Gains a Key Item from outside the game. */
export function b4mApplyGuessResult(
  state: GameState,
  seat: number,
  revealedIds: readonly string[],
): GameState {
  const guess = state.seats[seat]?.b4mPendingGuess;
  if (guess === undefined) return state;
  const actual = revealedIds.reduce(
    (sum, id) => sum + (state.cardDefs[state.cards[id]?.cardId ?? '']?.decorations ?? 0),
    0,
  );
  const correct = guess === actual;
  const allCorrect = (state.b4mGuessAllCorrect ?? true) && correct;
  const eventRevealed = revealedIds.some(id =>
    state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'event');
  let next: GameState = {
    ...state,
    b4mGuessAllCorrect: eventRevealed ? true : allCorrect,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, b4mPendingGuess: undefined } : s)),
  };
  if (eventRevealed && allCorrect) next = b4mGainKeyItemFromOutside(next, seat);
  return next;
}

/** Key Item: "When this Item is in the Resource Area and the Location does not
 *  have \"Key Item\" in its text, remove this Item from the game." */
export function b4mKeyItemCleanup(state: GameState): GameState {
  const active = state.b4mActiveLocation;
  if (active === undefined) return state;
  const text = state.cardDefs[active.cardId]?.text ?? '';
  if (text.toLowerCase().includes('key item')) return state;
  const doomed = new Set<string>();
  for (const pile of Object.values(state.marketPiles ?? {})) {
    for (const id of pile.cards) {
      if (state.cards[id]?.cardId === B4M_KEY_ITEM_ID) doomed.add(id);
    }
  }
  if (doomed.size === 0) return state;
  return {
    ...state,
    marketPiles: Object.fromEntries(Object.entries(state.marketPiles ?? {}).map(([key, pile]) => [
      key,
      { ...pile, cards: pile.cards.filter(id => !doomed.has(id)) },
    ])),
    removed: [...(state.removed ?? []), ...doomed],
    supply: (state.supply ?? []).filter(id => !doomed.has(id)),
    cards: Object.fromEntries(Object.entries(state.cards).map(([id, inst]) => [
      id,
      doomed.has(id) ? { ...inst, location: { zone: 'removed' as const, index: 0 } } : inst,
    ])),
  };
}

/** B4M-MA-010 J'avo Gangster (Stun Rod): "When this Infected is Defeated, you
 *  can shuffle a Resource Pile in the Resource Area." The optional choice is
 *  auto-resolved to a random pile with at least two cards so bots and previews
 *  never need a prompt (documented approximation). */
export function b4mShuffleRandomResourcePile(state: GameState): GameState {
  const piles = Object.values(state.marketPiles ?? {}).filter(p => p.cards.length >= 2);
  if (piles.length === 0) return state;
  const pick = nextInt(makeRng(state.rngState), piles.length);
  const chosen = piles[pick.value];
  if (chosen === undefined) return state;
  const r = shuffle(pick.rng, chosen.cards);
  return {
    ...state,
    rngState: r.rng.s,
    marketPiles: { ...state.marketPiles, [chosen.pileId]: { ...chosen, cards: [...r.value] } },
  };
}

function b4mDamageAllCharacters(state: GameState, amount: number): GameState {
  let next = state;
  for (const seat of state.seats) {
    if (seat.dead) continue;
    next = dealDamageToCharacter(next, seat.seat, amount);
  }
  return next;
}

/** LO-003 "Break out!" / LO-019 "Secret Room" style optional gains: offer each
 *  living Player the top card of any Resource pile. */
function b4mResourceGainPrompts(state: GameState): GameState {
  const tops: string[] = [];
  for (const pile of Object.values(state.marketPiles ?? {})) {
    const top = pile.cards[0];
    if (top !== undefined) tops.push(top);
  }
  if (tops.length === 0) return state;
  const prompts = state.seats
    .filter(seat => !seat.dead && !seat.downed)
    .map(seat => ({
      id: `b4mResourceGain-${seat.seat}-${state.version}`,
      seat: seat.seat,
      text: 'Break out! Gain 1 card from the Resource Area.',
      options: [...tops, 'Decline'],
      payload: { kind: 'b4mResourceGain' },
    }));
  return { ...state, prompts: [...state.prompts, ...prompts] };
}

/** LO-019 "Secret Room" (5+ Key Items): each Player may Discard their whole
 *  Inventory, then Trash up to 2 cards in the resulting Discard Pile. The
 *  yes/no prompt is answered per seat; accepting appends the usual
 *  `trashUpToTwoFromDiscard` chain. */
function b4mSecretRoomPrompts(state: GameState): GameState {
  const prompts = state.seats
    .filter(seat => !seat.dead && !seat.downed)
    .map(seat => ({
      id: `b4mSecretRoom-${seat.seat}-${state.version}`,
      seat: seat.seat,
      text: 'Secret Room: Discard your Inventory? Then you may Trash up to 2 cards in your Discard Pile.',
      options: ['Yes', 'No'] as readonly string[],
      payload: { kind: 'b4mSecretRoom' },
    }));
  if (prompts.length === 0) return state;
  return { ...state, prompts: [...state.prompts, ...prompts] };
}

/** LO-003 / LO-017 / LO-019: "When another Location card is Revealed, apply
 *  the following effects for the total number of Key Items attached to all
 *  Characters." */
export function b4mKeyItemReplacement(state: GameState, previousLocationCardId: string | undefined): GameState {
  if (previousLocationCardId !== 'b4m-lo-003'
    && previousLocationCardId !== 'b4m-lo-017'
    && previousLocationCardId !== 'b4m-lo-019') {
    return state;
  }
  const count = b4mKeyItemCount(state);
  if (previousLocationCardId === 'b4m-lo-017') {
    if (count < 3) return { ...state, b4mForcedLoss: true };
    // The two Rasklapanje clauses live in the battle triggers; the optional
    // "shuffle 1 Resource Pile" is purely informational and stays automated.
    return state;
  }
  if (previousLocationCardId === 'b4m-lo-019') {
    if (count <= 1) return { ...state, b4mForcedLoss: true };
    if (count === 2) return b4mDamageAllCharacters(state, 100);
    // 3-4 "Survived": no effect.
    if (count >= 5) return b4mSecretRoomPrompts(state);
    return state;
  }
  // LO-003 Trapped / Narrow Escape / Escape / Break out!
  if (count <= 1) return { ...state, b4mForcedLoss: true };
  if (count <= 3) return b4mDamageAllCharacters(state, 30);
  if (count >= 6) return b4mResourceGainPrompts(state);
  return state;
}

export function revealB4mLocation(state: GameState, locationInstanceId: string): GameState {
  const mansion = state.b4mMansion;
  const instance = state.cards[locationInstanceId];
  if (mansion === undefined || instance === undefined || locationInstanceId !== mansion.locationB) {
    return state;
  }
  let next: GameState = state;
  // The Location that is being replaced, for its own "when another Location is
  // Revealed" clause (LO-003/017/019 Key Items).
  const replacedLocationCardId = state.b4mActiveLocation?.cardId;
  // LO-009 Tower Blocks: "When another Location is Revealed, each Player gets
  // +10 Gold during their next turn for each Civilian that was Rescued, then
  // remove all Civilians from the Game."
  if (next.b4mActiveLocation?.cardId === 'b4m-lo-009' && (next.b4mCivilians ?? []).length > 0) {
    const rescued = (next.b4mCivilians ?? []).filter(c => c.rescued).length;
    if (rescued > 0) {
      next = {
        ...next,
        seats: next.seats.map(seat => (seat.dead
          ? seat
          : { ...seat, bonusGoldAtTurnStart: (seat.bonusGoldAtTurnStart ?? 0) + 10 * rescued })),
      };
    }
    next = { ...next, b4mCivilians: [] };
  }
  next = {
    ...next,
    cards: {
      ...next.cards,
      [locationInstanceId]: { ...instance, location: { zone: 'supply', index: 0 } },
    },
    supply: (next.supply ?? []).includes(locationInstanceId)
      ? next.supply
      : [...(next.supply ?? []), locationInstanceId],
    b4mActiveLocation: { instanceId: locationInstanceId, cardId: instance.cardId, counters: {} },
    b4mMansion: { ...mansion, phase: 'partB', locationB: undefined },
  };
  // LO-016 Flooded Caves: "When this Location is Revealed ... put a Flood
  // Counter on it." Its round-start counter is added in `b4mTurnStart`.
  if (instance.cardId === 'b4m-lo-016') {
    next = {
      ...next,
      b4mActiveLocation: { ...next.b4mActiveLocation!, counters: { flood: 1 } },
    };
  }
  // LO-014 Cathedral: place the 4 Civilian Characters next to the Location.
  if (instance.cardId === 'b4m-lo-014') {
    next = b4mSeedCivilians(next, locationInstanceId);
  }
  // LO-003 / LO-017 / LO-019: the replaced Location's Key Item thresholds.
  next = b4mKeyItemReplacement(next, replacedLocationCardId);
  // Key Items still sitting in a Resource pile when the new Location has no
  // "Key Item" in its text leave the game.
  next = b4mKeyItemCleanup(next);
  if (state.b4mEasyMode === true) {
    next = {
      ...next,
      seats: next.seats.map(seat => (seat.dead || seat.downed ? seat : { ...seat, hp: seat.maxHp })),
    };
  }
  return next;
}

/**
 * True from the first non-safe Round until the seat has Explored at least
 * once this Round. The endTurn validator shares `mustExploreNow`, so this is
 * the single source of truth for the Co-Op "must Explore" rule.
 */
export function b4mMustExplore(state: GameState, seat: number): boolean {
  const round = state.b4mRound;
  if (round === undefined || round.number < round.mandatoryFrom) {
    return false;
  }
  // MA-093 Siege: the Round it starts waives the mandatory Explore; the
  // following Round requires two.
  const siege = state.b4mSiege;
  if (siege !== undefined && round.number === siege.noMandatoryRound) {
    return false;
  }
  const required = siege !== undefined && round.number === siege.doubleMandatoryRound ? 2 : 1;
  const explored = state.seats[seat]?.b4mExploredThisRound
    ?? (round.exploredThisTurn.includes(seat) ? 1 : 0);
  return explored < required;
}

/** MA-093 Siege: mark the NEXT Round as the Siege Round (the one that grants
 *  +1 Buy and waives the mandatory Explore) and the Round after it as the
 *  double-Explore Round.
 *
 *  The printed card starts the new Round "at the end of this turn", so the
 *  turn immediately after the reveal is recorded in `startRoundTurn`;
 *  `b4mTurnStart` uses it to roll the Round over even when the reveal did not
 *  land on the last seat of the current Round. If the reveal DID land on the
 *  last seat, the natural wrap and the forced start coincide and the Round
 *  still advances exactly once. */
export function b4mApplySiege(state: GameState): GameState {
  const round = state.b4mRound;
  if (round === undefined) return state;
  const siegeRound = round.number + 1;
  return {
    ...state,
    b4mSiege: {
      noMandatoryRound: siegeRound,
      buyRound: siegeRound,
      exploreRound: siegeRound + 1,
      doubleMandatoryRound: siegeRound + 1,
      startRoundTurn: state.turnNumber + 1,
    },
  };
}

/** MA-093 Siege: during the Round it starts, each Player may shuffle their
 *  Discard Pile into their Inventory at the end of their turn. */
export function b4mSiegeShufflePrompt(state: GameState, seat: number): Prompt | undefined {
  const round = state.b4mRound;
  const siege = state.b4mSiege;
  const player = state.seats[seat];
  if (round === undefined || siege === undefined || player === undefined) return undefined;
  if (siege.buyRound !== round.number) return undefined;
  if (player.dead === true || player.discard.length === 0) return undefined;
  if (player.b4mSiegeShuffledTurn === state.turnNumber) return undefined;
  return {
    id: `b4m-siege-shuffle-${seat}-v${state.version}`,
    seat,
    text: 'Siege: shuffle your Discard Pile into your Inventory?',
    options: ['Shuffle Discard into Inventory', 'Decline'],
    payload: { kind: 'b4mSiegeShuffle' },
  };
}

/** MA-092 Enhanced C-Virus: the Character carrying the Event may Trash cards
 *  from their Hand or Play Area for +10 Damage each this turn. The option
 *  list is capped so the prompt stays usable; choosing a card re-raises the
 *  offer while more cards remain. */
export function b4mCvirusTrashPrompt(state: GameState, seat: number): Prompt | undefined {
  const player = state.seats[seat];
  if (player === undefined || player.dead === true || player.downed === true) return undefined;
  const carries = player.attached.some(id => state.cards[id]?.cardId === 'b4m-ma-092');
  if (!carries) return undefined;
  const eligible = [...player.playArea, ...player.hand]
    .filter(id => state.cards[id] !== undefined)
    .slice(0, 12);
  if (eligible.length === 0) return undefined;
  return {
    id: `b4m-cvirus-${seat}-v${state.version}`,
    seat,
    text: 'Enhanced C-Virus: Trash cards from your Hand or Play Area for +10 Damage each this turn?',
    options: ['Skip', ...eligible],
    payload: { kind: 'b4mCvirusTrash' },
  };
}

// ---------------------------------------------------------------------------
// Chapter 3 Location BOSS summoning (LO-006 / LO-012 / LO-018 / LO-024)
// ---------------------------------------------------------------------------

interface B4mLocationBossDef {
  readonly boss: string;
  readonly counters: number;
  /** Extra cards shuffled into the Mansion when the BOSS is summoned. */
  readonly mansionCards?: readonly string[];
  /** LO-006 removes the Mansion from the game after summoning. */
  readonly removeMansion?: boolean;
  /** LO-006 returns Ustanak with one fewer Time Counter each time. */
  readonly shrinkingReturn?: boolean;
}

const B4M_LOCATION_BOSSES: Readonly<Record<string, B4mLocationBossDef>> = {
  'b4m-lo-006': {
    boss: 'b4m-ma-051',
    counters: 4,
    removeMansion: true,
    shrinkingReturn: true,
  },
  'b4m-lo-012': {
    boss: 'b4m-ma-056',
    counters: 4,
    mansionCards: ['b4m-ma-055', 'b4m-ma-055', 'b4m-ma-055', 'b4m-ma-092'],
  },
  'b4m-lo-018': {
    boss: 'b4m-ma-079',
    counters: 4,
    mansionCards: ['b4m-ma-096'],
  },
  'b4m-lo-024': {
    boss: 'b4m-ma-082',
    counters: 4,
  },
};

/** Defeated Infected attached to any Character, as defs. */
function attachedDefs(state: GameState): CardDef[] {
  const defs: CardDef[] = [];
  for (const seat of state.seats) {
    for (const instanceId of seat.attached) {
      const inst = state.cards[instanceId];
      const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
      if (def !== undefined) defs.push(def);
    }
  }
  return defs;
}

/** Number of attached trophies whose name contains `needle`. MA-095 Rapid
 *  Mutation checks for three "Simmons" cards. */
export function b4mCountAttachedNamed(state: GameState, needle: string, exclude?: string): number {
  return attachedDefs(state).filter(def => (
    def.name.toLowerCase().includes(needle.toLowerCase())
    && (exclude === undefined || !def.name.toLowerCase().includes(exclude.toLowerCase()))
  )).length;
}

/** Create a fresh instance and put it at the top of the Countdown Area. */
function spawnIntoCountdown(
  state: GameState,
  cardId: string,
  timeCounters: number,
  options: { readonly returnCounters?: number } = {},
): GameState {
  if (state.cardDefs[cardId] === undefined) return state;
  let n = 0;
  let instanceId = `${cardId}#b4m${state.version}`;
  while (state.cards[instanceId] !== undefined) {
    n += 1;
    instanceId = `${cardId}#b4m${state.version}-${n}`;
  }
  const entry: B4mCountdownEntry = {
    instanceId,
    cardId,
    timeCounters,
    damage: 0,
    revealed: false,
    ...(options.returnCounters !== undefined ? { returnCounters: options.returnCounters } : {}),
  };
  return {
    ...state,
    cards: {
      ...state.cards,
      [instanceId]: { instanceId, cardId, location: { zone: 'supply', index: 0 } },
    },
    supply: [...(state.supply ?? []), instanceId],
    b4mCountdown: [...(state.b4mCountdown ?? []), entry],
  };
}

/** Create a fresh instance and shuffle it into the Mansion. */
function spawnIntoMansion(state: GameState, cardId: string): GameState {
  if (state.cardDefs[cardId] === undefined) return state;
  let n = 0;
  let instanceId = `${cardId}#b4mM${state.version}`;
  while (state.cards[instanceId] !== undefined) {
    n += 1;
    instanceId = `${cardId}#b4mM${state.version}-${n}`;
  }
  const cards = {
    ...state.cards,
    [instanceId]: { instanceId, cardId, location: { zone: 'mansionDeck' as const, index: 0 } },
  };
  const mixed = shuffle(makeRng(state.rngState), [...state.mansionDeck, instanceId]);
  return { ...state, cards, mansionDeck: mixed.value, rngState: mixed.rng.s };
}

/**
 * Apply the active Location's on-Defeat bookkeeping and summon a Chapter 3
 * Final Battle BOSS when its condition is met. Called after every action; the
 * check is idempotent through `b4mLocationBossSpawned`.
 *
 * `defeatedInfectedIds` are the Infected that joined a trophy row during this
 * action (the caller diffs the attached lists).
 */
export function b4mLocationDefeatEffects(
  state: GameState,
  defeatedInfectedIds: readonly string[],
): GameState {
  const active = state.b4mActiveLocation;
  if (active === undefined) return state;
  let next = state;
  const corruptedBefore = active.counters.corrupted ?? 0;

  // LO-024: each Defeated Carla Spore adds a Corrupted Counter.
  if (active.cardId === 'b4m-lo-024') {
    const spores = defeatedInfectedIds.filter(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.name === 'Carla Spore').length;
    if (spores > 0) {
      next = {
        ...next,
        b4mActiveLocation: {
          ...active,
          counters: { ...active.counters, corrupted: corruptedBefore + spores },
        },
      };
    }
  }

  if (next.b4mLocationBossSpawned !== undefined) return next;
  const bossDef = B4M_LOCATION_BOSSES[active.cardId];
  if (bossDef === undefined) return next;

  const attached = attachedDefs(next);
  const hasName = (needle: string, exclude?: string): boolean => attached.some(def => (
    def.name.toLowerCase().includes(needle.toLowerCase())
    && (exclude === undefined || !def.name.toLowerCase().includes(exclude.toLowerCase()))
  ));
  let summon = false;
  switch (active.cardId) {
    case 'b4m-lo-006':
      summon = hasName('Ustanak', 'final battle') && b4mCountAttachedNamed(next, 'Ustanak', 'final battle') >= 3;
      break;
    case 'b4m-lo-012':
      summon = hasName('Haos') && !hasName('final battle');
      break;
    case 'b4m-lo-018':
      summon = hasName('Simmons', 'final battle') && b4mCountAttachedNamed(next, 'Simmons', 'final battle') >= 3;
      break;
    case 'b4m-lo-024': {
      // The 8th Spore is revealed with the 7 Counters already in play (20+70).
      const strongSpore = defeatedInfectedIds.some(id => {
        const def = next.cardDefs[next.cards[id]?.cardId ?? ''];
        return def?.name === 'Carla Spore' && 20 + 10 * corruptedBefore >= 90;
      });
      summon = strongSpore || next.mansionDeck.length === 0;
      break;
    }
    default:
      break;
  }
  if (!summon) return next;

  let out = spawnIntoCountdown(next, bossDef.boss, bossDef.counters, {
    returnCounters: bossDef.counters,
  });
  for (const cardId of bossDef.mansionCards ?? []) {
    out = spawnIntoMansion(out, cardId);
  }
  out = {
    ...out,
    b4mLocationBossSpawned: bossDef.boss,
    ...(bossDef.removeMansion === true
      ? {
          // "Remove the Mansion from the Game": the remaining Part B cards
          // leave every zone (they are never Revealed again).
          removed: [...(out.removed ?? []), ...out.mansionDeck],
          mansionDeck: [] as readonly string[],
          b4mMansion: out.b4mMansion === undefined
            ? undefined
            : { ...out.b4mMansion, phase: 'finalBattle' as const },
        }
      : {}),
  };
  return out;
}

/** How many Time Counters a Final Battle BOSS returns with, if it should
 *  return to the Countdown Area when not Defeated. */
export function b4mCountdownReturnCounters(entry: B4mCountdownEntry): number | undefined {
  const active = entry.cardId;
  switch (active) {
    case 'b4m-ma-051': // LO-006: one fewer than last time.
      return Math.max((entry.returnCounters ?? 4) - 1, 0);
    case 'b4m-ma-056': // LO-012: 4.
    case 'b4m-ma-079': // LO-018: 4.
    case 'b4m-ma-082': // LO-024: 4.
      return 4;
    default:
      return undefined;
  }
}

/**
 * Resolve the Countdown cards that joined a battle. Defeated entries are
 * removed; a not-Defeated Final Battle BOSS goes back into the Countdown Area
 * instead of the Mansion with its printed Time Counters and its marked Damage
 * (MA-082 additionally Heals its Corrupted-Counter amount).
 */
export function b4mResolveCountdownLeavers(
  state: GameState,
  joinedIds: readonly string[],
  defeatedIds: readonly string[],
): GameState {
  const joined = new Set(joinedIds);
  const defeated = new Set(defeatedIds);
  const list = state.b4mCountdown ?? [];
  let next = state;
  const keep = new Set<string>();
  for (const entry of list) {
    if (!joined.has(entry.instanceId) || defeated.has(entry.instanceId)) continue;
    const counters = b4mCountdownReturnCounters(entry);
    if (counters === undefined) continue;
    keep.add(entry.instanceId);
    // Marked Damage persists on a BOSS that was not Defeated. MA-082 Carla
    // Radames then Heals 10 for each Corrupted Counter on LO-024, which removes
    // that much marked Damage (only relevant now that damage persists).
    const corrupted = next.b4mActiveLocation?.cardId === 'b4m-lo-024'
      ? (next.b4mActiveLocation.counters.corrupted ?? 0)
      : 0;
    const damage = entry.cardId === 'b4m-ma-082'
      ? Math.max(0, entry.damage - 10 * corrupted)
      : entry.damage;
    next = {
      ...next,
      b4mCountdown: (next.b4mCountdown ?? []).map(e => (
        e.instanceId === entry.instanceId
          ? { ...e, timeCounters: counters, damage, revealed: false, returnCounters: counters }
          : e
      )),
    };
  }
  const remove = joinedIds.filter(id => !keep.has(id));
  return b4mClearCountdown(next, remove);
}

// ---------------------------------------------------------------------------
// ASSIST (B4M p.27)
// ---------------------------------------------------------------------------

/**
 * True when this seat may use ASSIST effects right now.
 *
 * - CS-017 Lone Wolf: "You cannot use ASSIST effects ...".
 * - LO-016 Flooded Caves: while it has an odd number of Flood Counters, no
 *   Player can use Assist effects.
 *
 * LO-023 group separation is not modelled yet (the groups themselves are a
 * later milestone); it will add its own check here.
 */
export function b4mAssistUserEligible(state: GameState, seat: number): boolean {
  if (b4mCampaignSkillActive(state, seat, 'b4m-cs-017')) return false;
  const loc = state.b4mActiveLocation;
  if (loc?.cardId === 'b4m-lo-016' && ((loc.counters.flood ?? 0) % 2 === 1)) return false;
  return true;
}

/** Instance ids in the seat's hand carrying an `infectedRevealed` Assist. */
export function b4mAssistCardsInHand(state: GameState, seat: number): readonly string[] {
  return (state.seats[seat]?.hand ?? []).filter(id => {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    return def?.assist?.when === 'infectedRevealed';
  });
}

/** Other seats that can answer the Assist window, in seat order. */
export function b4mEligibleAssistSeats(state: GameState, exploreSeat: number): readonly number[] {
  // CS-017 Lone Wolf: "... and other Players cannot use ASSIST effects on
  // your turn." So nobody may Assist the Lone Wolf's Explore.
  if (b4mCampaignSkillActive(state, exploreSeat, 'b4m-cs-017')) return [];
  return state.seats
    .filter(s => s.seat !== exploreSeat
      && b4mSameGroup(state, exploreSeat, s.seat)
      && !s.dead
      && b4mAssistUserEligible(state, s.seat)
      && b4mAssistCardsInHand(state, s.seat).length > 0)
    .map(s => s.seat)
    .sort((a, b) => a - b);
}

/** LO-023 Aircraft Carrier: two groups fixed at setup; Assist effects cannot
 *  cross them. No groups means one team. */
export function b4mSameGroup(state: GameState, a: number, b: number): boolean {
  const groups = state.b4mGroups;
  if (groups === undefined) return true;
  return groups.some(group => group.includes(a) && group.includes(b));
}

/** LO-004 Crash Site: the first Explosive Weapon left in the Resource Area. */
export function b4mExplosiveInResourceArea(
  state: GameState,
): { readonly pileId: string; readonly instanceId: string } | undefined {
  for (const pile of Object.values(state.marketPiles ?? {})) {
    for (const id of pile.cards) {
      const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
      if (def?.weaponType === 'explosive') return { pileId: pile.pileId, instanceId: id };
    }
  }
  return undefined;
}

/** LO-004: other seats holding a hand card that could pay the cost. */
export function b4mEligibleExplosiveSeats(state: GameState, exploreSeat: number): readonly number[] {
  return state.seats
    .filter(s => s.seat !== exploreSeat
      && b4mSameGroup(state, exploreSeat, s.seat)
      && !s.dead
      && s.hand.length > 0)
    .map(s => s.seat)
    .sort((a, b) => a - b);
}

/** (Re)open the LO-004 reaction prompt for the front seat in the queue. */
export function b4mExplosivePromptFor(state: GameState): GameState {
  const ask = state.b4mExplosiveAsk;
  if (ask === undefined) return state;
  const seat = ask.queue[0];
  if (seat === undefined) return state;
  const player = state.seats[seat];
  if (player === undefined || player.hand.length === 0) {
    return b4mExplosivePromptFor({ ...state, b4mExplosiveAsk: { ...ask, queue: ask.queue.slice(1) } });
  }
  const exploring = state.seats[ask.exploreSeat];
  return {
    ...state,
    prompts: [...state.prompts.filter(p => p.payload?.kind !== 'b4mExplosive'), {
      id: `b4m-explosive-${seat}-v${state.version}`,
      seat,
      text: `P${ask.exploreSeat + 1} is Exploring. Crash Site: discard a card and remove an Explosive in the Resource Area to give them +10 Damage this turn? They take 10 Damage.`,
      options: [...player.hand, 'Decline'],
      payload: { kind: 'b4mExplosive', exploreSeat: String(ask.exploreSeat) },
    }],
  };
}

/**
 * (Re)open the Assist prompt for the front seat in `b4mAssistAsk.queue`.
 * Seats with no usable card are skipped without a prompt.
 */
export function b4mAssistPromptFor(state: GameState): GameState {
  const ask = state.b4mAssistAsk;
  if (ask === undefined) return state;
  const seat = ask.queue[0];
  if (seat === undefined) return state;
  const cards = b4mAssistCardsInHand(state, seat);
  if (cards.length === 0) {
    return b4mAssistPromptFor({ ...state, b4mAssistAsk: { ...ask, queue: ask.queue.slice(1) } });
  }
  const infectedDef = state.cardDefs[state.cards[ask.infectedInstanceId]?.cardId ?? ''];
  return {
    ...state,
    prompts: [...state.prompts.filter(p => p.payload?.kind !== 'b4mAssist'), {
      id: `b4m-assist-${seat}-v${state.version}`,
      seat,
      text: `${infectedDef?.name ?? 'An Infected'} was Revealed. Use an ASSIST effect?`,
      options: [...cards, 'Decline'],
      payload: { kind: 'b4mAssist', exploreSeat: String(ask.exploreSeat), infected: ask.infectedInstanceId },
    }],
  };
}

/**
 * Pay an Assist card's printed cost from the user's hand: `trashSelf` removes
 * it from the game, `discardSelf` puts it in the Discard Pile.
 */
export function b4mPayAssistCost(
  state: GameState,
  seat: number,
  instanceId: string,
  cost: 'trashSelf' | 'discardSelf',
): GameState {
  const player = state.seats[seat];
  if (player === undefined || !player.hand.includes(instanceId)) return state;
  const hand = player.hand.filter(id => id !== instanceId);
  const seats = state.seats.map(s => (s.seat === seat
    ? { ...s, hand, ...(cost === 'discardSelf' ? { discard: [...s.discard, instanceId] } : {}) }
    : s));
  const current = state.cards[instanceId];
  if (current === undefined) return state;
  const cards = {
    ...state.cards,
    [instanceId]: {
      ...current,
      location: cost === 'discardSelf'
        ? { zone: 'discard' as const, index: player.discard.length, seat }
        : { zone: 'removed' as const, index: 0 },
    },
  };
  return cost === 'trashSelf'
    ? { ...state, seats, cards, removed: [...state.removed, instanceId] }
    : { ...state, seats, cards };
}

// ---------------------------------------------------------------------------
// Location battle triggers (B4M p.30-43)
// ---------------------------------------------------------------------------

export interface B4mBattleTriggerInfo {
  /** Seat that took the Explore (only used by "the Exploring Player Gains"). */
  readonly exploringSeat: number;
  /** Infected Revealed from the Mansion by this Explore (not Countdown
   *  joiners, which were already in play). */
  readonly revealedInfectedIds: readonly string[];
  /** Infected that joined a trophy row during this action. */
  readonly defeatedInfectedIds: readonly string[];
}

function b4mNameOf(state: GameState, instanceId: string): string {
  return state.cardDefs[state.cards[instanceId]?.cardId ?? '']?.name ?? '';
}

function b4mNameMatches(state: GameState, instanceId: string, needle: string, exclude?: string): boolean {
  const name = b4mNameOf(state, instanceId).toLowerCase();
  return name.includes(needle.toLowerCase())
    && (exclude === undefined || !name.includes(exclude.toLowerCase()));
}

/**
 * Move an existing card (Mansion survivor, Location B, or a Side card) into
 * the Countdown Area with `timeCounters` Time Counters. The card is removed
 * from the Mansion / Side pile and keeps its instance identity.
 */
export function moveB4mCardToCountdown(
  state: GameState,
  instanceId: string,
  timeCounters: number,
): GameState {
  const instance = state.cards[instanceId];
  if (instance === undefined) return state;
  const existing = (state.b4mCountdown ?? []).find(e => e.instanceId === instanceId);
  if (existing !== undefined) {
    return {
      ...state,
      b4mCountdown: (state.b4mCountdown ?? []).map(e => (
        e.instanceId === instanceId
          ? { ...e, timeCounters, damage: 0, revealed: false }
          : e
      )),
    };
  }
  return {
    ...state,
    cards: {
      ...state.cards,
      [instanceId]: { ...instance, location: { zone: 'supply' as const, index: 0 } },
    },
    mansionDeck: state.mansionDeck.filter(id => id !== instanceId),
    supply: (state.supply ?? []).includes(instanceId)
      ? state.supply
      : [...(state.supply ?? []), instanceId],
    b4mMansion: state.b4mMansion === undefined
      ? undefined
      : { ...state.b4mMansion, side: state.b4mMansion.side.filter(id => id !== instanceId) },
    b4mCountdown: [...(state.b4mCountdown ?? []), {
      instanceId,
      cardId: instance.cardId,
      timeCounters,
      damage: 0,
      revealed: false,
    }],
  };
}

/**
 * MA-089 "put 1 [Countdown Infected] on the bottom of the Mansion": drop the
 * entry from the Countdown Area and append it to the Mansion bottom. The card
 * keeps its instance identity.
 */
export function b4mBottomCountdownCard(state: GameState, instanceId: string): GameState {
  const entry = (state.b4mCountdown ?? []).find(e => e.instanceId === instanceId);
  if (entry === undefined) return state;
  let next = b4mClearCountdown(state, [instanceId]);
  const deck = [...next.mansionDeck.filter(id => id !== instanceId), instanceId];
  next = { ...next, mansionDeck: deck };
  const inst = next.cards[instanceId];
  if (inst !== undefined) {
    next = {
      ...next,
      cards: { ...next.cards, [instanceId]: { ...inst, location: { zone: 'mansionDeck', index: deck.length - 1 } } },
    };
  }
  return next;
}

/**
 * MA-087 Run! / MA-095 Rapid Mutation: look through the Mansion for the first
 * card whose name contains `needle`, shuffle the rest, put the Event into the
 * Countdown Area with `timeCounters`, and hand the found card back so it can
 * be Revealed in this battle. When nothing matches, the whole Mansion is
 * shuffled and the Event still waits in the Countdown Area.
 */
export function b4mSearchMansionForNamed(
  state: GameState,
  eventInstanceId: string,
  needle: string,
  timeCounters: number,
  deck?: readonly string[],
): { readonly state: GameState; readonly foundInstanceId?: string } {
  const searchDeck = deck ?? state.mansionDeck;
  const idx = searchDeck.findIndex(id => b4mNameMatches(state, id, needle));
  const found = idx >= 0 ? searchDeck[idx] : undefined;
  const rest = searchDeck.filter((_, i) => i !== idx);
  const shuffled = shuffle(makeRng(state.rngState), rest);
  let next: GameState = {
    ...state,
    rngState: shuffled.rng.s,
    mansionDeck: shuffled.value,
  };
  next = moveB4mCardToCountdown(next, eventInstanceId, timeCounters);
  return found === undefined ? { state: next } : { state: next, foundInstanceId: found };
}

/** Side cards whose name matches, in Side-pile order. */
function b4mSideCardsMatching(state: GameState, needle: string): readonly string[] {
  return (state.b4mMansion?.side ?? []).filter(id => b4mNameMatches(state, id, needle));
}

/** Take one random matching Side card into the Countdown Area. */
function b4mSpawnRandomSideIntoCountdown(
  state: GameState,
  needle: string,
  timeCounters: number,
): GameState {
  const candidates = b4mSideCardsMatching(state, needle);
  if (candidates.length === 0) return state;
  const pick = nextInt(makeRng(state.rngState), candidates.length);
  const id = candidates[pick.value];
  if (id === undefined) return state;
  return moveB4mCardToCountdown({ ...state, rngState: pick.rng.s }, id, timeCounters);
}

/**
 * Apply the active Location's on-Defeat / on-Not-Defeated triggers for one
 * Explore, after the battle has resolved. `b4mLocationDefeatEffects` runs
 * first so Chapter 3 BOSS summons still see the final trophy rows.
 *
 * Locations with setup or replacement-time effects live in their own hooks
 * (`revealB4mLocation`, `b4mTurnStart`, the explore case for LO-001).
 */
/** LO-017: "you can shuffle 1 Resource Pile" — deterministic automatic pick of
 *  the largest shuffleable pile when the optional clause fires. */
function b4mShuffleOnePile(state: GameState): GameState {
  const piles = Object.values(state.marketPiles ?? {}).filter(pile => pile.cards.length >= 2);
  if (piles.length === 0) return state;
  const target = [...piles].sort((a, b) =>
    b.cards.length - a.cards.length || a.pileId.localeCompare(b.pileId))[0];
  if (target === undefined) return state;
  const r = shuffle(makeRng(state.rngState), target.cards);
  return {
    ...state,
    rngState: r.rng.s,
    marketPiles: { ...state.marketPiles, [target.pileId]: { ...target, cards: r.value } },
  };
}

export function b4mLocationBattleEffects(
  state: GameState,
  info: B4mBattleTriggerInfo,
): GameState {
  let next = b4mLocationDefeatEffects(state, info.defeatedInfectedIds);
  const active = next.b4mActiveLocation;
  if (active === undefined || next.b4mRound === undefined) return next;

  const defeated = new Set(info.defeatedInfectedIds);
  const notDefeated = info.revealedInfectedIds.filter(id => !defeated.has(id));

  switch (active.cardId) {
    // LO-005 Deep Sea Base: Rasklapanje not Defeated → Countdown 4 (3 if the
    // Countdown Area already holds an Infected).
    case 'b4m-lo-005': {
      for (const id of notDefeated) {
        if (!b4mNameMatches(next, id, 'Rasklapanje')) continue;
        const occupied = (next.b4mCountdown ?? []).some(entry =>
          next.cardDefs[next.cards[entry.instanceId]?.cardId ?? '']?.type === 'infected');
        next = moveB4mCardToCountdown(next, id, occupied ? 3 : 4);
      }
      break;
    }
    // LO-017 Outdoor Market: the same Rasklapanje clause, but with a number of
    // Time Counters equal to its Decorations. A Defeated Rasklapanje also lets
    // the Player shuffle 1 Resource Pile (automated: the largest pile).
    case 'b4m-lo-017': {
      for (const id of notDefeated) {
        if (!b4mNameMatches(next, id, 'Rasklapanje')) continue;
        const decorations = next.cardDefs[next.cards[id]?.cardId ?? '']?.decorations ?? 0;
        next = moveB4mCardToCountdown(next, id, Math.max(1, decorations));
      }
      if (info.defeatedInfectedIds.some(id => b4mNameMatches(next, id, 'Rasklapanje'))) {
        next = b4mShuffleOnePile(next);
      }
      break;
    }
    // LO-013 Ivy University / LO-015 Family Catacombs.
    case 'b4m-lo-013':
    case 'b4m-lo-015': {
      for (const id of notDefeated) {
        if (!b4mNameMatches(next, id, 'Zombie')) continue;
        const decorations = next.cardDefs[next.cards[id]?.cardId ?? '']?.decorations ?? 0;
        next = moveB4mCardToCountdown(next, id, decorations + 1);
      }
      if (active.cardId === 'b4m-lo-013') {
        // Shrieker Defeated → every Infected in the Countdown Area leaves the game.
        const shriekerDefeated = info.defeatedInfectedIds.some(id => b4mNameMatches(next, id, 'Shrieker'));
        if (shriekerDefeated) {
          const infected = (next.b4mCountdown ?? []).filter(entry =>
            next.cardDefs[next.cards[entry.instanceId]?.cardId ?? '']?.type === 'infected');
          if (infected.length > 0) {
            const gone = new Set(infected.map(e => e.instanceId));
            next = b4mWithoutSupply({
              ...next,
              b4mCountdown: (next.b4mCountdown ?? []).filter(e => !gone.has(e.instanceId)),
              removed: [...next.removed, ...infected.map(e => e.instanceId)],
            }, gone);
          }
        }
      } else {
        // Shrieker not Defeated → Zombies get +10 Damage during the next turn.
        const shriekerNotDefeated = notDefeated.some(id => b4mNameMatches(next, id, 'Shrieker'));
        if (shriekerNotDefeated) {
          next = { ...next, b4mZombieAttackBonusUntilTurn: next.turnNumber + 1 };
        }
      }
      break;
    }
    // LO-020 Underground Lab: Napad (Complete Mutation) not Defeated → Countdown 4.
    case 'b4m-lo-020': {
      for (const id of notDefeated) {
        if (!b4mNameMatches(next, id, 'Napad') || !b4mNameMatches(next, id, 'Complete Mutation')) continue;
        next = moveB4mCardToCountdown(next, id, 4);
      }
      break;
    }
    // LO-021 City Streets: a Zombie not Defeated gives the Exploring Player
    // 2 "Ammo x10"; a Defeated J'avo lets them Trash 1 card in their discard
    // pile (an optional prompt).
    case 'b4m-lo-021': {
      const zombies = notDefeated.filter(id => b4mNameMatches(next, id, 'Zombie')).length;
      if (zombies > 0) next = gainAmmoCard(next, info.exploringSeat, zombies * 2);
      const javoDefeated = info.defeatedInfectedIds.some(id => b4mNameMatches(next, id, "J'avo"));
      const exploring = next.seats[info.exploringSeat];
      if (javoDefeated && exploring !== undefined && exploring.discard.length > 0) {
        const n = next.prompts.filter(p => p.payload?.kind === 'b4mDiscardTrash').length;
        next = {
          ...next,
          prompts: [...next.prompts, {
            id: `b4m-l021-trash-${info.exploringSeat}-${next.version}-${n}`,
            seat: info.exploringSeat,
            text: 'City Streets: trash 1 card in your discard pile?',
            options: [...exploring.discard, 'Decline'],
            payload: { kind: 'b4mDiscardTrash' },
          }],
        };
      }
      break;
    }
    // LO-022 Harbour: the first Ubistvo not Defeated brings "Run!" out of the
    // Side pile with 8 Time Counters. Moving it off the Side pile is what makes
    // the trigger once-per-game.
    case 'b4m-lo-022': {
      const ubistvo = notDefeated.some(id => b4mNameMatches(next, id, 'Ubistvo'));
      if (ubistvo) {
        const run = b4mSideCardsMatching(next, 'Run!')[0];
        if (run !== undefined) next = moveB4mCardToCountdown(next, run, 8);
      }
      break;
    }
    // LO-008 City Hall / LO-010 Walled City / LO-011 Hangar Bay: a Defeated
    // J'avo rolls a d6; on a trigger, a random Complete Mutation Infected from
    // outside the game joins the Countdown Area with 4 Time Counters.
    // LO-023 Aircraft Carrier repeats the same J'avo clause (its group split
    // is tracked separately, once `b4mGroups` exists).
    case 'b4m-lo-008':
    case 'b4m-lo-010':
    case 'b4m-lo-011':
    case 'b4m-lo-023': {
      for (const id of info.defeatedInfectedIds) {
        if (!b4mNameMatches(next, id, "J'avo")) continue;
        const roll = nextInt(makeRng(next.rngState), 6);
        next = { ...next, rngState: roll.rng.s };
        const die = roll.value + 1;
        const greenEyes = active.cardId === 'b4m-lo-011' && b4mNameMatches(next, id, 'Green Eyes');
        const threshold = active.cardId === 'b4m-lo-008' ? 1 : greenEyes ? 3 : 2;
        if (die <= threshold) {
          next = b4mSpawnRandomSideIntoCountdown(next, 'Complete Mutation', 4);
        }
      }
      break;
    }
    // LO-009 Tower Blocks / LO-014 Cathedral: "When an Infected is not
    // Defeated, 1 Civilian takes 10 Damage." LO-009 also rescues a Civilian
    // when a Noga-Trchanje Infected is Defeated; LO-014 bottoms an attached
    // Infected for every Player when a Civilian dies and shuttles a Viral Gas
    // Cloud into the Mansion once per game when a Lepotica survives.
    case 'b4m-lo-009':
    case 'b4m-lo-014': {
      for (let i = 0; i < notDefeated.length; i += 1) {
        const hit = b4mHitOneCivilian(next, 10);
        next = hit.state;
        if (hit.defeated && active.cardId === 'b4m-lo-014') {
          next = b4mCivilianDefeatedBottomsInfected(next);
        }
      }
      if (active.cardId === 'b4m-lo-009') {
        if (info.defeatedInfectedIds.some(id => b4mNameMatches(next, id, 'Noga-Trchanje'))) {
          next = b4mRescueOneCivilian(next);
        }
      } else if (notDefeated.some(id => b4mNameMatches(next, id, 'Lepotica'))) {
        next = b4mShuttleSideIntoMansion(next, 'Viral Gas Cloud');
      }
      break;
    }
    default:
      break;
  }
  return next;
}