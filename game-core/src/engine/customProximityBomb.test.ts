import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Action, GameState, PlayerState } from '../types';
import { setup, startTurnIfReady } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { explorableWeapons } from './weaponReuse';
import { enumerateLegalActions } from '../ai/enumerate';
import { CUSTOM_CARDS } from '../data/custom';
import { NIGHTMARE_CARDS } from '../data/nightmare';
import { FIRST_TIMER_PILES, PREMIER_CARDS, STANDARD_MANSION_DECK, pilesForScenario } from '../data/cards';

/**
 * CW-037 Proximity Bomb (fan weapon, Manny's scan).
 *
 * "The next time an Infected is Revealed or you are attacked, that player or
 * Infected takes 20 Damage. Trash this card. At end of turn this card stays
 * in play." Cost 50, Ammo Requirement 00, Damage 20, (EXPLOSIVE), own pile
 * of 5 in the Resource Area.
 *
 * Rulings implemented (see the card def comment in data/custom.ts): the Bomb
 * is PLACED in the Play Area via `playWeapon` (never spent as a Weapon), it
 * stays in play at the end of every turn until triggered, the reveal trigger
 * fires on the OWNER's Explore, and on an attack the ATTACKER takes the 20.
 */

const ID = 'cw-037';

function def() {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID}`);
  return d;
}

const POOL = [...PREMIER_CARDS, ...NIGHTMARE_CARDS, ...CUSTOM_CARDS];

function game(over: Partial<PlayerState> = {}, characterCardId = 'ch-002'): GameState {
  const s = setup(
    { seed: 11, players: [{ name: 'P', controller: 'human', characterCardId }] },
    POOL,
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

/** Two seats, the second an Infected Character so the Bomb can be attacked. */
function attackGame(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    {
      seed: 11,
      players: [
        { name: 'P', controller: 'human', characterCardId: 'ch-002' },
        { name: 'E', controller: 'human' },
      ],
    },
    POOL,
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

function exploreWithKnife(s: GameState, seat = 0): { state: GameState; knifeId: string } {
  const armed = place(s, seat, 'we-004');
  const knifeId = armed.id;
  const state = applyAction(armed.state, { type: 'explore', seat, weapons: [knifeId], exploreCount: 1 });
  return { state, knifeId };
}

describe('CW-037 Proximity Bomb — data', () => {
  it('matches the printed card', () => {
    expect(def()).toEqual(expect.objectContaining({
      id: ID,
      name: 'Proximity Bomb',
      type: 'weapon',
      set: 'custom',
      copies: 5,
      cost: 50,
      ammoReq: 0,
      damage: 20,
      weaponType: 'explosive',
      weaponTags: ['explosive'],
      weaponEffects: [{ kind: 'proximityBombTrap', amount: 20 }],
    }));
    expect(def().text).toBe('The next time an Infected is Revealed or you are attacked, that player or Infected takes 20 Damage. Trash this card. At end of turn this card stays in play.');
  });

  it('gets its OWN Resource Area pile of 5', () => {
    const piles = pilesForScenario('firstTimer', { customCards: [ID] });
    const pile = piles.find(p => p.pileId === `custom-${ID}`);
    expect(pile).toBeDefined();
    expect(pile!.cardIds).toEqual([ID]);
    // ...and it does not also fold into any scenario pile.
    expect(piles.filter(p => p.cardIds.includes(ID))).toHaveLength(1);

    const s = setup(
      { seed: 3, players: [{ name: 'A', controller: 'human' }, { name: 'B', controller: 'human' }] },
      POOL,
      piles,
      STANDARD_MANSION_DECK,
    );
    const dealt = s.marketPiles[`custom-${ID}`]?.cards ?? [];
    expect(dealt).toHaveLength(5);
    expect(dealt.every(id => s.cards[id]?.cardId === ID)).toBe(true);
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID.toUpperCase()}.webp`)).toBe(true);
  });
});

