import type { CardDef, GameState, LocationEffect, LocationScoreEffect, PlayerState } from '../types';
import { makeRng, shuffle } from '../util/rng';
import { draw } from './deck';
import { characterAbilities, isImmuneToInfectionEffects, queueHunkReductionPrompt } from './abilities';

/**
 * Fan "Locations" line — GLOBAL / 1X / investment room cards.
 *
 * A location lives on the board (state.locations), not in a player's zones.
 * `cubes` maps seat -> number of investment cubes on it; GLOBAL and 1X cards
 * never carry cubes. The face-down locationDeck is searched when the Mansion is
 * explored; a location on top is revealed (flipped face-up) and its On Reveal
 * effect fires.
 */

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

export function locationDefs(state: GameState): ReadonlyArray<CardDef> {
  return Object.values(state.cardDefs).filter(d => d.type === 'location');
}

/** The revealed location records, in reveal order. */
export function revealedLocations(state: GameState): ReadonlyArray<{ readonly instanceId: string; readonly def: CardDef; readonly cubes: Readonly<Record<number, number>>; readonly revealedBy: number }> {
  const out: Array<{ instanceId: string; def: CardDef; cubes: Readonly<Record<number, number>>; revealedBy: number }> = [];
  for (const loc of state.locations ?? []) {
    const def = state.cardDefs[state.cards[loc.instanceId]?.cardId ?? ''];
    if (def !== undefined) out.push({ instanceId: loc.instanceId, def, cubes: loc.cubes, revealedBy: loc.revealedBy ?? -1 });
  }
  return out;
}

/** Investment cubes `seat` has on the given location instance. */
export function cubesOn(state: GameState, instanceId: string, seat: number): number {
  const loc = (state.locations ?? []).find(l => l.instanceId === instanceId);
  return loc?.cubes[seat] ?? 0;
}

/** True when `seat` has at least one cube on the location (its invest effect is live). */
export function hasInvested(state: GameState, instanceId: string, seat: number): boolean {
  return cubesOn(state, instanceId, seat) > 0;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Count the Ammunition cards of each "set" size (10/20/30) a seat holds. */
function ammoSetCount(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  const held = [...p.hand, ...p.discard, ...p.playArea, ...p.inventory];
  const sets = [10, 20, 30].map(n =>
    held.filter(id => (state.cardDefs[state.cards[id]?.cardId ?? '']?.bonuses?.ammo ?? 0) === n).length,
  );
  return Math.min(...sets);
}

/** A seat's held cards by weapon `weaponType`. */
function weaponTypeCounts(state: GameState, seat: number): Readonly<Record<string, number>> {
  const p = state.seats[seat];
  const counts: Record<string, number> = {};
  if (p === undefined) return counts;
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def?.type !== 'weapon') continue;
    const t = def.weaponType;
    if (t === undefined) continue;
    counts[t] = (counts[t] ?? 0) + 1;
  }
  return counts;
}

/** Card ids in the seat's hand/discard/play area/inventory whose ORIGINAL
 *  market pile is now empty — the Lounge scoring reading. */
function cardsFromEmptyPiles(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  // A MarketPile holds INSTANCE ids, and a pile may be EMPTY, so derive
  // each pile's cardId from every instance whose location names that pile.
  const pileCard = new Map<string, string>();
  for (const [id, inst] of Object.entries(state.cards)) {
    const loc = inst.location;
    if (loc.zone !== 'marketPile' || !('pileId' in loc) || loc.pileId === undefined) continue;
    if (!pileCard.has(loc.pileId)) pileCard.set(loc.pileId, inst.cardId);
    void id;
  }
  const pileOf = new Map<string, string>();
  for (const [pileId, cid] of pileCard) pileOf.set(cid, pileId);
  let total = 0;
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    const cid = state.cards[id]?.cardId;
    if (cid === undefined) continue;
    const pileId = pileOf.get(cid);
    if (pileId === undefined) continue;
    const pile = state.marketPiles[pileId];
    if (pile !== undefined && pile.cards.length === 0) total += 1;
  }
  return total;
}

/** Copies the seat holds of its 2nd most common weapon card NAME (a tie
 *  counts one name, not both — "count either, not both"). */
function secondMostCommonWeaponCopies(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  const counts = new Map<string, number>();
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def?.type !== 'weapon') continue;
    counts.set(def.name, (counts.get(def.name) ?? 0) + 1);
  }
  const sorted = [...counts.values()].sort((a, b) => b - a);
  return sorted.length >= 2 ? (sorted[1] ?? 0) : 0;
}

/** Distinct card names in a seat's Inventory. */
function distinctInventoryNames(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  const names = new Set<string>();
  for (const id of p.inventory) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def !== undefined) names.add(def.name);
  }
  return names.size;
}

/** Distinct ACTION card names of which a seat holds 2+ copies. */
function duplicateActionNames(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  const counts = new Map<string, number>();
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def?.type !== 'action') continue;
    counts.set(def.name, (counts.get(def.name) ?? 0) + 1);
  }
  let n = 0;
  for (const c of counts.values()) if (c >= 2) n += 1;
  return n;
}

