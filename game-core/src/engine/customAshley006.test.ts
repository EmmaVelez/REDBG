import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { enumerateLegalActions } from '../ai/enumerate';
import { characterAbilities } from './abilities';
import type { CardDef, CardInstance, GameState } from '../types';

/**
 * cu-006 Ashley Graham (WIP alternative print).
 *
 * L1 (0 Decorations): Ashley cannot use Weapons or Explore, a random
 * CHARACTER named "Leon S. Kennedy" becomes her Partner at the start of the
 * game, and Damage done to Leon is split with Ashley.
 * L2 (8): at the beginning of her turn, +1 Action and +1 Buy.
 */

let counter = 0;

function base(): GameState {
  counter += 1;
  return setup({
    seed: 300 + counter,
    players: [
      { name: 'Ashley', controller: 'human', characterCardId: 'cu-006' },
      { name: 'Foe', controller: 'human', characterCardId: 'ch-004' },
    ],
  }, [...PREMIER_CARDS, ...CUSTOM_CARDS], FIRST_TIMER_PILES, STANDARD_MANSION_DECK);
}

function addInstance(s: GameState, cardId: string, zone: 'hand' | 'mansionDeck'): { state: GameState; id: string } {
  const def = [...PREMIER_CARDS, ...CUSTOM_CARDS].find(c => c.id === cardId);
  if (def === undefined) throw new Error(`unknown card ${cardId}`);
  counter += 1;
  const id = `${cardId}#z${counter}`;
  const cards: Record<string, CardInstance> = {
    ...s.cards,
    [id]: { instanceId: id, cardId, location: { zone, index: 0, seat: 0 } },
  };
  const cardDefs: Record<string, CardDef> = { ...s.cardDefs, [cardId]: def };
  return {
    state: {
      ...s,
      cards,
      cardDefs,
      ...(zone === 'mansionDeck' ? { mansionDeck: [id, ...s.mansionDeck] } : {}),
    },
    id,
  };
}

describe('cu-006 Ashley Graham data', () => {
  it('matches the print: 60 Health, gates 0 / 8, L1 setup + split, L2 action/buy', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'cu-006');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Ashley Graham');
    expect(def!.type).toBe('character');
    expect(def!.maxHp).toBe(60);
    expect(def!.level1At).toBe(0);
    expect(def!.level2At).toBe(8);
    expect(def!.abilities?.map(a => a.kind)).toEqual([
      'cannotUseWeapons',
      'setupNamedPartner',
      'splitPartnerDamageWithMain',
      'turnStartPlusAction',
      'plusBuyPassive',
    ]);
    expect(existsSync('src/data/CARD-ART/CU-006.webp')).toBe(true);
  });
});

