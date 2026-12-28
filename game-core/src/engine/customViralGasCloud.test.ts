import { describe, test, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { setup } from './game';
import { applyAction } from './actions';
import { outbreakTrapDamage } from './outbreak';
import { ALL_CARDS, OUTBREAK_PILES, OUTBREAK_MANSION } from '../data/cards';
import { CUSTOM_CARDS } from '../data/custom';
import type { GameState } from '../types';

/**
 * BFMM-003 Viral Gas Cloud — fan Mansion event printed MA-094 (that code
 * belongs to the official Mercenaries Los Ganados). Rules text: "When this
 * Event is Revealed, Remove it from the Game. The Exploring Character takes 10
 * Damage for each Action in their Play Area."
 */
const ID = 'bfmm-003';

const human = (name: string) => ({ name, controller: 'human' as const });

function game(): GameState {
  return setup(
    { seed: 7, players: [human('A'), human('B')], scenario: 'outbreak' },
    [...ALL_CARDS, ...CUSTOM_CARDS],
    OUTBREAK_PILES,
    OUTBREAK_MANSION,
  );
}

function withInstances(st: GameState, ids: readonly string[]): GameState {
  const cards = { ...st.cards };
  for (const id of ids) {
    const cardId = id.split('#')[0]!;
    cards[id] = { instanceId: id, cardId, location: { zone: 'hand', index: 0 } };
  }
  return { ...st, cards };
}

/** Give the seat weapons in hand, ammo, explores, and chosen Mansion tops. */
function rigExplore(
  st: GameState,
  seat: number,
  weapons: readonly string[],
  tops: readonly string[],
  explores = 1,
): GameState {
  const cards = { ...st.cards };
  for (const w of weapons) {
    const cardId = w.split('#')[0]!;
    cards[w] = { instanceId: w, cardId, location: { zone: 'hand', index: 0 } };
  }
  let mansionDeck = [...st.mansionDeck];
  for (const top of [...tops].reverse()) {
    mansionDeck = [top, ...mansionDeck.filter(id => id !== top)];
    const cardId = top.split('#')[0]!;
    cards[top] = { instanceId: top, cardId, location: { zone: 'mansionDeck', index: 0 } };
  }
  return {
    ...st,
    mansionDeck,
    cards,
    seats: st.seats.map((p, i) => (i === seat
      ? { ...p, hand: [...weapons, ...p.hand], turnAmmo: 90, exploresLeft: explores }
      : p)),
  };
}

describe('BFMM-003 Viral Gas Cloud — data', () => {
  test('definition matches the printed card', () => {
    const def = CUSTOM_CARDS.find(c => c.id === ID);
    expect(def).toBeDefined();
    expect(def?.name).toBe('Viral Gas Cloud');
    expect(def?.type).toBe('event');
    expect(def?.set).toBe('custom');
    expect(def?.copies).toBe(1);
    expect(def?.mansion).toBe(true);
    expect(def?.text).toBe(
      'When this Event is Revealed, Remove it from the Game. The Exploring Character takes 10 Damage for each Action in their Play Area.',
    );
    // The printed code MA-094 belongs to the official Mercenaries Los Ganados.
    expect(CUSTOM_CARDS.find(c => c.id === 'ma-094')).toBeUndefined();
    expect(existsSync(`src/data/CARD-ART/${ID.toUpperCase()}.webp`), ID).toBe(true);
  });

  test('damage helper: 10 per Action card, 0 for other cards', () => {
    const def = CUSTOM_CARDS.find(c => c.id === ID)!;
    expect(outbreakTrapDamage(def, ['weapon', 'action', 'ammunition'], 3)).toBe(30);
    expect(outbreakTrapDamage(def, ['weapon'], 0)).toBe(0);
    expect(outbreakTrapDamage(ALL_CARDS.find(c => c.id === 'ma-001')!, [], 3)).toBe(0);
  });
});

describe('BFMM-003 Viral Gas Cloud — explore reveal', () => {
  test('deals 10 per Action in the Play Area, then is removed from the game', () => {
    const base = withInstances(
      rigExplore(game(), 0, ['we-009#1'], [`${ID}#1`]),
      ['we-009#1', 'ac-001#1', 'ac-003#1'],
    );
    const rigged: GameState = {
      ...base,
      seats: base.seats.map(p => (p.seat === 0 ? { ...p, playArea: ['ac-001#1', 'ac-003#1'] } : p)),
    };
    const hpBefore = rigged.seats[0]!.hp;
    const after = applyAction(rigged, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    expect(after.seats[0]?.hp).toBe(Math.max(hpBefore - 20, 0));
    expect(after.removed).toContain(`${ID}#1`);
    expect(after.mansionDeck).not.toContain(`${ID}#1`);
    expect(after.prompts.filter(p => p.seat === 0)).toHaveLength(0);
  });

  test('an empty Play Area takes no damage but the event still leaves the game', () => {
    const base = withInstances(rigExplore(game(), 0, ['we-009#1'], [`${ID}#1`]), ['we-009#1']);
    const hpBefore = base.seats[0]!.hp;
    const after = applyAction(base, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    // The used weapon moved to the Play Area - it is not an Action card.
    expect(after.seats[0]?.hp).toBe(hpBefore);
    expect(after.removed).toContain(`${ID}#1`);
  });

  test('multi-explore applies the trap on the multi path too', () => {
    const base = withInstances(
      rigExplore(game(), 0, ['we-009#1', 'we-010#1'], [`${ID}#1`, `${ID}#2`], 2),
      ['we-009#1', 'we-010#1', 'ac-001#1'],
    );
    const rigged: GameState = {
      ...base,
      seats: base.seats.map(p => (p.seat === 0 ? { ...p, playArea: ['ac-001#1'] } : p)),
    };
    const hpBefore = rigged.seats[0]!.hp;
    const after = applyAction(rigged, {
      type: 'explore',
      seat: 0,
      weapons: ['we-009#1', 'we-010#1'],
      exploreCount: 2,
    });
    expect(after.seats[0]?.hp).toBe(Math.max(hpBefore - 20, 0));
    expect(after.removed).toContain(`${ID}#1`);
    expect(after.removed).toContain(`${ID}#2`);
  });
});