function scoreEffectValue(state: GameState, seat: number, effect: LocationScoreEffect): number {
  const p = state.seats[seat];
  switch (effect.kind) {
    case 'scorePerAmmoSet':
      return ammoSetCount(state, seat) * effect.perSet;
    case 'scorePerWeaponTypeMajority': {
      const mine = weaponTypeCounts(state, seat);
      const others = state.seats.filter(s => s.seat !== seat && !s.dead).map(s => weaponTypeCounts(state, s.seat));
      let total = 0;
      for (const [type, count] of Object.entries(mine)) {
        const bestOther = Math.max(0, ...others.map(o => o[type] ?? 0));
        if (count >= bestOther && count > 0) total += effect.perType;
      }
      return total;
    }
    case 'scorePerXp':
      return Math.floor((p?.xp ?? 0) / effect.perXp);
    case 'scorePerDistinctInventoryName':
      return distinctInventoryNames(state, seat) * effect.perName;
    case 'scorePerDuplicateActionName':
      return duplicateActionNames(state, seat) * effect.perName;
    case 'scorePerActionCard':
      return actionCardCount(state, seat) * effect.perCard;
    case 'scorePenaltyPerNon10Ammo':
      return -non10AmmoCount(state, seat) * effect.perCard;
    case 'scoreHiddenLibrary':
      return hiddenLibraryQualifies(state, seat) ? effect.decorations : 0;
    case 'scorePerCardFromEmptyPile':
      return cardsFromEmptyPiles(state, seat) * effect.perCard;
    case 'scorePerCopyOfSecondMostCommonWeapon':
      return secondMostCommonWeaponCopies(state, seat) * effect.perCopy;
    case 'scorePenaltyPerInventoryOver':
      return -Math.max(0, (p?.inventory.length ?? 0) - effect.freeCards) * effect.perCard;
    case 'scorePenaltyPerSingletonInInventory': {
      const counts = new Map<string, number>();
      for (const id of p?.inventory ?? []) {
        const name = state.cardDefs[state.cards[id]?.cardId ?? '']?.name;
        if (name !== undefined) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      let singletons = 0;
      for (const c of counts.values()) if (c === 1) singletons += 1;
      return -singletons * effect.perCard;
    }
    case 'scoreLowHpInfectedWorth': {
      let total = 0;
      for (const id of p?.attached ?? []) {
        const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
        if (def?.type === 'infected' && (def.hp ?? 0) <= effect.hpThreshold) total += effect.decorations;
      }
      return total;
    }
    default:
      return 0;
  }
}

/**
 * The Location-score bonus for a seat: the sum of every "When scoring" effect
 * on a REVEALED location that applies to them. GLOBAL locations apply to all;
 * an INVEST location's score effect applies only to seats with a cube.
 */
export function locationScore(state: GameState, seat: number): number {
  let total = 0;
  for (const loc of revealedLocations(state)) {
    const isGlobal = loc.def.locationKind === 'global';
    const applies = isGlobal || hasInvested(state, loc.instanceId, seat);
    if (!applies) continue;
    for (const effect of loc.def.locationScoreEffects ?? []) {
      total += scoreEffectValue(state, seat, effect);
    }
  }
  return total;
}

/** Decorations + location score, used by the end-game ranking. */
export function scoreTotal(state: GameState, seat: number): number {
  const p = state.seats[seat];
  return (p?.decorations ?? 0) + locationScore(state, seat);
}

// ---------------------------------------------------------------------------
// Reveal
// ---------------------------------------------------------------------------

/** The On Reveal effects of a location, for the given revealing seat. */
export function revealEffectsOf(def: CardDef): readonly LocationEffect[] {
  return def.locationRevealEffects ?? [];
}

/** The next location on the face-down location deck, if any. */
export function topLocationId(state: GameState): string | undefined {
  return state.locationDeck?.[0];
}

/** True when the seat is eligible to invest in this location. */
export function canInvest(state: GameState, instanceId: string, seat: number): boolean {
  const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
  if (def === undefined || def.type !== 'location') return false;
  if (def.locationKind !== 'invest') return false;
  const costs = def.locationCosts ?? [];
  const cubes = cubesOn(state, instanceId, seat);
  return cubes < costs.length;
}

/** The gold price of the seat's NEXT cube on this location. */
export function nextCubeCost(state: GameState, instanceId: string, seat: number): number | undefined {
  const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
  const costs = def?.locationCosts ?? [];
  const cubes = cubesOn(state, instanceId, seat);
  return costs[cubes];
}

/** Place a cube for `seat` on the location (price already paid). */
export function addCube(state: GameState, instanceId: string, seat: number): GameState {
  const locations = (state.locations ?? []).map(loc =>
    loc.instanceId === instanceId
      ? { ...loc, cubes: { ...loc.cubes, [seat]: (loc.cubes[seat] ?? 0) + 1 } }
      : loc,
  );
  return { ...state, locations };
}

/** Reveal the given location instance (moves it from the deck to the board). */
export function revealLocation(state: GameState, instanceId: string, seat: number): GameState {
  const deck = (state.locationDeck ?? []).filter(id => id !== instanceId);
  const locations = [...(state.locations ?? []), { instanceId, cubes: {}, revealedBy: seat }];
  return applySetupEffects(applyRevealEffects({ ...state, locationDeck: deck, locations }, instanceId, seat), instanceId);
}

/** Apply a location's Setup effects when it enters play (seed XP pools). */
export function applySetupEffects(state: GameState, instanceId: string): GameState {
  const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
  if (def === undefined) return state;
  let s = state;
  for (const effect of def.locationSetupEffects ?? []) {
    switch (effect.kind) {
      case 'setupAddXpPerPlayer':
        s = addCardXp(s, instanceId, effect.perPlayer * s.seats.length);
        break;
      case 'setupXpOnActionWeaponPiles':
        for (const pile of Object.values(s.marketPiles)) {
          const top = pile.cards[0];
          const t = top !== undefined ? s.cardDefs[s.cards[top]?.cardId ?? '']?.type : undefined;
          if (t === 'action' || t === 'weapon') s = addXpTokenToPile(s, pile.pileId);
        }
        break;
      case 'setupXpOnAmmoPiles':
        for (const pile of Object.values(s.marketPiles)) {
          const top = pile.cards[0];
          const t = top !== undefined ? s.cardDefs[s.cards[top]?.cardId ?? '']?.type : undefined;
          if (t === 'ammunition') s = addPileXp(s, pile.pileId, effect.perPile);
        }
        break;
    }
  }
  return s;
}

/** Apply a location's On Reveal effects. Returns the new state (and any
 *  prompts raised). */
export function applyRevealEffects(state: GameState, instanceId: string, seat: number): GameState {
  const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
  if (def === undefined) return state;
  let s = state;
  let prompts = s.prompts;
  for (const effect of revealEffectsOf(def)) {
    switch (effect.kind) {
      case 'revealGainHealth': {
        // "On Reveal" fires for EVERY living player, whatever the card's kind —
        // the GLOBAL/1X/invest label governs the ONGOING effect, not the reveal.
        const seats = s.seats.filter(x => !x.dead).map(x => x.seat);
        s = {
          ...s,
          seats: s.seats.map(x => (seats.includes(x.seat)
            ? { ...x, hp: Math.min(x.maxHp, x.hp + effect.amount) }
            : x)),
        };
        break;
      }
      case 'revealLoseHealth': {
        // "On Reveal" fires for every living player (see revealGainHealth).
        // CH-045 HUNK L1 ("any Damage") is a CHOICE: hold his Health and offer the
        // -20 + Ammo x10; everyone else loses the Health directly as before.
        const seats = s.seats.filter(x => !x.dead).map(x => x.seat);
        for (const seatN of seats) {
          const p = s.seats[seatN];
          if (p === undefined) continue;
          const hunkReduce = p.downed
            ? 0
            : characterAbilities(s, seatN).reduce((sum, a) => (a.kind === 'damageReductionForAmmo' ? sum + a.amount : sum), 0);
          if (hunkReduce > 0 && effect.amount > 0) {
            s = queueHunkReductionPrompt(s, seatN, effect.amount, hunkReduce, false);
          } else {
            s = { ...s, seats: s.seats.map(x => (x.seat === seatN ? { ...x, hp: Math.max(0, x.hp - effect.amount) } : x)) };
          }
        }
        break;
      }
      case 'revealTurnTopMansionCardFaceUp':
        // Represented as a marker on the top mansion card; the card is already
        // face-up in the engine (the deck is private). No state change needed.
        break;
      case 'revealEachOtherPlayerMayDrawAndGainXp': {
        const others = s.seats.filter(x => x.seat !== seat && !x.dead && !x.downed);
        for (const other of others) {
          prompts = [...prompts, {
            id: `loc-draw-${other.seat}-${s.version}`,
            seat: other.seat,
            text: `${def.name}: draw a card?`,
            options: ['Draw', 'Decline'],
            payload: { kind: 'locDrawChoice', fromSeat: String(seat) },
          }];
        }
        break;
      }
      case 'revealEachOtherPlayerRevealsHandAndDiscard': {
        const others = s.seats.filter(x => x.seat !== seat && !x.dead && !x.downed && x.hand.length > 0);
        for (const other of others) {
          prompts = [...prompts, {
            id: `loc-discard-${other.seat}-${s.version}`,
            seat,
            text: `${def.name}: discard a card from ${other.name}'s hand?`,
            options: [...other.hand, 'Decline'],
            payload: { kind: 'locDiscardChoice', targetSeat: String(other.seat) },
          }];
        }
        break;
      }
      case 'revealRemoveInfectionAndCounters': {
        // Lounge: the REVEALING seat's top attached Infected and every
        // counter on their Character leave play.
        const attached = s.seats[seat]?.attached ?? [];
        const top = attached[attached.length - 1];
        const counters = s.seats[seat]?.counters ?? [];
        const leaving = [...counters, ...(top !== undefined ? [top] : [])];
        if (leaving.length > 0) {
          const moved = { ...s.cards };
          for (const id of leaving) {
            const inst = moved[id];
            if (inst !== undefined) moved[id] = { ...inst, location: { zone: 'removed', index: 0 } };
          }
          s = {
            ...s,
            cards: moved,
            removed: [...s.removed, ...leaving],
            seats: s.seats.map(x => (x.seat === seat
              ? { ...x, counters: x.counters?.filter(c => !counters.includes(c)), attached: x.attached.filter(a => a !== top) }
              : x)),
          };
        }
        break;
      }
      case 'revealInfectedHpReductionThisTurn':
        s = { ...s, infectedHpReductionThisTurn: { amount: effect.amount, min: effect.min } };
        break;
      case 'revealInfectedHpBonusThisTurn':
        // Attic Landing: Infected revealed this turn are harder to kill.
        s = { ...s, infectedHpBonusThisTurn: effect.amount };
        break;
      case 'revealBlockMansionRevealThisTurn':
        // Bedroom: the revealing seat may not reveal Mansion cards this turn.
        s = { ...s, mansionRevealBlockedSeat: seat };
        break;
      case 'revealEachOtherPlayerMayGainActionAtMost': {
        // Boiler Storage Area: every OTHER living player may gain an action
        // card costing up to `maxCost` from the Resource Area. The revealing
        // seat is not offered the choice.
        const options = affordableMarketActions(s, effect.maxCost);
        if (options.length > 0) {
          for (const other of s.seats.filter(x => !x.dead && !x.downed && x.seat !== seat)) {
            prompts = [...prompts, {
              id: `loc-action-${other.seat}-${s.version}`,
              seat: other.seat,
              text: `${def.name}: gain an action card costing up to ${effect.maxCost}?`,
              options: [...options, 'Decline'],
              payload: { kind: 'locGainActionAtMostChoice', maxCost: String(effect.maxCost) },
            }];
          }
        }
        break;
      }
      case 'revealInventoryTopPeek': {
        // Cemetery: the revealing seat may look at the top card of their
        // Inventory and discard it or put it back.
        const inv = s.seats.find(x => x.seat === seat)?.inventory ?? [];
        const top = inv.length > 0 ? inv[0] : undefined;
        if (top !== undefined) {
          prompts = [...prompts, {
            id: `loc-peek-${seat}-${s.version}`,
            seat,
            text: `${def.name}: the top card of your Inventory is being looked at — discard it or put it back?`,
            options: [top, 'Put Back'],
            payload: { kind: 'locInventoryTopPeek' },
          }];
        }
        break;
      }
      case 'revealEachPlayerMayGainItem': {
        // Terrace: every living player may take one item from the Resource Area.
        for (const other of s.seats.filter(x => !x.dead && !x.downed)) {
          const itemIds = itemMarketIds(s);
          if (itemIds.length === 0) continue;
          prompts = [...prompts, {
            id: `loc-item-${other.seat}-${s.version}`,
            seat: other.seat,
            text: `${def.name}: gain an item from the Resource Area?`,
            options: [...itemIds, 'Decline'],
            payload: { kind: 'locGainItemChoice' },
          }];
        }
        break;
      }
      case 'revealEachPlayerMayPayXpToRemoveInfection': {
        // Trevor's Tomb: pay 1 XP to remove one of your own infection cards.
        for (const other of s.seats.filter(x => !x.dead && !x.downed)) {
          const infected = other.infectionCards ?? [];
          if (infected.length === 0 || (other.xp ?? 0) < effect.xp) continue;
          prompts = [...prompts, {
            id: `loc-payxp-${other.seat}-${s.version}`,
            seat: other.seat,
            text: `${def.name}: pay ${effect.xp} XP to remove an infection?`,
            options: ['Pay', 'Decline'],
            payload: { kind: 'locPayXpRemoveInfectionChoice', xp: String(effect.xp) },
          }];
        }
        break;
      }
      case 'revealEachPlayerMayDiscardForXp': {
        // Tiger Statue Room: every living player may discard a card for XP.
        for (const other of s.seats.filter(x => !x.dead && !x.downed && x.hand.length > 0)) {
          prompts = [...prompts, {
            id: `loc-discardxp-${other.seat}-${s.version}`,
            seat: other.seat,
            text: `${def.name}: discard a card for ${effect.xp} XP?`,
            options: [...other.hand, 'Decline'],
            payload: { kind: 'locDiscardForXpChoice', xp: String(effect.xp) },
          }];
        }
        break;
      }
      case 'revealGainInfection': {
        // Passage to the Shed / Pillar Corridor: the revealing player gains
        // Infection. No Infection deck outside Outbreak -> no-op (the same
        // convention every other infection effect follows).
        if (seat >= 0) s = gainInfections(s, seat, effect.amount);
        break;
      }
      case 'revealEachOtherPlayerGainsInfection': {
        // Reading Room: every OTHER living player gains Infection.
        for (const other of s.seats.filter(x => x.seat !== seat && !x.dead)) {
          s = gainInfections(s, other.seat, effect.amount);
        }
        break;
      }
      case 'revealLoseXp': {
        // Statue Corridor: the revealing player loses XP (floor 0).
        if (seat >= 0) {
          s = { ...s, seats: s.seats.map(x => (x.seat === seat ? { ...x, xp: Math.max(0, (x.xp ?? 0) - effect.amount) } : x)) };
        }
        break;
      }
      case 'revealEachOtherPlayerLosesXp': {
        // Small Dining Room: every OTHER living player loses XP (floor 0).
        s = { ...s, seats: s.seats.map(x => (x.seat !== seat && !x.dead ? { ...x, xp: Math.max(0, (x.xp ?? 0) - effect.amount) } : x)) };
        break;
      }
      case 'revealGainGold': {
        // Study: every living player gains Gold (subject-less "Gain", like
        // revealGainHealth).
        s = { ...s, seats: s.seats.map(x => (!x.dead ? { ...x, turnGold: (x.turnGold ?? 0) + effect.amount } : x)) };
        break;
      }
      case 'revealHealthLossCapThisTurn': {
        // Suspended Ceiling Room: the revealer's cumulative health loss this
        // turn is clamped to `cap` (baseline captured at reveal).
        const hp = s.seats[seat]?.hp ?? 0;
        s = { ...s, healthLossCapThisTurn: { seat, baseline: hp, cap: effect.cap } };
        break;
      }
      case 'revealBlockActionPlaysThisTurn': {
        // Taxidermy Room: the revealer may not play action cards this turn.
        s = { ...s, seats: s.seats.map(x => (x.seat === seat ? { ...x, blockedActionPlaysThisTurn: true } : x)) };
        break;
      }
      case 'revealEachOtherPlayerMayDiscardAndDraw': {
        // Hidden Library: every OTHER living player may discard their hand and
        // draw `draw` cards.
        for (const other of s.seats.filter(x => x.seat !== seat && !x.dead && !x.downed)) {
          prompts = [...prompts, {
            id: `hiddenlib-${other.seat}-${s.version}`,
            seat: other.seat,
            text: `Hidden Library: discard your hand and draw ${effect.draw} cards?`,
            options: ['Discard & Draw', 'Decline'],
            payload: { kind: 'hiddenLibraryDraw', draw: String(effect.draw) },
          }];
        }
        break;
      }
      case 'revealCostumeRoomTrash': {
        // Costume Room: the revealer may trash a discard card; if they do, every
        // other player may too (the chain is raised by the handler).
        const p = s.seats[seat];
        if (p !== undefined && !p.dead && !p.downed && p.discard.length > 0) {
          prompts = [...prompts, {
            id: `costume-${seat}-${s.version}`,
            seat,
            text: 'Costume Room: trash a card in your discard?',
            options: [...p.discard, 'Decline'],
            payload: { kind: 'costumeTrashSelf' },
          }];
        }
        break;
      }
      case 'ongoingDrawAtTurnEnd':
      case 'ongoingGainXpOnTrash':
      case 'ongoingParlorSkillOnBuy':
      case 'ongoingXpTrashOnTrash':
      case 'ongoingPickTopOnShuffle':
      case 'ongoingBuyForMansionPeek':
      case 'ongoingMuralDrawAndStow':
      case 'ongoingFreeGoldActions':
      case 'ongoingStoreroomRearrange':
      case 'ongoingStoreroomFinalTurn':
      case 'ongoingTurnStartBuyOrExplore':
      case 'ongoingShedAmmoDraw':
      case 'ongoingTurnStartDiscardForXp':
      case 'ongoingStairwayOnActionGain':
      case 'ongoingTeaRoomTurnStart':
      case 'ongoingStuffedDeerTurnStart':
      case 'ongoingDrawOnOtherDefeat':
      case 'ongoingTurnStartPlusAction':
      case 'ongoingGardenOnBuy':
      case 'ongoingGreenhouseForfeit':
      case 'ongoingHelipadOnDefeat':
      case 'ongoingExhibitionBuyMoveXp':
      case 'ongoingExhibitionDamageTakeXp':
      case 'ongoingElevatorDiscard':
      case 'ongoingEntranceHallWeaponBuy':
      case 'ongoingDiningHallAmmoGain':
      case 'onexCorridor':
      case 'onexCostumeRoom':
      case 'onexCourtyard':
      case 'onexDiningHallTakeXp':
      case 'onexGainAmmoAndDamagePerCardGained':
      case 'onexLookThroughDiscard':
      case 'onexGainBuyAndAmmo':
      case 'atticUpgrade':
      case 'postTurnCleanup':
      case 'onexAddXpTokenToPile':
      case 'onexGainAmmoAndChooseCard':
      case 'revealBlockMansionRevealThisTurn':
        // Ongoing / 1X effects are applied at their own trigger sites.
        break;
    }
  }
  return { ...s, prompts };
}

/**
 * "The House with a Clock in Its Walls": a Location drawn from the Mansion
 * deck immediately goes into play. The caller has ALREADY popped it from the
 * deck. Only the combat-timing flags are applied here (the explore's battle
 * math must see them); the On Reveal seat effects + prompts are applied by
 * the caller to the FINAL explore state via applyRevealEffects — these three
 * kinds are pure setters, so the second application is idempotent.
 */
export function clockLocationIntoPlay(state: GameState, instanceId: string, seat: number): GameState {
  const inst = state.cards[instanceId];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  if (inst === undefined || def === undefined) return state;
  let s: GameState = {
    ...state,
    locations: [...(state.locations ?? []), { instanceId, cubes: {}, revealedBy: seat }],
    cards: { ...state.cards, [instanceId]: { ...inst, location: { zone: 'supply', index: 0 } } },
  };
  for (const effect of def.locationRevealEffects ?? []) {
    if (effect.kind === 'revealInfectedHpReductionThisTurn') {
      s = { ...s, infectedHpReductionThisTurn: { amount: effect.amount, min: effect.min } };
    } else if (effect.kind === 'revealInfectedHpBonusThisTurn') {
      s = { ...s, infectedHpBonusThisTurn: effect.amount };
    } else if (effect.kind === 'revealBlockMansionRevealThisTurn') {
      s = { ...s, mansionRevealBlockedSeat: seat };
    }
  }
  return s;
}

/** Ongoing invest effects for a seat (from locations they have cubed). */
export function investEffectsFor(state: GameState, seat: number): readonly LocationEffect[] {
  const out: LocationEffect[] = [];
  for (const loc of revealedLocations(state)) {
    if (loc.def.locationKind === 'global') {
      // A GLOBAL card's effects normally apply to everyone; a card may
      // scope one to the seat that revealed it.
      for (const effect of loc.def.locationInvestEffects ?? []) {
        if (effect.kind === 'ongoingDrawAtTurnEnd' && effect.scope === 'revealer' && seat !== loc.revealedBy) continue;
        out.push(effect);
      }
      continue;
    }
    const cubes = loc.cubes[seat] ?? 0;
    if (cubes <= 0) continue;
    for (const effect of loc.def.locationInvestEffects ?? []) {
      const need = (effect as { cubes?: number }).cubes ?? 1;
      if (cubes >= need) out.push(effect);
    }
  }
  return out;
}

/** The player's extra end-of-turn draws from revealed GLOBAL locations. */
export function locationEndOfTurnDraws(state: GameState, seat: number): number {
  let total = 0;
  for (const effect of investEffectsFor(state, seat)) {
    if (effect.kind === 'ongoingDrawAtTurnEnd') total += effect.count;
  }
  return total;
}

/** Lord Spencer's Study: XP the seat earns when it trashes a card. */
export function locationXpOnTrash(state: GameState, seat: number): number {
  let total = 0;
  for (const effect of investEffectsFor(state, seat)) {
    if (effect.kind === 'ongoingGainXpOnTrash') total += effect.amount;
  }
  return total;
}

/** Instance ids of every ITEM card on top of a Resource Area pile. */
function itemMarketIds(state: GameState): string[] {
  const out: string[] = [];
  for (const pile of Object.values(state.marketPiles)) {
    const top = pile.cards[0];
    if (top === undefined) continue;
    if (state.cardDefs[state.cards[top]?.cardId ?? '']?.type === 'item') out.push(top);
  }
  return out;
}

/** Tiger Statue Room: gold the seat's locations knock off every buy this turn. */
export function locationBuyCostReduction(state: GameState, seat: number): number {
  let total = 0;
  for (const effect of investEffectsFor(state, seat)) {
    if (effect.kind === 'ongoingBuyCostReduction') total += effect.amount;
  }
  return total;
}

/** Parlor (loc-024): the gold price of the post-buy skill offer, if invested. */
export function parlorGoldCost(state: GameState, seat: number): number | undefined {
  const e = investEffectsFor(state, seat).find(x => x.kind === 'ongoingParlorSkillOnBuy');
  return e !== undefined && e.kind === 'ongoingParlorSkillOnBuy' ? e.gold : undefined;
}

/** Passage to the Shed (loc-025): the XP price of the on-trash window, if invested. */
export function shedXpCost(state: GameState, seat: number): number | undefined {
  const e = investEffectsFor(state, seat).find(x => x.kind === 'ongoingXpTrashOnTrash');
  return e !== undefined && e.kind === 'ongoingXpTrashOnTrash' ? e.xp : undefined;
}

/** Pillar Corridor (loc-026): invested -> every shuffle offers a pick-to-top. */
export function pillarInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingPickTopOnShuffle');
}

