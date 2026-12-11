import { describe, expect, test } from 'vitest';
import { setup, checkWinBase } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import {
  b4mAttachKeyItem,
  b4mBuyCostSurcharge,
  b4mKeyItemCount,
  b4mLocationBattleEffects,
  revealB4mLocation,
} from './backForMore';
import type { GameState, PlayerState } from '../types';

/**
 * Back For More Key Item Locations:
 *
 * - LO-002 Edonia - Mountain: Weapons and Items cost +10 until an Ustanak is
 *   Defeated.
 * - LO-003 Lanshiang - Test Facility: 1 Key Item shuffled into each Weapon
 *   pile; the next Location's thresholds can lose the game / deal 30 / grant a
 *   Resource.
 * - LO-017 Lanshiang - Outdoor Market: the same setup, a lose threshold at
 *   fewer than 3 Key Items, and Rasklapanje → Countdown = Decorations.
 * - LO-019 Tall Oaks - Crypt: Twisted Puzzles starts on top of the Mansion;
 *   2 Key Items = 100 Damage to every Character.
 */

function makeGame(id: ScenarioId, controller: 'human' | 'bot' = 'bot'): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: Array.from({ length: 2 }, (_, i) => ({
        name: `P${i + 1}`,
        controller,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013'][i],
      })),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

/** Attach N Key Items to a seat, as if they had been bought. */
function attachKeyItems(state: GameState, seat: number, count: number): GameState {
  let next = state;
  for (let i = 0; i < count; i += 1) {
    seq += 1;
    const id = `b4m-it-003#test${seq}`;
    next = {
      ...next,
      cards: { ...next.cards, [id]: { instanceId: id, cardId: 'b4m-it-003', location: { zone: 'supply', index: 0 } } },
      supply: [...(next.supply ?? []), id],
    };
    next = b4mAttachKeyItem(next, seat, id);
  }
  return next;
}

/** Reveal the face-down Location B (the "another Location is Revealed" hook). */
function revealLocationB(state: GameState): GameState {
  const id = state.b4mMansion?.locationB;
  if (id === undefined) throw new Error('no Location B');
  return revealB4mLocation(state, id);
}

function keyItemPiles(state: GameState): string[] {
  return Object.values(state.marketPiles ?? {})
    .filter(pile => pile.cards.some(id => state.cards[id]?.cardId === 'b4m-it-003'))
    .map(pile => pile.pileId);
}

function weaponPiles(state: GameState): string[] {
  return Object.values(state.marketPiles ?? {})
    .filter(pile => pile.cards.some(id => state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'weapon'))
    .map(pile => pile.pileId);
}

