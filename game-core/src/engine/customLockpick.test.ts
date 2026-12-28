import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { CUSTOM_CARDS } from '../data/custom';
import {
  ALL_CARDS,
  STANDARD_MANSION_DECK,
  cardsForScenario,
  pilesForScenario,
} from '../data/cards';

/**
 * CIT-002 Lockpick — Manny's card print: ITEM, cost 40, "trash on use",
 * "+1 explore".
 *
 * Ruling (Manny): the printed "trash on use" is OVERRIDDEN — after use
 * the card returns to its Resource Area pile. The printed footer code
 * (WE-011) is ignored; CIT-002 continues the CIT item family (CIT-001
 * Storage Box).
 *
 * Implemented as data only: `bonuses: { explores: 1 }` grants the Explore
 * through playItem's withBonusesAndDraws, and playItem's home-pile return
 * sends the played item to the bottom of its `custom-CIT-002` pile.
 */

const ID = 'CIT-002';
const PILE_ID = `custom-${ID}`;

function lockpickDef() {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID} in CUSTOM_CARDS`);
  return d;
}

function game(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    {
      seed: 11,
      players: [
        { name: 'P', controller: 'human', characterCardId: 'ch-002' },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-003' },
      ],
    },
    cardsForScenario('firstTimer', { customCards: [ID] }),
    pilesForScenario('firstTimer', { customCards: [ID] }),
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

/**
 * Move the first instance of `cardId` in the given Resource Area pile to
 * seat 0's hand (as a Buy would), returning the moved instance id.
 */
function takeFromPile(s: GameState, seat: number, pileId: string, cardId: string): { state: GameState; id: string } {
  const pile = s.marketPiles[pileId];
  if (pile === undefined) throw new Error(`no pile ${pileId}`);
  const id = pile.cards.find(pid => s.cards[pid]?.cardId === cardId);
  if (id === undefined) throw new Error(`${cardId} not in pile ${pileId}`);
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand' as const, index: 0 } } },
      marketPiles: { ...s.marketPiles, [pileId]: { pileId, cards: pile.cards.filter(pid => pid !== id) } },
      seats: s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p)),
    },
    id,
  };
}

describe('CIT-002 Lockpick — data', () => {
  it('matches the printed card, with the trash-on-use ruling overridden', () => {
    expect(lockpickDef()).toEqual(expect.objectContaining({
      id: ID,
      name: 'Lockpick',
      type: 'item',
      set: 'custom',
      copies: 5,
      cost: 40,
      bonuses: { explores: 1 },
    }));
    expect(lockpickDef().text).toBe('+1 Explore. Return this card to the Resource Area.');
    // Not a mansion card, and no dedicated ItemEffect: the +1 Explore is a
    // bonus icon and the return-to-pile is playItem's home-pile handling.
    expect(lockpickDef().mansion).toBeUndefined();
    expect(lockpickDef().itemEffects).toBeUndefined();
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID}.webp`)).toBe(true);
  });

  it('is NOT part of ALL_CARDS — the room toggle is the only way in', () => {
    expect(ALL_CARDS.some(c => c.id === ID)).toBe(false);
    expect(cardsForScenario('firstTimer').some(c => c.id === ID)).toBe(false);
    expect(cardsForScenario('firstTimer', { customCards: [ID] }).some(c => c.id === ID)).toBe(true);
  });

  it('gets its OWN Resource Area pile of 5 and never enters the Mansion', () => {
    const piles = pilesForScenario('firstTimer', { customCards: [ID] });
    expect(piles.filter(p => p.cardIds.includes(ID))).toEqual([{ pileId: PILE_ID, cardIds: [ID] }]);

    const s = game();
    const dealt = s.marketPiles[PILE_ID]?.cards ?? [];
    expect(dealt).toHaveLength(5);
    expect(dealt.every(pid => s.cards[pid]?.cardId === ID)).toBe(true);
    expect(s.mansionDeck.some(mid => s.cards[mid]?.cardId === ID)).toBe(false);
  });
});

describe('CIT-002 Lockpick — use', () => {
  it('gives +1 Explore and returns to the BOTTOM of its market pile', () => {
    const before = game({ exploresLeft: 1 });
    const pileBefore = before.marketPiles[PILE_ID]?.cards ?? [];
    const { state, id } = takeFromPile(before, 0, PILE_ID, ID);

    expect(validateAction(state, { type: 'playItem', seat: 0, instanceId: id })).toEqual({ ok: true });
    const after = applyAction(state, { type: 'playItem', seat: 0, instanceId: id });

    // +1 Explore, and the card leaves the hand without being trashed.
    expect(after.seats[0]?.exploresLeft).toBe(2);
    expect(after.seats[0]?.hand).not.toContain(id);
    expect(after.removed).not.toContain(id);
    // Back in its pile, at the bottom (last), with the pile back to 5.
    const pileAfter = after.marketPiles[PILE_ID]?.cards ?? [];
    expect(pileAfter).toHaveLength(5);
    expect(pileAfter[pileAfter.length - 1]).toBe(id);
    expect(pileAfter.slice(0, -1)).toEqual(pileBefore.slice(1));
    expect(after.cards[id]).toEqual(
      expect.objectContaining({ cardId: ID, location: expect.objectContaining({ zone: 'marketPile', pileId: PILE_ID }) }),
    );
  });

  it('is reusable: a second Lockpick play grants another +1 Explore', () => {
    const { state: withFirst, id: firstId } = takeFromPile(game({ exploresLeft: 0 }), 0, PILE_ID, ID);
    const afterFirst = applyAction(withFirst, { type: 'playItem', seat: 0, instanceId: firstId });
    expect(afterFirst.seats[0]?.exploresLeft).toBe(1);

    const { state: withSecond, id: secondId } = takeFromPile(afterFirst, 0, PILE_ID, ID);
    expect(secondId).not.toBe(firstId);
    const afterSecond = applyAction(withSecond, { type: 'playItem', seat: 0, instanceId: secondId });
    expect(afterSecond.seats[0]?.exploresLeft).toBe(2);
    expect(afterSecond.removed).not.toContain(firstId);
    expect(afterSecond.removed).not.toContain(secondId);
    expect(afterSecond.marketPiles[PILE_ID]?.cards).toHaveLength(5);
  });
});