/** Reading Room (loc-027): invested -> may forfeit a buy to peek the Mansion. */
export function readingRoomInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingBuyForMansionPeek');
}

/** Mural Corridor (loc-028): the seat's investment cubes (turn-start draw count). */
export function muralCubes(state: GameState, seat: number): number {
  let n = 0;
  for (const loc of revealedLocations(state)) {
    if (loc.def.id === 'loc-028') n += loc.cubes[seat] ?? 0;
  }
  return n;
}

/** Statue Corridor (loc-029): gold-icon action cards cost no actions. */
export function statueCorridorInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingFreeGoldActions');
}

/** Storeroom (loc-030): may remove a cube to rearrange a weapon pile. */
export function storeroomRearrangeInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingStoreroomRearrange');
}

/** Storeroom (loc-030): seats holding an investment (owed a final extra turn). */
export function storeroomInvestors(state: GameState): number[] {
  const out: number[] = [];
  for (const loc of revealedLocations(state)) {
    if (loc.def.id !== 'loc-030') continue;
    for (const [seat, n] of Object.entries(loc.cubes)) {
      if (n > 0) out.push(Number(seat));
    }
  }
  return out;
}

/** Researcher's Private Room (loc-031): turn-start +1 buy or +1 explore. */
export function researcherInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingTurnStartBuyOrExplore');
}