describe('cu-006 setup', () => {
  it('assigns a random "Leon S. Kennedy" Partner even without Partner Mode', () => {
    const s = base();
    const seat = s.seats[0]!;
    expect(seat.partnerInstanceId).toBeDefined();
    const partnerDef = s.cardDefs[s.cards[seat.partnerInstanceId!]!.cardId]!;
    expect(partnerDef.name).toBe('Leon S. Kennedy');
    expect(['ch-002', 'ch-018', 'lk-001']).toContain(partnerDef.id);
    expect(seat.partnerHp).toBe(partnerDef.maxHp);
    expect(seat.partnerMaxHp).toBe(partnerDef.maxHp);
  });

  it('does not let Ashley lead an Explore but lets Leon lead one', () => {
    let s = base();
    const knife = addInstance(s, 'we-004', 'hand');
    s = knife.state;
    s = {
      ...s,
      phase: 'main',
      activeSeat: 0,
      seats: s.seats.map((p, i) => (i === 0
        ? { ...p, partnerAttached: [knife.id], exploresLeft: 1, turnAmmo: 100, actionsLeft: 1, level: 1 }
        : p)),
    };
    expect(characterAbilities(s, 0).some(a => a.kind === 'cannotUseWeapons')).toBe(true);

    const mainLed = validateAction(s, { type: 'explore', seat: 0, weapons: [knife.id], exploreCount: 1 });
    expect(mainLed.ok).toBe(false);

    const partnerLed = validateAction(s, { type: 'explore', seat: 0, weapons: [knife.id], exploreCount: 1, leader: 'partner' });
    expect(partnerLed.ok).toBe(true);

    const legal = enumerateLegalActions(s, 0).filter(a => a.type === 'explore');
    expect(legal.some(a => a.type === 'explore' && a.leader === 'partner' && a.weapons.includes(knife.id))).toBe(true);
  });

  it('cannot use a hand weapon; only a weapon attached to Leon is selectable', () => {
    let s = base();
    const handGun = addInstance(s, 'we-004', 'hand');
    s = handGun.state;
    const partnerGun = addInstance(s, 'we-004', 'hand');
    s = partnerGun.state;
    s = {
      ...s,
      phase: 'main',
      activeSeat: 0,
      seats: s.seats.map((p, i) => (i === 0
        ? { ...p, hand: [handGun.id], partnerAttached: [partnerGun.id], exploresLeft: 1, turnAmmo: 100, actionsLeft: 1, level: 1 }
        : p)),
    };

    // Hand weapon is forbidden (Ashley cannot use Weapons).
    expect(validateAction(s, { type: 'explore', seat: 0, weapons: [handGun.id], exploreCount: 1, leader: 'partner' }).ok).toBe(false);
    // Partner-attached weapon is allowed.
    expect(validateAction(s, { type: 'explore', seat: 0, weapons: [partnerGun.id], exploreCount: 1, leader: 'partner' }).ok).toBe(true);

    // The UI/AI weapon pool must only offer the partner-attached weapon.
    const legal = enumerateLegalActions(s, 0).filter(a => a.type === 'explore') as Array<{ weapons: readonly string[]; leader?: string }>;
    const weaponIds = [...new Set(legal.flatMap(a => [...a.weapons]))];
    expect(weaponIds).toContain(partnerGun.id);
    expect(weaponIds).not.toContain(handGun.id);
  });
});

describe('cu-006 split damage', () => {
  it('splits an Infected hit on Leon evenly: Leon rounds up, Ashley rounds down', () => {
    let s = base();
    const knife = addInstance(s, 'we-004', 'hand');
    s = knife.state;
    const licker = addInstance(s, 'ma-006', 'mansionDeck');
    s = licker.state;
    const partnerHpBefore = s.seats[0]!.partnerHp!;
    const mainHpBefore = s.seats[0]!.hp;
    s = {
      ...s,
      phase: 'main',
      activeSeat: 0,
      seats: s.seats.map((p, i) => (i === 0
        ? { ...p, partnerAttached: [knife.id], exploresLeft: 1, turnAmmo: 100, actionsLeft: 1, level: 1 }
        : p)),
    };

    s = applyAction(s, { type: 'explore', seat: 0, weapons: [knife.id], exploreCount: 1, leader: 'partner' });

    // Licker: 30 Damage -> 15 to Leon, 15 to Ashley.
    expect(s.seats[0]!.partnerHp).toBe(partnerHpBefore - 15);
    expect(s.seats[0]!.hp).toBe(mainHpBefore - 15);
  });
});

describe('cu-006 turn start', () => {
  function start(level: 1 | 2, decorations: number): GameState {
    const s = base();
    return startTurn({
      ...s,
      phase: 'main',
      activeSeat: 0,
      seats: s.seats.map((p, i) => (i === 0 ? { ...p, level, decorations } : p)),
    });
  }

  it('gives no extra Action or Buy at L1', () => {
    const s = start(1, 0);
    expect(s.seats[0]!.actionsLeft).toBe(1);
    expect(s.seats[0]!.buysLeft).toBe(1);
  });

  it('gives +1 Action and +1 Buy at L2', () => {
    const s = start(2, 8);
    expect(s.seats[0]!.actionsLeft).toBe(2);
    expect(s.seats[0]!.buysLeft).toBe(2);
  });
});
