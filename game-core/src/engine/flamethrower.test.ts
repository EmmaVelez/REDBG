import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { exploreDamage } from './explore';
import { exploreAmmoReq } from './ammo';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';
import { ALLIANCE_CARDS } from '../data/alliance';

/**
 * WE-024 Flamethrower (Alliance): "X = 5 times the number of cards in your
 * Discard Pile. No ammo." Its printed Damage is dynamic — it used to be stored
 * as a flat `damage: 0` with no effect, so the Weapon always dealt 0.
 */

let counter = 0;

function addHand(s: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#f${++counter}`;
  const cards = { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand' as const, index: 0 } } };
  const seats = s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p));
  return { state: { ...s, cards, seats }, id };
}

/** Fill the seat's Discard Pile with `count` plain Ammo cards. */
function addDiscard(s: GameState, seat: number, count: number): GameState {
  const ids: string[] = [];
  const cards = { ...s.cards };
  for (let i = 0; i < count; i++) {
    const id = `am-001#f${++counter}`;
    cards[id] = { instanceId: id, cardId: 'am-001', location: { zone: 'discard', index: 0, seat } };
    ids.push(id);
  }
  return { ...s, cards, seats: s.seats.map((p, i) => (i === seat ? { ...p, discard: [...p.discard, ...ids] } : p)) };
}

/** Put a specific Infected on top of the Mansion deck. */
function putOnTop(s: GameState, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#f${++counter}`;
  const cards = { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck' as const, index: 0 } } };
  return { state: { ...s, cards, mansionDeck: [id, ...s.mansionDeck] }, id };
}

function game(over: Partial<PlayerState> = {}): GameState {
  const s = startTurn(setup(
    {
      seed: 31,
      players: [
        { name: 'P', controller: 'human', characterCardId: 'ch-002' },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-003' },
      ],
    },
    [...PREMIER_CARDS, ...ALLIANCE_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  ));
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

describe('WE-024 Flamethrower data', () => {
  it('prints dynamic discard-pile damage and no Ammo Requirement', () => {
    const def = ALLIANCE_CARDS.find(c => c.id === 'we-024');
    expect(def).toEqual(expect.objectContaining({
      id: 'we-024',
      type: 'weapon',
      ammoReq: 0,
      damage: 0,
    }));
    expect(def?.text).toContain('discard pile');
  });
});

describe('WE-024 Flamethrower damage', () => {
  it('deals 5 per card in the exploring player’s Discard Pile (preview)', () => {
    const empty = addHand(game(), 0, 'we-024');
    expect(exploreDamage(empty.state, 0, [empty.id])).toBe(0);

    const seven = addHand(addDiscard(game(), 0, 7), 0, 'we-024');
    expect(exploreDamage(seven.state, 0, [seven.id])).toBe(35);
  });

  it('requires no Ammo', () => {
    const { state, id } = addHand(addDiscard(game({ turnAmmo: 0 }), 0, 3), 0, 'we-024');
    expect(exploreAmmoReq(state, 0, id, 1)).toBe(0);
    expect(validateAction(state, { type: 'explore', seat: 0, weapons: [id], exploreCount: 1 }).ok).toBe(true);
  });

  it('defeats a 50-Health Infected with 10 cards in the Discard Pile (50 Damage)', () => {
    const armed = addHand(addDiscard(game(), 0, 10), 0, 'we-024');
    const { state, id: infectedId } = putOnTop(armed.state, 'ma-026'); // Garrador, 50 HP
    expect(exploreDamage(state, 0, [armed.id])).toBe(50);

    const next = applyAction(state, { type: 'explore', seat: 0, weapons: [armed.id], exploreCount: 1 });
    expect(next.seats[0]?.attached).toContain(infectedId);
    expect(next.seats[0]?.decorations).toBe(4);
    expect(next.seats[0]?.hp).toBe(state.seats[0]?.hp); // a defeat deals no attack damage
    expect(next.seats[0]?.turnAmmo).toBe(state.seats[0]?.turnAmmo); // no Ammo spent
  });

  it('does not defeat it with 9 cards (45 Damage) — the pile size is read at use time', () => {
    const armed = addHand(addDiscard(game(), 0, 9), 0, 'we-024');
    const { state, id: infectedId } = putOnTop(armed.state, 'ma-026');
    expect(exploreDamage(state, 0, [armed.id])).toBe(45);

    const next = applyAction(state, { type: 'explore', seat: 0, weapons: [armed.id], exploreCount: 1 });
    expect(next.seats[0]?.attached ?? []).not.toContain(infectedId);
    expect(next.seats[0]?.decorations).toBe(0);
    expect(next.seats[0]?.hp).toBe((state.seats[0]?.hp ?? 0) - 40); // Garrador counterattacks
  });

  it('adds turn damage bonuses on top of the discard-pile damage', () => {
    // 9 cards = 45, +5 turn bonus = 50: enough to defeat the 50-HP Infected.
    const armed = addHand(addDiscard(game({ weaponDamageBonusThisTurn: 5 }), 0, 9), 0, 'we-024');
    const { state, id: infectedId } = putOnTop(armed.state, 'ma-026');
    expect(exploreDamage(state, 0, [armed.id])).toBe(50);

    const next = applyAction(state, { type: 'explore', seat: 0, weapons: [armed.id], exploreCount: 1 });
    expect(next.seats[0]?.attached).toContain(infectedId);
  });
});