/** Shed (loc-032): turn-start discard ammo x10 to draw, repeat once for 1 XP. */
export function shedInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingShedAmmoDraw');
}

/** Small Dining Room (loc-033): XP gained for the turn-start discard. */
export function diningXp(state: GameState, seat: number): number | undefined {
  const e = investEffectsFor(state, seat).find(x => x.kind === 'ongoingTurnStartDiscardForXp');
  return e !== undefined && e.kind === 'ongoingTurnStartDiscardForXp' ? e.xp : undefined;
}

/** Stairway (loc-034): on action gain, spend 1 XP to reveal + free-invest. */
export function stairwayInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingStairwayOnActionGain');
}

/** Study (loc-036): total action cards the seat holds across all zones. */
export function actionCardCount(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  let n = 0;
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    if (state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'action') n++;
  }
  return n;
}

/** Tea Room (loc-035): turn-start remove cubes for cards or a skill. */
export function teaRoomInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingTeaRoomTurnStart');
}

/** Tea Room (loc-035): the seat's cube count on the room. */
export function teaRoomCubes(state: GameState, seat: number): number {
  let n = 0;
  for (const loc of revealedLocations(state)) {
    if (loc.def.id === 'loc-035') n += loc.cubes[seat] ?? 0;
  }
  return n;
}

