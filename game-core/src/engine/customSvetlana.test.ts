import { describe, it, expect } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { exploreDamage } from './explore';
import { dealDamageToCharacter } from './mercenaries';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';
import { CUSTOM_CARDS } from '../data/custom';
import { OUTBREAK_CARDS } from '../data/outbreak';

/**
 * CC-003 SVETLANA BELIKOVA (fan character): 80 Health, Decoration gates 5/8.
 * - L1 "Whenever Svetlana would take damage, you may remove an XP to reduce it
 *   by 20." A held choice, settled through the shared damage-loss path. Wired at
 *   the two explore damage sites and the shared non-explore helper
 *   (`dealDamageToCharacter`).
 * - L2 "During your turn, you may remove an XP to have her deal an additional
 *   20 Damage this turn." A repeatable manual activation while XP remains.
 */

const L1 = 0;
const L2 = 1;

function build(characterCardId: string): GameState {
  const players = [
    { name: 'A', controller: 'human' as const, characterCardId },
    { name: 'B', controller: 'human' as const, characterCardId: 'ch-003' },
  ];
  return startTurn(setup(
    { seed: 7, players },
    [...PREMIER_CARDS, ...CUSTOM_CARDS, ...OUTBREAK_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  ));
}

function withSeat(s: GameState, seat: number, patch: Partial<PlayerState>): GameState {
  return { ...s, seats: s.seats.map((st, i) => (i === seat ? { ...st, ...patch } : st)) };
}

/** Register a fresh instance in `zone` and add it to that zone. */
function addCard(
  s: GameState,
  cardId: string,
  zone: 'hand' | 'mansionDeck',
  seat: number,
): { readonly state: GameState; readonly id: string } {
  const id = `${cardId}#sv${s.version}-${seat}-${zone}`;
  const state: GameState = {
    ...s,
    cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone, index: 0 } as const } },
    seats: zone === 'hand'
      ? s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p))
      : s.seats,
    mansionDeck: zone === 'mansionDeck' ? [id, ...s.mansionDeck] : s.mansionDeck,
  };
  return { state, id };
}

/** Explore the top of the Mansion (a 40 HP / 30 Damage Licker) with a Longbow. */
function rigExplore(over: Partial<PlayerState> = {}) {
  let s = withSeat(build('cc-003'), 0, {
    level: 1,
    hp: 80,
    actionsLeft: 3,
    exploresLeft: 2,
    xp: 1,
    ...over,
  });
  const infected = addCard(s, 'ma-006', 'mansionDeck', 0);
  s = infected.state;
  const weapon = addCard(s, 'we-002', 'hand', 0); // Longbow: 25 Damage, no Ammo
  s = weapon.state;
  const explored = applyAction(s, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
  return { explored, weaponId: weapon.id };
}

const xpPrompt = (s: GameState) => s.prompts.find(p => p.payload?.kind === 'xpDamageReduction');

describe('CC-003 Svetlana Belikova — card data', () => {
  it('is an 80-HP custom character with gates 5/8 and both ability kinds', () => {
    const c = CUSTOM_CARDS.find(x => x.id === 'cc-003');
    expect(c).toEqual(expect.objectContaining({
      id: 'cc-003',
      name: 'Svetlana Belikova',
      type: 'character',
      set: 'custom',
      maxHp: 80,
      level1At: 5,
      level2At: 8,
      abilities: [
        { kind: 'damageReductionForXp', amount: 20, level: 1 },
        { kind: 'xpForPlusDamageThisTurn', amount: 20, level: 2 },
      ],
    }));
  });

  it('has no abilities below the Level 1 gate', () => {
    const s = withSeat(build('cc-003'), 0, { level: 0 });
    const out = dealDamageToCharacter(s, 0, 30);
    expect(xpPrompt(out)).toBeUndefined();
    expect(out.seats[0]!.hp).toBe(s.seats[0]!.hp - 30);
  });
});

describe('CC-003 Svetlana L1 — XP damage reduction', () => {
  it('holds explore damage and offers the -20 for 1 XP', () => {
    const { explored } = rigExplore();
    expect(explored.seats[0]!.hp).toBe(80); // held at pre-damage Health
    const pr = xpPrompt(explored);
    expect(pr).toBeDefined();
    expect(pr!.payload?.loss).toBe('30');
    expect(pr!.payload?.amount).toBe('20');
    expect(pr!.options).toContain('Decline');
  });

  it('accepting reduces the loss by 20 and spends 1 XP', () => {
    const { explored } = rigExplore();
    const pr = xpPrompt(explored)!;
    const out = applyAction(explored, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 0 });
    expect(out.seats[0]!.hp).toBe(70); // 80 - (30 - 20)
    expect(out.seats[0]!.xp).toBe(1); // 1 starting + 1 explore reward - 1 paid
    expect(xpPrompt(out)).toBeUndefined();
  });

  it('declining applies the full loss and keeps the XP', () => {
    const { explored } = rigExplore();
    const pr = xpPrompt(explored)!;
    const out = applyAction(explored, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 1 });
    expect(out.seats[0]!.hp).toBe(50); // 80 - 30
    expect(out.seats[0]!.xp).toBe(2); // 1 starting + 1 explore reward
  });

  it('is not offered when the seat has no XP', () => {
    const { explored } = rigExplore({ xp: 0 });
    expect(xpPrompt(explored)).toBeUndefined();
    expect(explored.seats[0]!.hp).toBe(50);
  });

  it('covers non-explore damage through dealDamageToCharacter', () => {
    let s = withSeat(build('cc-003'), 0, { level: 1, hp: 80, xp: 1 });
    s = dealDamageToCharacter(s, 0, 30);
    expect(s.seats[0]!.hp).toBe(80);
    const pr = xpPrompt(s)!;
    expect(pr).toBeDefined();
    const out = applyAction(s, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 0 });
    expect(out.seats[0]!.hp).toBe(70); // 80 - (30 - 20)
    expect(out.seats[0]!.xp).toBe(0);
  });

  it('a declined lethal hit still downs her (the hold hides nothing)', () => {
    let s = withSeat(build('cc-003'), 0, { level: 1, hp: 25, xp: 1 });
    s = dealDamageToCharacter(s, 0, 30);
    const pr = xpPrompt(s)!;
    const out = applyAction(s, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 1 });
    expect(out.seats[0]!.hp).toBe(0);
    expect(out.seats[0]!.downed).toBe(true);
  });
});

