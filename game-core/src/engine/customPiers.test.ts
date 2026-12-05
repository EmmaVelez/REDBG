import { describe, expect, it } from 'vitest';
import type { CardDef, CardInstance, GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { buyCostAfterReduction, characterAbilities } from './abilities';
import { CUSTOM_CARDS } from '../data/custom';
import { ALLIANCE_CARDS } from '../data/alliance';
import { FIRST_TIMER_PILES, PREMIER_CARDS, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * b4mc-ch-020 Piers Nivans (fan print CH-012, JP 2025 "not for sale").
 *
 * L1 (3 Decorations — the card prints only one level):
 *   "Ammunition cards cost you 10 less to Buy. During your turn, when you Buy
 *    Ammunition, you can get +1 Buy this turn."
 *
 * The printed code CH-012 is the OFFICIAL Alliance Josh Stone (`ch-012`), so
 * the card starts the `b4m-ch` fan family.
 */

const ID = 'b4mc-ch-020';

function def(): CardDef {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID}`);
  return d;
}

function allDefs(): readonly CardDef[] {
  return [...PREMIER_CARDS, ...CUSTOM_CARDS];
}

let counter = 0;

/** Seat 0 as Piers at the given level, seat 1 generic, in seat 0's main phase. */
function piers(level: 0 | 1 | 2, over: Partial<PlayerState> = {}): GameState {
  counter += 1;
  const s = startTurn(
    setup(
      {
        seed: 300 + counter,
        players: [
          { name: 'Piers', controller: 'human', characterCardId: 'ch-002' },
          { name: 'Other', controller: 'human', characterCardId: 'ch-004' },
        ],
      },
      allDefs(),
      FIRST_TIMER_PILES,
      STANDARD_MANSION_DECK,
    ),
  );
  const charInst = s.seats[0]?.characterInstanceId as string;
  const inst: CardInstance = {
    instanceId: charInst,
    cardId: ID,
    location: { zone: 'hand', index: 0, seat: 0 },
  };
  return {
    ...s,
    phase: 'main',
    activeSeat: 0,
    cardDefs: { ...s.cardDefs, [ID]: def() },
    cards: { ...s.cards, [charInst]: inst },
    seats: s.seats.map((p, i) => (i === 0
      ? { ...p, level, characterMaxHp: 80, hp: 80, buysLeft: 1, turnGold: 100, ...over }
      : p)),
  };
}

/** Replace the market with one test pile holding `cardId`. */
function withPile(s: GameState, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#p${++counter}`;
  const d = allDefs().find(c => c.id === cardId);
  if (d === undefined) throw new Error(`missing ${cardId}`);
  return {
    state: {
      ...s,
      cardDefs: { ...s.cardDefs, [cardId]: d },
      cards: {
        ...s.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'marketPile', index: 0, pileId: 'test' } },
      },
      marketPiles: { test: { pileId: 'test', cards: [id] } },
    },
    id,
  };
}

function withTwoCardAmmoPile(s: GameState): { state: GameState; ids: readonly string[] } {
  const one = withPile(s, 'am-001');
  const secondId = `am-001#p${++counter}`;
  return {
    state: {
      ...one.state,
      cards: {
        ...one.state.cards,
        [secondId]: { instanceId: secondId, cardId: 'am-001', location: { zone: 'marketPile', index: 1, pileId: 'test' } },
      },
      marketPiles: { test: { pileId: 'test', cards: [one.id, secondId] } },
    },
    ids: [one.id, secondId],
  };
}

describe('b4mc-ch-020 Piers Nivans — data', () => {
  it('matches the printed character card', () => {
    expect(def()).toEqual(expect.objectContaining({
      id: ID,
      name: 'Piers Nivans',
      type: 'character',
      set: 'custom',
      copies: 1,
      maxHp: 80,
      level1At: 3,
    }));
    expect(def().level2At).toBeUndefined();
    expect(def().levels).toHaveLength(1);
    expect(def().levels?.[0]?.text).toBe('Ammunition cards cost you 10 less to Buy. During your turn, when you Buy Ammunition, you can get +1 Buy this turn.');
    expect(def().abilities).toEqual([
      { kind: 'ammoBuyCostReduction', amount: 10, level: 1 },
      { kind: 'buyOnAmmoBuy', level: 1 },
    ]);
  });

  it('avoids the official CH-012 code (Alliance Josh Stone)', () => {
    expect(CUSTOM_CARDS.some(c => c.id === 'ch-012')).toBe(false);
    expect(ALLIANCE_CARDS.find(c => c.id === 'ch-012')?.name).toBe('Josh Stone');
  });
});