/** Stuffed Deer Room (loc-037): turn-start reveal top Inventory, play actions free. */
export function stuffedDeerInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingStuffedDeerTurnStart');
}

/** Suspended Ceiling Room (loc-038): draw when another player defeats an Infected. */
export function suspendedCeilingInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingDrawOnOtherDefeat');
}

/** Taxidermy Room (loc-039): turn-start +Action bonus. */
export function taxidermyActionBonus(state: GameState, seat: number): number {
  let n = 0;
  for (const e of investEffectsFor(state, seat)) {
    if (e.kind === 'ongoingTurnStartPlusAction') n += e.amount;
  }
  return n;
}

/** Batch 10: XP stored on a location card. */
export function cardXp(state: GameState, instanceId: string): number {
  return state.locationXp?.[instanceId] ?? 0;
}
export function addCardXp(state: GameState, instanceId: string, n: number): GameState {
  return { ...state, locationXp: { ...(state.locationXp ?? {}), [instanceId]: (state.locationXp?.[instanceId] ?? 0) + n } };
}
export function removeCardXp(state: GameState, instanceId: string, n: number): GameState {
  return { ...state, locationXp: { ...(state.locationXp ?? {}), [instanceId]: Math.max(0, (state.locationXp?.[instanceId] ?? 0) - n) } };
}