describe('CC-003 Svetlana L2 — XP for +20 Damage this turn', () => {
  it('rejects the activation below Level 2', () => {
    const s = withSeat(build('cc-003'), 0, { level: 1, xp: 1 });
    expect(() => applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: L2 })).toThrow();
  });

  it('rejects the activation without XP', () => {
    const s = withSeat(build('cc-003'), 0, { level: 2, xp: 0 });
    expect(() => applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: L2 })).toThrow();
  });

  it('spends 1 XP for +20 Damage and is repeatable while XP remains', () => {
    let s = withSeat(build('cc-003'), 0, { level: 2, xp: 2, weaponDamageBonusThisTurn: 0 });
    s = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: L2 });
    expect(s.seats[0]!.xp).toBe(1);
    expect(s.seats[0]!.weaponDamageBonusThisTurn).toBe(20);

    s = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: L2 });
    expect(s.seats[0]!.xp).toBe(0);
    expect(s.seats[0]!.weaponDamageBonusThisTurn).toBe(40);

    // The +40 rides on the explore damage of any weapon.
    const weapon = addCard(s, 'we-002', 'hand', 0);
    s = weapon.state;
    expect(exploreDamage(s, 0, [weapon.id])).toBe(25 + 40);

    // Out of XP: no more activations.
    expect(() => applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: L2 })).toThrow();
  });
});

describe('CC-003 Svetlana — L1 stays active at Level 2', () => {
  it('still offers the XP reduction after leveling up', () => {
    let s = withSeat(build('cc-003'), 0, { level: 2, decorations: 8, hp: 80, xp: 1 });
    s = dealDamageToCharacter(s, 0, 30);
    const pr = xpPrompt(s)!;
    expect(pr).toBeDefined();
    const out = applyAction(s, { type: 'chooseOption', seat: 0, promptId: pr.id, option: 0 });
    expect(out.seats[0]!.hp).toBe(70); // 80 - (30 - 20)
    expect(out.seats[0]!.xp).toBe(0);
  });

  it('L1 is the first ability of the card', () => {
    const c = CUSTOM_CARDS.find(x => x.id === 'cc-003')!;
    expect(c.abilities?.[L1]?.kind).toBe('damageReductionForXp');
  });

  it('L2 is the second ability of the card', () => {
    const c = CUSTOM_CARDS.find(x => x.id === 'cc-003')!;
    expect(c.abilities?.[L2]?.kind).toBe('xpForPlusDamageThisTurn');
  });
});