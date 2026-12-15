import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { exploreDamage } from './explore';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * CW-005 Combat Knife (fan): "Whenever an Infected with 40 or more Health is
 * Revealed, this Weapon Gets +5 Damage."
 *
 * The bonus depends on the revealed card, so it is applied at resolution time
 * (computeDamage) rather than while the weapon list is built. Both the single-
 * and multi-Explore reducers feed the revealed Health values in.
 */

let counter = 0;

function game(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    { seed: 13, players: [{ name: 'P', controller: 'human', characterCardId: 'ch-002' }] },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

function place(s: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#cw005${++counter}`;
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand', index: 0 } } },
      seats: s.seats.map((p, i) => (i !== seat ? p : { ...p, hand: [...p.hand, id] })),
    },
    id,
  };
}

function setMansionTop(s: GameState, cardId: string, hp: number): { state: GameState; id: string } {
  const id = `${cardId}#cwtop${++counter}`;
  const cardDefs = { ...s.cardDefs, [cardId]: { ...s.cardDefs[cardId], hp } as typeof s.cardDefs[string] };
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      cardDefs,
      mansionDeck: [id, ...s.mansionDeck],
    },
    id,
  };
}

function explore(hp: number) {
  // +25 from a turn bonus so the 40-Health case flips from 35 (failure) to
  // 40 (defeat) purely because of the Combat Knife's +5.
  let s = game({ level: 1, hp: 80, turnAmmo: 200, exploresLeft: 2, weaponDamageBonusThisTurn: 25 });
  const w = place(s, 0, 'cw-005');
  s = w.state;
  const top = setMansionTop(s, 'ma-005', hp);
  s = top.state;
  const preview = exploreDamage(s, 0, [w.id]);
  const explored = applyAction(s, { type: 'explore', seat: 0, weapons: [w.id], exploreCount: 1 });
  return { explored, weaponId: w.id, revealedId: top.id, preview };
}

describe('CW-005 Combat Knife — data', () => {
  it('carries the printed effect and stats', () => {
    expect(CUSTOM_CARDS.find(c => c.id === 'cw-005')).toEqual(expect.objectContaining({
      id: 'cw-005', name: 'Combat Knife', cost: 40, ammoReq: 0, damage: 10,
      weaponTags: ['melee', 'knife'],
      weaponEffects: [{ kind: 'plusDamageIfRevealedInfectedHpAtLeast', threshold: 40, amount: 5 }],
    }));
  });
});

describe('CW-005 Combat Knife — 40+ Health reveal', () => {
  it('adds +5 at resolution, turning a 35-damage hit into a defeat of a 40 HP Infected', () => {
    const { explored, revealedId } = explore(40);
    // 10 printed + 25 turn bonus + 5 Combat Knife = 40 >= 40.
    expect(explored.seats[0]?.attached).toContain(revealedId);
  });

  it('does not add the bonus below 40 Health', () => {
    const { explored, revealedId } = explore(39);
    // 10 + 25 = 35 < 39, so the Infected survives.
    expect(explored.seats[0]?.attached ?? []).not.toContain(revealedId);
  });

  it('the explore picker preview includes the bonus', () => {
    expect(explore(40).preview).toBe(40);
    expect(explore(39).preview).toBe(35);
  });
});