/** The location instance id of a revealed room by def id (first match). */
export function locationInstanceId(state: GameState, cardId: string): string | undefined {
  for (const loc of revealedLocations(state)) {
    if (loc.def.id === cardId) return loc.instanceId;
  }
  return undefined;
}

/** Firearms Room (loc-040): ammo cards held other than 10 ammo (am-001). */
export function non10AmmoCount(state: GameState, seat: number): number {
  const p = state.seats[seat];
  if (p === undefined) return 0;
  let n = 0;
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def?.type === 'ammunition' && def.id !== 'am-001') n++;
  }
  return n;
}

/** Hidden Library (loc-044): 4 knives OR 4 pistols OR 10 ammo-x10 cards. */
export function hiddenLibraryQualifies(state: GameState, seat: number): boolean {
  const p = state.seats[seat];
  if (p === undefined) return false;
  let knives = 0, pistols = 0, ammo10 = 0;
  for (const id of [...p.hand, ...p.discard, ...p.playArea, ...p.inventory]) {
    const def = state.cardDefs[state.cards[id]?.cardId ?? ''];
    if (def === undefined) continue;
    if (def.type === 'weapon') {
      if ((def.weaponTags ?? []).includes('knife')) knives++;
      if ((def.weaponTags ?? []).includes('pistol')) pistols++;
    }
    if (def.id === 'am-001') ammo10++;
  }
  return knives >= 4 || pistols >= 4 || ammo10 >= 10;
}

