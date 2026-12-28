import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { canReuseWeapon, explorableWeapons, isHeldWeaponDue } from './weaponReuse';
import { CUSTOM_CARDS } from '../data/custom';
import { ALLIANCE_CARDS } from '../data/alliance';
import { OUTBREAK_CARDS } from '../data/outbreak';
import { FIRST_TIMER_PILES, PREMIER_CARDS, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * B4M-WE-025 Remote Bomb (Back For More WE-025, JP 2025 "not for sale").
 *
 * "(TRASH ONCE USED) When you put this Weapon into your Play Area, you can
 *  choose not to use it this turn. In that case, do not Discard it at the end
 *  of your turn & you must use it next turn."
 *
 * The printed code WE-025 is the OFFICIAL Outbreak card, so the expanded
 * card lives in the `b4m` prefixed family and the official card stays
 * untouched.
 */

const ID = 'b4m-we-025';

function def() {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID}`);
  return d;
}

function game(over: Partial<PlayerState> = {}, characterCardId = 'ch-002'): GameState {
  const s = setup(
    { seed: 11, players: [{ name: 'P', controller: 'human', characterCardId }] },
    [...PREMIER_CARDS, ...ALLIANCE_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

/** Two seats, the second an Infected Character so the Bomb can Attack it. */
function attackGame(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    {
      seed: 11,
      players: [
        { name: 'P', controller: 'human', characterCardId: 'ch-002' },
        { name: 'E', controller: 'human' },
      ],
    },
    [...PREMIER_CARDS, ...ALLIANCE_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return {
    ...s,
    seats: s.seats.map((p, i) => (i === 0
      ? { ...p, ...over }
      : { ...p, isInfectedCharacter: true, hp: 100, maxHp: 100 })),
  };
}

let counter = 0;

function place(
  s: GameState,
  seat: number,
  cardId: string,
  zone: 'hand' | 'playArea' | 'discard' = 'hand',
): { state: GameState; id: string } {
  const id = `${cardId}#t${++counter}`;
  const cards = { ...s.cards, [id]: { instanceId: id, cardId, location: { zone, index: 0 } } };
  const seats = s.seats.map((p, i) => {
    if (i !== seat) return p;
    return zone === 'hand' ? { ...p, hand: [...p.hand, id] }
      : zone === 'playArea' ? { ...p, playArea: [...p.playArea, id] }
        : { ...p, discard: [...p.discard, id] };
  });
  return { state: { ...s, cards, seats }, id };
}

function setMansionTop(s: GameState, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#top${++counter}`;
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...s.mansionDeck],
    },
    id,
  };
}

/** Put the Bomb straight into the Play Area as if it had been held on turn 0. */
function heldOnEarlierTurn(s: GameState): { state: GameState; id: string } {
  const p = place(s, 0, ID, 'playArea');
  return {
    state: {
      ...p.state,
      turnNumber: 1,
      seats: p.state.seats.map((x, i) => (i === 0
        ? { ...x, heldWeaponTurns: { [p.id]: 0 }, exploresLeft: 1, turnAmmo: 0 }
        : x)),
    },
    id: p.id,
  };
}