describe('Back For More — Key Items (LO-002 / LO-003 / LO-017 / LO-019)', () => {
  test('LO-002: Weapons and Items cost 10 more until an Ustanak is Defeated', () => {
    const base = makeGame('b4mJake1');
    const withMountain: GameState = {
      ...base,
      b4mActiveLocation: { instanceId: 'b4m-lo-002#locA1', cardId: 'b4m-lo-002', counters: {} },
    };
    const weapon = Object.values(withMountain.cardDefs).find(def => def.type === 'weapon' && (def.cost ?? 0) > 0)!;
    const item = Object.values(withMountain.cardDefs).find(def => def.type === 'item' && (def.cost ?? 0) > 0)!;
    const action = Object.values(withMountain.cardDefs).find(def => def.type === 'action' && (def.cost ?? 0) > 0)!;

    expect(b4mBuyCostSurcharge(withMountain, weapon)).toBe(10);
    expect(b4mBuyCostSurcharge(withMountain, item)).toBe(10);
    expect(b4mBuyCostSurcharge(withMountain, action)).toBe(0);

    // Defeating an Ustanak (the trophy stays attached) lifts the surcharge.
    seq += 1;
    const trophy = `b4m-ma-044#ustanak${seq}`;
    const defeated: GameState = {
      ...withMountain,
      cards: { ...withMountain.cards, [trophy]: { instanceId: trophy, cardId: 'b4m-ma-044', location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: withMountain.seats.map(s => (s.seat === 0 ? { ...s, attached: [...s.attached, trophy] } : s)),
    };
    expect(b4mBuyCostSurcharge(defeated, weapon)).toBe(0);
  });

  test('LO-002: the extra gold is charged by the real buy and enforced by validation', () => {
    const base = makeGame('b4mJake1');
    let s: GameState = {
      ...base,
      b4mActiveLocation: { instanceId: 'b4m-lo-002#locA1', cardId: 'b4m-lo-002', counters: {} },
    };
    const pile = Object.values(s.marketPiles).find(p => {
      const def = s.cardDefs[s.cards[p.cards[0] ?? '']?.cardId ?? ''];
      return (def?.type === 'weapon' || def?.type === 'item') && (def?.cost ?? 0) > 0;
    })!;
    const topId = pile.cards[0]!;
    const cost = s.cardDefs[s.cards[topId]!.cardId]!.cost ?? 0;

    const poor: GameState = {
      ...s,
      seats: s.seats.map(p => (p.seat === 0 ? { ...p, turnGold: cost + 9, buysLeft: 2 } : p)),
    };
    expect(validateAction(poor, { type: 'buy', seat: 0, pileId: pile.pileId })).toMatchObject({ ok: false });

    s = {
      ...s,
      seats: s.seats.map(p => (p.seat === 0 ? { ...p, turnGold: cost + 10, buysLeft: 2 } : p)),
    };
    expect(validateAction(s, { type: 'buy', seat: 0, pileId: pile.pileId })).toMatchObject({ ok: true });
    const bought = applyAction(s, { type: 'buy', seat: 0, pileId: pile.pileId });
    expect((bought.seats[0] as PlayerState).turnGold).toBe(0);
  });

  test('LO-003: setup shuffles exactly 1 Key Item into each Weapon pile', () => {
    const s = makeGame('b4mJake2');
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-003');
    const piles = keyItemPiles(s);
    expect(piles.length).toBeGreaterThan(0);
    expect(piles.sort()).toEqual(weaponPiles(s).sort());
    for (const pileId of piles) {
      const pile = s.marketPiles[pileId]!;
      expect(pile.cards.filter(id => s.cards[id]?.cardId === 'b4m-it-003')).toHaveLength(1);
    }
    // Jake 2 lists 8 Key Items on the Side; the rest stay outside the game.
    expect((s.b4mMansion?.side ?? []).filter(id => s.cards[id]?.cardId === 'b4m-it-003')).toHaveLength(8 - piles.length);
  });

  test('a bought Key Item attaches to the Character and counts a Decoration', () => {
    let s = makeGame('b4mJake2');
    const pileId = keyItemPiles(s)[0]!;
    const keyItemId = s.marketPiles[pileId]!.cards.find(id => s.cards[id]?.cardId === 'b4m-it-003')!;
    s = {
      ...s,
      marketPiles: {
        ...s.marketPiles,
        [pileId]: { pileId, cards: [keyItemId, ...s.marketPiles[pileId]!.cards.filter(id => id !== keyItemId)] },
      },
      seats: s.seats.map(p => (p.seat === 0 ? { ...p, turnGold: 100, buysLeft: 2 } : p)),
    };
    const before = (s.seats[0] as PlayerState).decorations;
    const out = applyAction(s, { type: 'buy', seat: 0, pileId });
    const seat = out.seats[0] as PlayerState;
    expect(seat.attached).toContain(keyItemId);
    expect(seat.discard).not.toContain(keyItemId);
    expect(seat.decorations).toBe(before + 1);
    expect(out.cards[keyItemId]!.location.zone).toBe('attached');
    expect(b4mKeyItemCount(out)).toBe(1);
  });

  test('LO-003: 0-1 Key Items at the next Location loses the game', () => {
    let s = makeGame('b4mJake2');
    s = attachKeyItems(s, 0, 1);
    const out = revealLocationB(s);
    expect(out.b4mForcedLoss).toBe(true);
    expect(checkWinBase(out)).toMatchObject({ gameOver: true, winners: [], endReason: 'coopPermanentDefeat' });
  });

  test('LO-003: 2-3 Key Items deal 30 Damage to every Character', () => {
    let s = makeGame('b4mJake2');
    s = attachKeyItems(s, 0, 2);
    const before = s.seats.map(seat => seat.hp);
    const out = revealLocationB(s);
    expect(out.b4mForcedLoss).toBeFalsy();
    out.seats.forEach((seat, i) => expect(seat.hp).toBe(before[i]! - 30));
    expect(checkWinBase(out).gameOver).toBe(false);
  });

  test('LO-003: 4-5 Key Items are safe', () => {
    let s = makeGame('b4mJake2');
    s = attachKeyItems(s, 0, 2);
    s = attachKeyItems(s, 1, 2);
    const before = s.seats.map(seat => seat.hp);
    const out = revealLocationB(s);
    expect(out.seats.map(seat => seat.hp)).toEqual(before);
    expect(out.prompts.filter(p => p.payload?.kind === 'b4mResourceGain')).toHaveLength(0);
  });

  test('LO-003: 6+ Key Items let every Player gain a card from the Resource Area', () => {
    let s = makeGame('b4mJake2');
    s = attachKeyItems(s, 0, 3);
    s = attachKeyItems(s, 1, 3);
    const out = revealLocationB(s);
    const prompts = out.prompts.filter(p => p.payload?.kind === 'b4mResourceGain');
    expect(prompts).toHaveLength(2);

    const pick = prompts[0]!.options[0]!;
    const answered = applyAction(out, { type: 'chooseOption', seat: prompts[0]!.seat, promptId: prompts[0]!.id, option: 0 });
    expect(answered.cards[pick]!.location.zone).not.toBe('marketPile');
    expect(answered.seats.some(seat => seat.discard.includes(pick) || seat.hand.includes(pick))).toBe(true);
    // The other seat still has its own prompt.
    expect(answered.prompts.some(p => p.payload?.kind === 'b4mResourceGain')).toBe(true);
  });

  test('Key Items left in Resource piles leave the game when the next Location has no "Key Item" text', () => {
    const s = makeGame('b4mJake2');
    const before = keyItemPiles(s);
    expect(before.length).toBeGreaterThan(0);
    const leftover = Object.values(s.marketPiles)
      .flatMap(pile => pile.cards)
      .filter(id => s.cards[id]?.cardId === 'b4m-it-003');
    const out = revealLocationB(s);
    expect(out.b4mActiveLocation?.cardId).toBe('b4m-lo-004');
    for (const id of leftover) {
      expect(out.marketPiles[out.cards[id]?.location.pileId ?? '']?.cards ?? []).not.toContain(id);
      expect(out.removed).toContain(id);
      expect(out.supply ?? []).not.toContain(id);
    }
  });

  test('LO-017: fewer than 3 Key Items at the next Location loses the game', () => {
    let s = makeGame('b4mLeon3');
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-017');
    // Leon 3 has no Key Items on the Side, so setup creates the five copies.
    expect(keyItemPiles(s).length).toBe(weaponPiles(s).length);
    s = attachKeyItems(s, 0, 2);
    const out = revealLocationB(s);
    expect(out.b4mForcedLoss).toBe(true);
    expect(checkWinBase(out).gameOver).toBe(true);
  });

  test('LO-017: a not-Defeated Rasklapanje goes to Countdown with Decorations counters', () => {
    let s = makeGame('b4mLeon3');
    seq += 1;
    const id = `b4m-ma-040#ras${seq}`;
    s = {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId: 'b4m-ma-040', location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...s.mansionDeck],
    };
    const decorations = s.cardDefs['b4m-ma-040']?.decorations ?? 0;
    const out = b4mLocationBattleEffects(s, {
      exploringSeat: 0,
      revealedInfectedIds: [id],
      defeatedInfectedIds: [],
    });
    const entry = (out.b4mCountdown ?? []).find(e => e.instanceId === id);
    expect(entry?.timeCounters).toBe(Math.max(1, decorations));
  });

  test('LO-019: setup puts Twisted Puzzles on top of the Mansion', () => {
    const s = makeGame('b4mAda1');
    expect(s.b4mActiveLocation?.cardId).toBe('b4m-lo-019');
    const topId = s.mansionDeck[0]!;
    expect(s.cardDefs[s.cards[topId]!.cardId]?.name).toBe('Twisted Puzzles');
    expect((s.b4mMansion?.side ?? []).map(id => s.cardDefs[s.cards[id]!.cardId]?.id ?? '')).not.toContain('b4m-ma-097');
    expect(s.supply ?? []).not.toContain(topId);
  });

  test('LO-019: 2 Key Items deal 100 Damage to every Character', () => {
    let s = makeGame('b4mAda1');
    s = attachKeyItems(s, 0, 1);
    s = attachKeyItems(s, 1, 1);
    const out = revealLocationB(s);
    expect(out.b4mForcedLoss).toBeFalsy();
    // 80 max Health vs 100 Damage: both Characters flip face down.
    expect(out.seats.every(seat => seat.downed || seat.dead || seat.hp <= 0)).toBe(true);
  });

  test('LO-019: a mid-Explore Location Reveal that Downs the explorer does not duplicate cards', () => {
    let s = makeGame('b4mAda1');
    s = attachKeyItems(s, 0, 1);
    s = attachKeyItems(s, 1, 1);
    const locationB = s.b4mMansion?.locationB;
    if (locationB === undefined) throw new Error('no Location B');
    // The Explore's first Mansion draw turns up Location B: the LO-019
    // replacement deals 100 Damage to every Character, Downing the explorer
    // (and its `flipDown` merges hand/discard into the Inventory) before the
    // battle resolves. The Explore must not flip the same seat a second time.
    s = { ...s, mansionDeck: [locationB, ...s.mansionDeck.filter(id => id !== locationB)] };
    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const guess = parked.prompts.find(p => p.payload?.kind === 'b4mGuess');
    expect(guess).toBeDefined();
    const out = applyAction(parked, { type: 'chooseOption', seat: 0, promptId: guess!.id, option: 0 });

    expect(out.b4mActiveLocation?.cardId).not.toBe('b4m-lo-019');
    expect(out.seats.every(seat => seat.downed || seat.dead)).toBe(true);
    const seen = new Set<string>();
    for (const seat of out.seats) {
      for (const zone of ['hand', 'inventory', 'discard', 'playArea', 'attached'] as const) {
        for (const id of seat[zone] as readonly string[]) {
          expect(seen.has(id), `${id} in two zones`).toBe(false);
          seen.add(id);
        }
      }
    }
  });

  test('LO-019: 0-1 Key Items at the next Location loses the game', () => {
    const s = makeGame('b4mAda1');
    const out = revealLocationB(s);
    expect(out.b4mForcedLoss).toBe(true);
    expect(checkWinBase(out).gameOver).toBe(true);
  });

  test('LO-019: an Explore asks for a pre-reveal Decoration guess', () => {
    const s = makeGame('b4mAda1');
    // The explore only needs to be legal; the guess is asked before the reveal.
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mGuess');
    expect(prompt).toBeDefined();
    expect(prompt!.seat).toBe(0);
    expect(prompt!.options).toContain('0');
    expect(out.b4mGuessAsk).toBeDefined();
  });

  test('LO-019: a correct guess when an Event is Revealed Gains a Key Item from outside the Game', () => {
    let s = makeGame('b4mAda1');
    // Put a no-effect Event on top (0 Decorations).
    seq += 1;
    const eventId = `b4m-ma-098#guess${seq}`;
    s = {
      ...s,
      cards: { ...s.cards, [eventId]: { instanceId: eventId, cardId: 'b4m-ma-098', location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [eventId, ...s.mansionDeck],
    };
    const before = b4mKeyItemCount(s);

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mGuess')!;
    const out = applyAction(parked, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt.id,
      option: prompt.options.indexOf('0'),
    });

    expect(b4mKeyItemCount(out)).toBe(before + 1);
    expect(out.seats[0]!.attached.some(id => out.cards[id]?.cardId === 'b4m-it-003')).toBe(true);
    expect(out.b4mGuessAllCorrect).toBe(true);
  });

  test('LO-019: a wrong guess when an Event is Revealed does not Gain a Key Item', () => {
    let s = makeGame('b4mAda1');
    seq += 1;
    const eventId = `b4m-ma-098#guess${seq}`;
    s = {
      ...s,
      cards: { ...s.cards, [eventId]: { instanceId: eventId, cardId: 'b4m-ma-098', location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [eventId, ...s.mansionDeck],
    };
    const before = b4mKeyItemCount(s);

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mGuess')!;
    const out = applyAction(parked, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt.id,
      option: prompt.options.indexOf('3'),
    });

    expect(b4mKeyItemCount(out)).toBe(before);
    // The wrong guess resets the streak only for the check; the Event resets it
    // to "all correct so far" for the next stretch.
    expect(out.b4mGuessAllCorrect).toBe(true);
  });

  test('LO-019: a correct non-Event reveal keeps the streak but Grants nothing yet', () => {
    let s = makeGame('b4mAda1');
    seq += 1;
    const infectedId = `b4m-ma-001#guess${seq}`; // J'avo, 1 Decoration
    s = {
      ...s,
      cards: { ...s.cards, [infectedId]: { instanceId: infectedId, cardId: 'b4m-ma-001', location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [infectedId, ...s.mansionDeck],
    };
    const before = b4mKeyItemCount(s);

    const parked = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mGuess')!;
    const out = applyAction(parked, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt.id,
      option: prompt.options.indexOf('1'),
    });

    expect(b4mKeyItemCount(out)).toBe(before);
    expect(out.b4mGuessAllCorrect).toBe(true);
    expect(out.seats[0]!.b4mPendingGuess).toBeUndefined();
  });

  test('LO-019: 5+ Key Items offers Secret Room (discard Inventory, then trash up to 2)', () => {
    let s = makeGame('b4mAda1');
    s = attachKeyItems(s, 0, 5);
    const out = revealLocationB(s);

    const prompts = out.prompts.filter(p => p.payload?.kind === 'b4mSecretRoom');
    expect(prompts).toHaveLength(2);
    const p0 = prompts.find(p => p.seat === 0)!;
    const inventoryBefore = out.seats[0]!.inventory.length;
    expect(inventoryBefore).toBeGreaterThan(0);

    const accepted = applyAction(out, {
      type: 'chooseOption',
      seat: 0,
      promptId: p0.id,
      option: p0.options.indexOf('Yes'),
    });
    expect(accepted.seats[0]!.inventory).toHaveLength(0);
    expect(accepted.seats[0]!.discard.length).toBeGreaterThanOrEqual(inventoryBefore);
    const trashPrompt = accepted.prompts.find(p => p.payload?.kind === 'trashUpToTwoFromDiscard');
    expect(trashPrompt).toBeDefined();
  });

  test('LO-019: Secret Room can be declined', () => {
    let s = makeGame('b4mAda1');
    s = attachKeyItems(s, 0, 5);
    const out = revealLocationB(s);
    const p0 = out.prompts.find(p => p.payload?.kind === 'b4mSecretRoom' && p.seat === 0)!;
    const declined = applyAction(out, {
      type: 'chooseOption',
      seat: 0,
      promptId: p0.id,
      option: p0.options.indexOf('No'),
    });
    expect(declined.seats[0]!.inventory).toEqual(out.seats[0]!.inventory);
    expect(declined.prompts.some(p => p.payload?.kind === 'trashUpToTwoFromDiscard')).toBe(false);
  });

  test('LO-002: once per Round a Player may shuffle a Resource Pile', () => {
    const base = makeGame('b4mJake1');
    const s: GameState = {
      ...base,
      b4mActiveLocation: { instanceId: 'b4m-lo-002#active', cardId: 'b4m-lo-002', counters: {} },
    };
    const pileId = Object.keys(s.marketPiles).find(id => (s.marketPiles[id]?.cards.length ?? 0) > 1)!;
    const before = s.marketPiles[pileId]!.cards;

    expect(validateAction(s, { type: 'b4mShufflePile', seat: 0, pileId })).toMatchObject({ ok: true });
    const out = applyAction(s, { type: 'b4mShufflePile', seat: 0, pileId });
    expect(out.marketPiles[pileId]!.cards).toHaveLength(before.length);
    expect([...out.marketPiles[pileId]!.cards].sort()).toEqual([...before].sort());
    expect(out.b4mPileShuffledRound).toBe(out.b4mRound?.number);

    // The second shuffle in the same Round is rejected.
    expect(validateAction(out, { type: 'b4mShufflePile', seat: 0, pileId })).toMatchObject({ ok: false });
  });

  test('LO-002: no pile shuffle while another Location is active', () => {
    const s = makeGame('b4mJake1');
    const pileId = Object.keys(s.marketPiles)[0]!;
    expect(validateAction(s, { type: 'b4mShufflePile', seat: 0, pileId })).toMatchObject({ ok: false });
  });
});