/** Garden (loc-041): post-buy infection choice. */
export function gardenInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingGardenOnBuy');
}
/** Greenhouse (loc-042): forfeit-buy damage bonus. */
export function greenhouseInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingGreenhouseForfeit');
}
/** Helipad Lookout (loc-043): on-defeat reward. */
export function helipadInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingHelipadOnDefeat');
}
/** Exhibition Room (loc-045): GLOBAL XP bank (in play for everyone). */
export function exhibitionInPlay(state: GameState): boolean {
  return revealedLocations(state).some(l => l.def.id === 'loc-045');
}

/** Dining Hall (loc-049): XP stored on a supply pile (a count). */
export function pileXpCount(state: GameState, pileId: string): number {
  return state.pileXp?.[pileId] ?? 0;
}
export function addPileXp(state: GameState, pileId: string, n: number): GameState {
  return { ...state, pileXp: { ...(state.pileXp ?? {}), [pileId]: (state.pileXp?.[pileId] ?? 0) + n } };
}
export function removePileXp(state: GameState, pileId: string, n: number): GameState {
  return { ...state, pileXp: { ...(state.pileXp ?? {}), [pileId]: Math.max(0, (state.pileXp?.[pileId] ?? 0) - n) } };
}
/** Elevator Room (loc-050): once-a-turn discard for card XP + gold + ammo. */
export function elevatorInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingElevatorDiscard');
}
/** Entrance Hall (loc-051): buy a weapon of a type used this turn for card XP. */
export function entranceHallInvested(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingEntranceHallWeaponBuy');
}
/** Dining Hall (loc-049): in play (its ammo-gain hook applies to everyone). */
export function diningHallInPlay(state: GameState): boolean {
  return revealedLocations(state).some(l => l.def.id === 'loc-049');
}

/** Gain `amount` Infection from the Infection deck (Outbreak convention:
 *  no deck -> no-op; immunity respected). Used by the location On Reveal
 *  infection effects. */
export function gainInfections(state: GameState, seat: number, amount: number): GameState {
  const p = state.seats[seat];
  if (p === undefined || p.dead || amount <= 0) return state;
  if (isImmuneToInfectionEffects(characterAbilities(state, seat), p.infectionCards)) return state;
  const deck = state.infectionDeck;
  if (deck === undefined || deck.length === 0) return state;
  const take = Math.min(amount, deck.length);
  return {
    ...state,
    infectionDeck: deck.slice(take),
    seats: state.seats.map(x => (x.seat === seat
      ? { ...x, infectionCards: [...(x.infectionCards ?? []), ...deck.slice(0, take)], infectionsGainedThisTurn: (x.infectionsGainedThisTurn ?? 0) + take }
      : x)),
  };
}

/** Terrace: the investor may still free-play the first action gained this turn.
 *  The flag is only "consumed" once it has been spent (undefined = not armed). */
export function hasFreeActionPlay(state: GameState, seat: number): boolean {
  const p = state.seats[seat];
  if (p === undefined) return false;
  if (p.freeActionPlayAvailable === false) return false;
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingFreePlayFirstActionGained');
}

/** Trevor's Tomb: the investor's first action card each turn is played again. */
export function hasFreeActionRepeat(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingRepeatFirstActionPlayed');
}

/** Every market ACTION whose cost is at most `maxCost` (top instance ids). */
export function affordableMarketActions(state: GameState, maxCost: number): string[] {
  const out: string[] = [];
  for (const pile of Object.values(state.marketPiles)) {
    const top = pile.cards[0];
    if (top === undefined) continue;
    const def = state.cardDefs[state.cards[top]?.cardId ?? ''];
    if (def?.type !== 'action') continue;
    if ((def.cost ?? 0) <= maxCost) out.push(top);
  }
  return out;
}

/** True when the seat's location lets them trash on their 2nd gain of a turn. */
export function hasTrashOnSecondGain(state: GameState, seat: number): boolean {
  return investEffectsFor(state, seat).some(e => e.kind === 'ongoingTrashOnSecondCardGain');
}


/** True when the seat's endTurn must open the END-OF-TURN PHASE. */
export function hasArmedPostTurnCleanup(state: GameState, seat: number): boolean {
  const player = state.seats[seat];
  if (player === undefined || player.dead) return false;
  const used = player.locationUsesThisTurn ?? [];
  return (state.locations ?? []).some(l => used.includes(l.instanceId) && hasPostTurnCleanup(state, l.instanceId));
}

