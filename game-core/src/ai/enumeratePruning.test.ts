import { describe, expect, it } from 'vitest';
import type { CardDef, CardInstance, GameState } from '../types';
import { setup, startTurn } from '../engine/game';
import { validateAction } from '../engine/validate';
import { explorableWeapons } from '../engine/weaponReuse';
import { enumerateLegalActions, type EnumerateOptions } from './enumerate';
import { BOT_ENUMERATE_OPTIONS, BOT_EXPLORE_PRUNING } from './bot';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * FLAGGED CHANGE (2026-12-05): bot Explore pruning is ON by default.
 *
 * These tests pin the flag and prove the pruned list is a safe subset: every
 * action still validates, every single Weapon is still explorable (including
 * Weapons past the old 10-subset cap), and the human/default list stays
 * exhaustive. If the change is reverted (`BOT_EXPLORE_PRUNING = 'none'`), the
 * flag assertion and the "prunes" assertions below should be updated together.
 */

// No `grantExplores` Weapons here: the counts below are exactly 2^n combos,
// one Explore each. (Grant-Explore cards add the all-in count variant.)
const WEAPONS = ['we-003', 'we-004', 'we-005', 'we-009', 'we-010', 'we-011', 'we-012', 'we-015', 'we-016'];

let counter = 0;

function make(weaponCount: number): { state: GameState; weapons: string[] } {
  counter += 1;
  const s = startTurn(setup(
    {
      seed: 5000 + counter,
      players: [
        { name: 'P0', controller: 'human', characterCardId: 'ch-002' },
        { name: 'P1', controller: 'human', characterCardId: 'ch-004' },
      ],
    },
    PREMIER_CARDS,
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  ));
  const cards: Record<string, CardInstance> = { ...s.cards };
  const weapons: string[] = [];
  for (let i = 0; i < weaponCount; i++) {
    const cardId = WEAPONS[i % WEAPONS.length]!;
    const id = `${cardId}#prune${counter}-${i}`;
    cards[id] = { instanceId: id, cardId, location: { zone: 'hand', index: i, seat: 0 } };
    weapons.push(id);
  }
  const defs: Record<string, CardDef> = {};
  for (const d of PREMIER_CARDS) defs[d.id] = d;
  return {
    weapons,
    state: {
      ...s,
      phase: 'main',
      activeSeat: 0,
      cardDefs: { ...s.cardDefs, ...defs },
      cards,
      seats: s.seats.map((p, i) => (i === 0
        ? { ...p, hand: weapons, inventory: [], discard: [], turnAmmo: 999, turnGold: 50, actionsLeft: 2, exploresLeft: 1, buysLeft: 1 }
        : p)),
    },
  };
}

function explores(state: GameState, options?: EnumerateOptions) {
  return enumerateLegalActions(state, 0, options).filter(a => a.type === 'explore');
}

describe('bot Explore pruning (flagged)', () => {
  it('is ON by default for bots', () => {
    expect(BOT_EXPLORE_PRUNING).toBe('frontier');
    expect(BOT_ENUMERATE_OPTIONS.explorePruning).toBe('frontier');
    expect(BOT_ENUMERATE_OPTIONS.maxExploreWeapons).toBe(6);
  });

  it('leaves the human/default enumeration exhaustive', () => {
    const { state } = make(6);
    const defaultExplores = explores(state);
    const botExplores = explores(state, BOT_ENUMERATE_OPTIONS);
    // The UI path keeps every subset (mask 0..2^6-1).
    expect(defaultExplores.length).toBe(64);
    expect(botExplores.length).toBeLessThan(30);
    expect(defaultExplores.length).toBeGreaterThan(botExplores.length * 2);
  });

  it('prunes to a small damage/cost frontier but keeps every action legal', () => {
    const { state } = make(8);
    const exhaustive = explores(state);
    const pruned = explores(state, BOT_ENUMERATE_OPTIONS);
    expect(exhaustive.length).toBe(256);
    expect(pruned.length).toBeLessThan(exhaustive.length / 5);
    for (const action of pruned) {
      expect(validateAction(state, action)).toEqual({ ok: true });
    }
  });

  it('still offers every single Weapon, including past the old 10-Weapon cap', () => {
    const { state } = make(11);
    const available = explorableWeapons(state, 0);
    expect(available).toHaveLength(11);
    const exhaustive = explores(state);
    const pruned = explores(state, BOT_ENUMERATE_OPTIONS);
    const last = available[10]!;

    // Historical 2^10 cap: the 11th Weapon could not be used at all.
    expect(exhaustive.every(a => !a.weapons.includes(last))).toBe(true);

    // The frontier includes a single-Weapon Explore for every Weapon.
    for (const id of available) {
      expect(pruned.some(a => a.weapons.length === 1 && a.weapons[0] === id)).toBe(true);
    }
    // And an unarmed Explore for forced-Explore / dead-end cases.
    expect(pruned.some(a => a.weapons.length === 0)).toBe(true);
  });

  it('topn also prunes and stays legal', () => {
    const { state } = make(10);
    const options: EnumerateOptions = { explorePruning: 'topn', maxExploreWeapons: 6, maxExploreCombos: 100 };
    const pruned = explores(state, options);
    expect(pruned.length).toBeLessThan(explores(state).length / 5);
    for (const action of pruned) {
      expect(validateAction(state, action)).toEqual({ ok: true });
    }
  });

  it('can be disabled per call by passing none', () => {
    const { state } = make(8);
    expect(explores(state, { explorePruning: 'none' })).toEqual(explores(state));
  });
});