describe('b4mc-ch-020 Piers Nivans — ammunition discount', () => {
  it('is locked below Level 1 (3 Decorations)', () => {
    const s = piers(0);
    const ammo30 = allDefs().find(c => c.id === 'am-002');
    expect(buyCostAfterReduction(characterAbilities(s, 0), ammo30)).toBe(30);
  });

  it('takes 10 off every Ammunition card at Level 1 (never below 0)', () => {
    const s = piers(1);
    const ammo10 = allDefs().find(c => c.id === 'am-001');
    const ammo20 = allDefs().find(c => c.id === 'am-002');
    const ammo30 = allDefs().find(c => c.id === 'am-003');
    expect(buyCostAfterReduction(characterAbilities(s, 0), ammo10)).toBe(0);
    expect(buyCostAfterReduction(characterAbilities(s, 0), ammo20)).toBe(20);
    expect(buyCostAfterReduction(characterAbilities(s, 0), ammo30)).toBe(50);
  });

  it('does not touch weapons, actions or items', () => {
    const s = piers(1);
    const knife = allDefs().find(c => c.id === 'we-004');
    const action = allDefs().find(c => c.id === 'ac-001');
    const herb = allDefs().find(c => c.id === 'it-001');
    expect(buyCostAfterReduction(characterAbilities(s, 0), knife)).toBe(knife?.cost);
    expect(buyCostAfterReduction(characterAbilities(s, 0), action)).toBe(action?.cost);
    expect(buyCostAfterReduction(characterAbilities(s, 0), herb)).toBe(herb?.cost);
  });

  it('lets a discounted purchase pass validation at the reduced price', () => {
    const { state } = withPile(piers(1, { turnGold: 20 }), 'am-002');
    expect(validateAction(state, { type: 'buy', seat: 0, pileId: 'test' })).toEqual({ ok: true });
  });

  it('charges the reduced price and refunds the Buy', () => {
    const { state, id } = withPile(piers(1, { turnGold: 20, buysLeft: 1 }), 'am-002');
    const after = applyAction(state, { type: 'buy', seat: 0, pileId: 'test' });
    expect(after.seats[0]?.turnGold).toBe(0);
    expect(after.seats[0]?.buysLeft).toBe(1); // spent, then +1
    expect(after.seats[0]?.discard).toContain(id);
  });

  it('without the ability (Level 0) the full price is required', () => {
    const { state } = withPile(piers(0, { turnGold: 20 }), 'am-002');
    expect(validateAction(state, { type: 'buy', seat: 0, pileId: 'test' })).toEqual({
      ok: false,
      reason: 'buy: insufficient gold',
    });
    const paid = applyAction(
      withPile(piers(0, { turnGold: 30, buysLeft: 1 }), 'am-002').state,
      { type: 'buy', seat: 0, pileId: 'test' },
    );
    expect(paid.seats[0]?.turnGold).toBe(0);
    expect(paid.seats[0]?.buysLeft).toBe(0); // no refund
  });

  it('a non-Ammunition purchase still spends the Buy', () => {
    const { state } = withPile(piers(1, { turnGold: 100, buysLeft: 1 }), 'ac-001');
    const after = applyAction(state, { type: 'buy', seat: 0, pileId: 'test' });
    expect(after.seats[0]?.turnGold).toBe(70);
    expect(after.seats[0]?.buysLeft).toBe(0);
  });

  it('a 0-cost Ammo purchase keeps the Buy, but the pile is finite', () => {
    const { state, ids } = withTwoCardAmmoPile(piers(1, { turnGold: 0, buysLeft: 1 }));
    expect(validateAction(state, { type: 'buy', seat: 0, pileId: 'test' }).ok).toBe(true);
    const first = applyAction(state, { type: 'buy', seat: 0, pileId: 'test' });
    expect(first.seats[0]?.buysLeft).toBe(1);
    expect(first.seats[0]?.discard).toContain(ids[0]);
    expect(first.marketPiles.test?.cards).toEqual([ids[1]]);
    const second = applyAction(first, { type: 'buy', seat: 0, pileId: 'test' });
    expect(second.seats[0]?.buysLeft).toBe(1);
    expect(second.marketPiles.test?.cards).toEqual([]);
    expect(validateAction(second, { type: 'buy', seat: 0, pileId: 'test' })).toEqual({
      ok: false,
      reason: 'buy: empty pile: test',
    });
  });
});