/**
 * Open the end-of-turn phase for `seat`: mark it pending and raise the
 * trash prompt over the seat's current hand. The turn does NOT advance until
 * the seat resolves it (`postTurnTrashChoose` with 'Done', or the last pick).
 */
export function beginPostTurnCleanup(state: GameState, seat: number): GameState {
  const player = state.seats[seat];
  if (player === undefined) return state;
  const loc = (state.locations ?? []).find(l => (player.locationUsesThisTurn ?? []).includes(l.instanceId)
    && hasPostTurnCleanup(state, l.instanceId));
  if (loc === undefined) return state;
  const def = state.cardDefs[state.cards[loc.instanceId]?.cardId ?? ''];
  const effect = (def?.locationRevealEffects ?? []).find(e => e.kind === 'postTurnCleanup') as
    { trash: number; draw: number } | undefined;
  if (effect === undefined) return state;
  const version = state.version + 1;
  return {
    ...state,
    version,
    pendingEndPhaseSeat: seat,
    postTurnTrashIds: [],
    prompts: [...state.prompts, {
      id: `endphase-trash-${seat}-v${version}`,
      seat,
      text: `${def?.name ?? 'Art Supply Room'}: trash up to ${effect.trash} card${effect.trash === 1 ? '' : 's'} (or Done)`,
      options: [...player.hand, 'Done'],
      payload: { kind: 'postTurnTrashChoice', trash: String(effect.trash), draw: String(effect.draw), trashed: '0' },
    }],
  };
}

/**
 * Apply the Art Supply Room cleanup with an EXPLICIT trash selection.
 * Order on the card: Inventory + discard into the hand, trash, shuffle the
 * hand into the Inventory, draw `draw`.
 */
export function applyPostTurnCleanupChosen(
  player: PlayerState,
  effect: { readonly trash: number; readonly draw: number },
  trashedIds: readonly string[],
  rngState: number,
): { player: PlayerState; rngState: number } {
  const inPlay = new Set([...player.hand, ...player.inventory, ...player.discard]);
  const trashed = trashedIds.filter(id => inPlay.has(id)).slice(0, effect.trash);
  const kept = [...player.hand, ...player.inventory, ...player.discard].filter(id => !trashed.includes(id));
  const shuffled = shuffle(makeRng(rngState), kept);
  const d = draw({
    deck: shuffled.value,
    discard: [],
    reshuffledDiscard: [],
    count: effect.draw,
  });
  return {
    player: { ...player, hand: d.hand, inventory: d.deck, discard: d.discard },
    rngState: shuffled.rng.s,
  };
}

/** Fan Location (Bar): piles carrying an XP token. */
export function xpTokenPiles(state: GameState): readonly string[] {
  return state.xpTokens ?? [];
}

/** True when the pile's TOP card carries an XP token. */
export function pileHasXpToken(state: GameState, pileId: string): boolean {
  return (state.xpTokens ?? []).includes(pileId);
}

/** Add an XP token to a Resource Area pile. */
export function addXpTokenToPile(state: GameState, pileId: string): GameState {
  const current = state.xpTokens ?? [];
  if (current.includes(pileId)) return state;
  return { ...state, xpTokens: [...current, pileId] };
}

/** Spend XP and (optionally) strip the token: the buy gate. */
export function xpCostToBuy(state: GameState, pileId: string): number {
  return pileHasXpToken(state, pileId) ? 1 : 0;
}

/** Fan Location (Bedroom): this seat may not reveal Mansion cards this turn. */
export function mansionRevealBlocked(state: GameState, seat: number): boolean {
  return state.mansionRevealBlockedSeat === seat;
}

/** Fan Location (Attic Landing): the +Health Infected get this turn. */
export function locationInfectedHpBonus(state: GameState): number {
  return state.infectedHpBonusThisTurn ?? 0;
}

/** True when the location's 1X is the ART SUPPLY ROOM post-turn cleanup. */
export function hasPostTurnCleanup(state: GameState, instanceId: string): boolean {
  const def = state.cardDefs[state.cards[instanceId]?.cardId ?? ''];
  return (def?.locationRevealEffects ?? []).some(e => e.kind === 'postTurnCleanup');
}

/**
 * Fan Location (Art Supply Room): after the turn, fold the Inventory and the
 * discard pile into the hand, trash up to `trash` cards, shuffle the hand back
 * into the Inventory, then draw `draw` cards.
 *
 * The trash is DETERMINISTIC (the first `trash` cards of the merged hand): the
 * card grants a player CHOICE, but the engine has no prompt slot between
 * end-of-turn cleanup and the next turn, and a prompt raised there would block
 * the next turn from opening. Trashing fewer is always legal, so taking the
 * first N is a valid (if unfavourable) resolution.
 */
export function applyPostTurnCleanup(
  player: PlayerState,
  effect: { readonly trash: number; readonly draw: number },
  rngState: number,
): { player: PlayerState; rngState: number; trashed: readonly string[] } {
  const pool = [...player.hand, ...player.inventory, ...player.discard];
  const trashed = pool.slice(0, Math.max(0, effect.trash));
  const kept = pool.slice(trashed.length);
  const shuffled = shuffle(makeRng(rngState), kept);
  const d = draw({
    deck: shuffled.value,
    discard: [],
    reshuffledDiscard: [],
    count: effect.draw,
  });
  return {
    player: {
      ...player,
      hand: d.hand,
      inventory: d.deck,
      discard: d.discard,
    },
    rngState: shuffled.rng.s,
    trashed,
  };
}