describe('CW-037 Proximity Bomb — placing it', () => {
  it('moves hand -> Play Area unused, with no held-weapon ledger entry', () => {
    const { state, id } = place(game({ level: 1 }), 0, ID);
    const placed = applyAction(state, { type: 'playWeapon', seat: 0, instanceId: id });
    expect(placed.seats[0]?.hand).not.toContain(id);
    expect(placed.seats[0]?.playArea).toContain(id);
    expect(placed.seats[0]?.heldWeaponTurns?.[id]).toBeUndefined();
  });

  it('stays in play at the end of the turn — and the turn after', () => {
    const { state, id } = place(game({ level: 1 }), 0, ID);
    const placed = applyAction(state, { type: 'playWeapon', seat: 0, instanceId: id });
    const ended1 = startTurnIfReady(placed, applyAction(placed, { type: 'endTurn', seat: 0 }));
    expect(ended1.seats[0]?.playArea).toContain(id);
    expect(ended1.seats[0]?.discard).not.toContain(id);
    expect(ended1.removed).not.toContain(id);

    const ended2 = startTurnIfReady(ended1, applyAction(ended1, { type: 'endTurn', seat: 0 }));
    expect(ended2.seats[0]?.playArea).toContain(id);
    expect(ended2.removed).not.toContain(id);
  });

  it('cannot be spent as an Explore Weapon from hand', () => {
    const { state, id } = place(game({ level: 1, turnAmmo: 100 }), 0, ID);
    expect(explorableWeapons(state, 0)).not.toContain(id);
    const v = validateAction(state, { type: 'explore', seat: 0, weapons: [id], exploreCount: 1 });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.reason).toContain('placed in the Play Area');
    // But placing it IS enumerated for the bots/UI.
    const actions: Action[] = [...enumerateLegalActions(state, 0)];
    expect(actions.some(a => a.type === 'playWeapon' && a.instanceId === id)).toBe(true);
  });

  it('does not trigger on a non-Infected reveal', () => {
    const base = place(game({ level: 1, hp: 80, turnAmmo: 0 }), 0, ID, 'playArea');
    const top = setMansionTop(base.state, 'ev-001'); // Zombie Grab event
    const { state } = exploreWithKnife(top.state);
    expect(state.seats[0]?.playArea).toContain(base.id);
    expect(state.removed).not.toContain(base.id);
  });
});

describe('CW-037 Proximity Bomb — reveal trigger', () => {
  it('adds 20 to the owner\'s battle and trashes itself (not enough vs 30 HP)', () => {
    const base = place(game({ level: 1, hp: 80, turnAmmo: 0 }), 0, ID, 'playArea');
    const top = setMansionTop(base.state, 'ma-067'); // Neptune: 30 HP, 10 attack
    const { state } = exploreWithKnife(top.state);
    // Knife 5 + Bomb 20 = 25 < 30: not defeated, explorer takes 10.
    expect(state.seats[0]?.hp).toBe(70);
    expect(state.seats[0]?.attached).not.toContain(top.id);
    expect(state.seats[0]?.playArea).not.toContain(base.id);
    expect(state.removed).toContain(base.id);
  });

  it('defeats a 15-HP Infected the Knife alone could not', () => {
    const base = place(game({ level: 1, hp: 80, turnAmmo: 0 }), 0, ID, 'playArea');
    const top = setMansionTop(base.state, 'ma-059'); // Militia (Flail): 15 HP
    const { state } = exploreWithKnife(top.state);
    expect(state.seats[0]?.hp).toBe(80);
    expect(state.seats[0]?.attached).toContain(top.id);
    expect(state.seats[0]?.playArea).not.toContain(base.id);
    expect(state.removed).toContain(base.id);
  });

  it('does not fire on ANOTHER player\'s Explore', () => {
    const two = attackGame({ level: 1, hp: 80, turnAmmo: 0 });
    const bomb = place(two, 1, ID, 'playArea'); // seat 1's Bomb
    const top = setMansionTop(bomb.state, 'ma-059'); // 15 HP; seat 0's Knife deals 5
    const { state } = exploreWithKnife(top.state, 0);
    expect(state.seats[0]?.attached).not.toContain(top.id); // Bomb did not help seat 0
    expect(state.seats[1]?.playArea).toContain(bomb.id);
    expect(state.removed).not.toContain(bomb.id);
  });
});

describe('CW-037 Proximity Bomb — attack trigger', () => {
  it('the attacker takes 20 when the owner is attacked, and the Bomb is trashed', () => {
    const base = attackGame({ level: 1, hp: 100, turnAmmo: 100 });
    const bomb = place(base, 1, ID, 'playArea'); // target seat 1 has the Bomb armed
    const gun = place(bomb.state, 0, 'we-009'); // Handgun: 10 damage
    const after = applyAction(gun.state, {
      type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: gun.id,
    });
    expect(after.seats[1]?.hp).toBe(90); // the Handgun hit landed
    expect(after.seats[0]?.hp).toBe(80); // ...and the Bomb dealt 20 back
    expect(after.seats[1]?.playArea).not.toContain(bomb.id);
    expect(after.removed).toContain(bomb.id);
  });
});
