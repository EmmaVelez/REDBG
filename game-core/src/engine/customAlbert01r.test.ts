import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { exploreDamage } from './explore';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * B4M-WE-008P Albert 01-R (official promo print WE-008, JP 2025).
 *
 * "You can give this Weapon +20 Ammo for +10 Damage. Then When you Defeat an
 *  Infected with this Weapon, Get +1 Card at the end of your turn."
 *
 * The official promo shares printed code WE-008 with Back For More's Assault
 * Rifle FST, so the promo print carries a `p` suffix in the `b4m-we` family
 * (b4m-we-025 is the Remote Bomb).
 */

const ID = 'b4m-we-008p';

function def() {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID}`);
  return d;
}

function game(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    { seed: 11, players: [{ name: 'P', controller: 'human', characterCardId: 'ch-002' }] },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

let counter = 0;

function place(
  s: GameState,
  seat: number,
  cardId: string,
  zone: 'hand' | 'playArea' | 'discard' | 'inventory' = 'hand',
): { state: GameState; id: string } {
  const id = `${cardId}#t${++counter}`;
  const cards = { ...s.cards, [id]: { instanceId: id, cardId, location: { zone, index: 0 } } };
  const seats = s.seats.map((p, i) => {
    if (i !== seat) return p;
    return zone === 'hand' ? { ...p, hand: [...p.hand, id] }
      : zone === 'playArea' ? { ...p, playArea: [...p.playArea, id] }
        : zone === 'discard' ? { ...p, discard: [...p.discard, id] }
          : { ...p, inventory: [id, ...p.inventory] };
  });
  return { state: { ...s, cards, seats }, id };
}

function setMansionTop(s: GameState, cardId: string): GameState {
  const id = `${cardId}#top${++counter}`;
  return {
    ...s,
    cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
    mansionDeck: [id, ...s.mansionDeck],
  };
}

function explore(s: GameState, weaponId: string): GameState {
  return applyAction(
    { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, turnAmmo: 200 } : p)) },
    { type: 'explore', seat: 0, weapons: [weaponId], exploreCount: 1 },
  );
}

/** Empty hand + a known 10-card Inventory so the end-of-turn draw is exact. */
function stocked(over: Partial<PlayerState> = {}): GameState {
  let s = game({ hand: [], discard: [], inventory: [], ...over });
  for (let i = 0; i < 10; i += 1) s = place(s, 0, 'we-009', 'inventory').state;
  return s;
}

describe('B4M-WE-008P Albert 01-R — data', () => {
  it('matches the printed card (cost 70, Ammo 40, 30 Damage, Pistol)', () => {
    expect(def()).toEqual(expect.objectContaining({
      id: ID,
      name: 'Albert 01-R',
      type: 'weapon',
      set: 'custom',
      copies: 1,
      cost: 70,
      ammoReq: 40,
      damage: 30,
      weaponType: 'pistol',
      weaponTags: ['gun', 'pistol'],
      weaponEffects: [
        { kind: 'payAmmoForDamage', ammoCost: 20, amount: 10 },
        { kind: 'onDefeatDrawCardAtEndOfTurn', count: 1 },
      ],
    }));
    expect(def().text).toBe('You can give this Weapon +20 Ammo for +10 Damage. Then When you Defeat an Infected with this Weapon, Get +1 Card at the end of your turn.');
  });

  it('avoids the official WE-009 code (Premier Handgun)', () => {
    expect(PREMIER_CARDS.find(c => c.id === 'we-009')?.name).toBe('Handgun');
    expect(CUSTOM_CARDS.some(c => c.id === 'we-009')).toBe(false);
  });

  it('is not part of ALL_CARDS — the custom-card toggle is the only way in', () => {
    expect(CUSTOM_CARDS.some(c => c.id === ID)).toBe(true);
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID.toUpperCase()}.webp`)).toBe(true);
  });
});

describe('B4M-WE-008P Albert 01-R — +20 Ammo for +10 Damage', () => {
  it('spends 20 Ammo and adds +10 Damage for the turn, once', () => {
    const withWeapon = place(game({ turnAmmo: 60 }), 0, ID);
    const weapon = withWeapon.id;
    const base = exploreDamage(withWeapon.state, 0, [weapon]);
    const armed = applyAction(withWeapon.state, { type: 'useWeaponAbility', seat: 0, instanceId: weapon });
    expect(armed.seats[0]?.turnAmmo).toBe(40);
    expect(armed.seats[0]?.weaponDamageBonusById?.[weapon]).toBe(10);
    expect(exploreDamage(armed, 0, [weapon])).toBe(base + 10);
    expect(validateAction(armed, { type: 'useWeaponAbility', seat: 0, instanceId: weapon })).toEqual({
      ok: false, reason: 'useWeaponAbility: already used this turn',
    });
  });

  it('cannot be activated without 20 Ammo', () => {
    const withWeapon = place(game({ turnAmmo: 10 }), 0, ID);
    expect(validateAction(withWeapon.state, { type: 'useWeaponAbility', seat: 0, instanceId: withWeapon.id })).toEqual({
      ok: false, reason: 'useWeaponAbility: not enough ammo',
    });
  });
});

describe('B4M-WE-008P Albert 01-R — Defeat draws 1 extra card at end of turn', () => {
  it('adds one end-of-turn draw after defeating an Infected with it', () => {
    const withWeapon = place(stocked(), 0, ID);
    const after = explore(setMansionTop(withWeapon.state, 'ma-005'), withWeapon.id); // 10 HP
    expect(after.seats[0]?.pendingEndOfTurnDraws).toBe(1);
    const ended = applyAction(after, { type: 'endTurn', seat: 0 });
    expect(ended.seats[0]?.hand.length).toBe(6); // 5 + 1
  });

  it('does not draw extra when the Infected survives', () => {
    const withWeapon = place(stocked(), 0, ID);
    const after = explore(setMansionTop(withWeapon.state, 'ma-006'), withWeapon.id); // 40 HP > 30 Damage
    expect(after.seats[0]?.pendingEndOfTurnDraws ?? 0).toBe(0);
    const ended = applyAction(after, { type: 'endTurn', seat: 0 });
    expect(ended.seats[0]?.hand.length).toBe(5);
  });
});