describe('B4M-WE-025 Remote Bomb — data', () => {
  it('matches the printed card', () => {
    expect(def()).toEqual(expect.objectContaining({
      id: ID,
      name: 'Remote Bomb',
      type: 'weapon',
      set: 'custom',
      copies: 1,
      cost: 50,
      ammoReq: 0,
      damage: 25,
      weaponType: 'explosive',
      weaponTags: ['explosive'],
      weaponEffects: [{ kind: 'holdInsteadOfUseThisTurn' }],
    }));
    expect(def().text).toBe('(TRASH ONCE USED) When you put this Weapon into your Play Area, you can choose not to use it this turn. In that case, do not Discard it at the end of your turn & you must use it next turn.');
  });

  it('avoids the official WE-026 code (Outbreak Standard Sidearm)', () => {
    expect(CUSTOM_CARDS.some(c => c.id === ID)).toBe(true);
    expect(CUSTOM_CARDS.some(c => c.id === 'we-026')).toBe(false);
    expect(OUTBREAK_CARDS.find(c => c.id === 'we-026')?.name).toBe('Standard Sidearm');
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID.toUpperCase()}.webp`)).toBe(true);
  });
});

describe('B4M-WE-025 Remote Bomb — holding it', () => {
  it('moves it from hand to the Play Area unused and records the turn', () => {
    const { state, id } = place(game({ level: 1 }), 0, ID);
    const held = applyAction(state, { type: 'playWeapon', seat: 0, instanceId: id });
    expect(held.seats[0]?.hand).not.toContain(id);
    expect(held.seats[0]?.playArea).toContain(id);
    expect(held.seats[0]?.heldWeaponTurns?.[id]).toBe(state.turnNumber);
    expect(held.seats[0]?.playArea).toHaveLength((state.seats[0]?.playArea.length ?? 0) + 1);
  });

  it('cannot be used on the turn it was held', () => {
    const { state, id } = place(game({ level: 1 }), 0, ID);
    const held = applyAction(state, { type: 'playWeapon', seat: 0, instanceId: id });
    expect(canReuseWeapon(held, 0, id)).toBe(false);
    expect(explorableWeapons(held, 0)).not.toContain(id);
    expect(validateAction(held, { type: 'explore', seat: 0, weapons: [id], exploreCount: 1 }).ok).toBe(false);
  });

  it('rejects every other weapon for playWeapon', () => {
    const { state, id } = place(game({ level: 1 }), 0, 'we-004');
    expect(validateAction(state, { type: 'playWeapon', seat: 0, instanceId: id })).toEqual({
      ok: false,
      reason: 'playWeapon: this weapon cannot be held',
    });
  });

  it('is NOT discarded at the end of the turn it was held', () => {
    const { state, id } = place(game({ level: 1 }), 0, ID);
    const held = applyAction(state, { type: 'playWeapon', seat: 0, instanceId: id });
    const ended = applyAction(held, { type: 'endTurn', seat: 0 });
    expect(ended.seats[0]?.playArea).toContain(id);
    expect(ended.seats[0]?.discard).not.toContain(id);
    expect(ended.removed).not.toContain(id);
    expect(ended.turnNumber).toBe(held.turnNumber + 1);
  });
});

describe('B4M-WE-025 Remote Bomb — must use it next turn', () => {
  it('is usable from the Play Area on the following turn', () => {
    const { state, id } = heldOnEarlierTurn(game({ level: 1 }));
    expect(isHeldWeaponDue(state, 0, id)).toBe(true);
    expect(canReuseWeapon(state, 0, id)).toBe(true);
    expect(explorableWeapons(state, 0)).toContain(id);
  });

  it('blocks endTurn until the held Bomb is used', () => {
    const { state } = heldOnEarlierTurn(game({ level: 1 }));
    expect(validateAction(state, { type: 'endTurn', seat: 0 })).toEqual({
      ok: false,
      reason: 'endTurn: must use the held Weapon first (Remote Bomb)',
    });
  });

  it('makes every Explore include the held Bomb', () => {
    const { state } = heldOnEarlierTurn(game({ level: 1 }));
    expect(validateAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 }).ok).toBe(false);
    const top = setMansionTop(state, 'ma-005');
    expect(validateAction(top.state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 })).toEqual({
      ok: false,
      reason: expect.stringContaining('must use the held Weapon first'),
    });
  });

  it('trashes it once used (normal Explosive rule) and clears the held marker', () => {
    const { state, id } = heldOnEarlierTurn(game({ level: 1, hp: 80, turnAmmo: 0 }));
    const top = setMansionTop(state, 'ma-005');
    const after = applyAction(top.state, { type: 'explore', seat: 0, weapons: [id], exploreCount: 1 });
    expect(after.removed).toContain(id);
    expect(after.seats[0]?.playArea).not.toContain(id);
    expect(after.seats[0]?.discard).not.toContain(id);
    expect(after.seats[0]?.heldWeaponTurns?.[id]).toBeUndefined();
    expect(validateAction(after, { type: 'endTurn', seat: 0 }).ok).toBe(true);
  });

  it('Jill L2 sends the used Bomb to the discard pile instead of trashing it', () => {
    const { state, id } = heldOnEarlierTurn(game({ level: 2 }, 'ch-009'));
    const top = setMansionTop(state, 'ma-005');
    const after = applyAction(top.state, { type: 'explore', seat: 0, weapons: [id], exploreCount: 1 });
    expect(after.seats[0]?.discard).toContain(id);
    expect(after.removed).not.toContain(id);
    expect(after.seats[0]?.heldWeaponTurns?.[id]).toBeUndefined();
  });

  it('Grenade Launcher (WE-018) also sends the used Bomb to discard', () => {
    const base = heldOnEarlierTurn(game({ level: 1, hp: 80, turnAmmo: 0 }));
    const launcher = place(base.state, 0, 'we-018');
    const top = setMansionTop(launcher.state, 'ma-005');
    const after = applyAction(top.state, {
      type: 'explore', seat: 0, weapons: [base.id, launcher.id], exploreCount: 1,
    });
    expect(after.seats[0]?.discard).toContain(base.id);
    expect(after.removed).not.toContain(base.id);
    expect(after.seats[0]?.heldWeaponTurns?.[base.id]).toBeUndefined();
  });

  it('cannot be used to Attack on the turn it was held', () => {
    const { state, id } = place(attackGame({ level: 1 }), 0, ID);
    const held = applyAction(state, { type: 'playWeapon', seat: 0, instanceId: id });
    expect(validateAction(held, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: id })).toEqual({
      ok: false,
      reason: 'attack: this Weapon is held until next turn',
    });
  });

  it('can Attack with it on the following turn and is trashed after use', () => {
    const base = heldOnEarlierTurn(attackGame({ level: 1 }));
    const after = applyAction(base.state, {
      type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: base.id,
    });
    expect(after.removed).toContain(base.id);
    expect(after.seats[0]?.playArea).not.toContain(base.id);
    expect(after.seats[0]?.heldWeaponTurns?.[base.id]).toBeUndefined();
  });
});