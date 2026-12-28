import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardInstance, GameState, PlayerState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { CUSTOM_CARDS } from '../data/custom';
import {
  ALL_CARDS,
  STANDARD_MANSION_DECK,
  cardsForScenario,
  pilesForScenario,
} from '../data/cards';
import { exploreDamage } from './explore';

/**
 * CIT-003 Enhanced Ammo — fan ITEM print: cost 50, "trash on use",
 * "Choose one weapon, that weapon deals double damage this turn."
 *
 * Room-menu selection adds a stack of 5 to the Resource Area: the costed,
 * non-mansion custom gets its own `custom-CIT-003` pile in pilesForScenario
 * and `copies: 5` builds the stack (same mechanism as CIT-002 Lockpick).
 *
 * On play the player is prompted to choose one Weapon they have (hand, Play
 * Area, or attached to a Partner). The chosen weapon's printed Damage is
 * added again via weaponDamageBonusById — the same per-weapon "double Damage
 * this turn" modelling as Jim Chapman L1's coin flip — and clears at the
 * start of the seat's next turn. The printed "trash on use" follows the
 * Manny ruling: a trashed card returns to its Resource Area pile.
 */

const ID = 'CIT-003';
const PILE_ID = `custom-${ID}`;

function itemDef() {
  const d = CUSTOM_CARDS.find(c => c.id === ID);
  if (d === undefined) throw new Error(`missing ${ID} in CUSTOM_CARDS`);
  return d;
}

function game(over: Partial<PlayerState> = {}): GameState {
  const s = setup(
    {
      seed: 11,
      players: [
        { name: 'P', controller: 'human', characterCardId: 'ch-002' },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-003' },
      ],
    },
    cardsForScenario('firstTimer', { customCards: [ID] }),
    pilesForScenario('firstTimer', { customCards: [ID] }),
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

/** Move the first instance of `cardId` in the Resource Area pile to the hand. */
function takeFromPile(s: GameState, seat: number, pileId: string, cardId: string): { state: GameState; id: string } {
  const pile = s.marketPiles[pileId];
  if (pile === undefined) throw new Error(`no pile ${pileId}`);
  const id = pile.cards.find(pid => s.cards[pid]?.cardId === cardId);
  if (id === undefined) throw new Error(`${cardId} not in pile ${pileId}`);
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand' as const, index: 0, seat } } },
      marketPiles: { ...s.marketPiles, [pileId]: { pileId, cards: pile.cards.filter(pid => pid !== id) } },
      seats: s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p)),
    },
    id,
  };
}

let counter = 0;
/** Put a fresh weapon instance into the hand (or Play Area) with a unique id. */
function addWeapon(s: GameState, seat: number, cardId: string, zone: 'hand' | 'playArea' = 'hand'): { state: GameState; id: string } {
  const id = `${cardId}-ea${++counter}`;
  const inst: CardInstance = { instanceId: id, cardId, location: { zone, index: 0, seat } };
  return {
    state: {
      ...s,
      cards: { ...s.cards, [id]: inst },
      seats: s.seats.map((p, i) => (i === seat
        ? (zone === 'hand' ? { ...p, hand: [...p.hand, id] } : { ...p, playArea: [...p.playArea, id] })
        : p)),
    },
    id,
  };
}

describe('CIT-003 Enhanced Ammo — data', () => {
  it('matches the printed card', () => {
    expect(itemDef()).toEqual(expect.objectContaining({
      id: ID,
      name: 'Enhanced Ammo',
      type: 'item',
      set: 'custom',
      copies: 5,
      cost: 50,
      itemEffects: [{ kind: 'doubleWeaponDamageThisTurn' }],
    }));
    expect(itemDef().text).toBe('Choose one weapon, that weapon deals double damage this turn. Trash on use.');
    expect(itemDef().mansion).toBeUndefined();
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID}.webp`)).toBe(true);
  });

  it('is NOT part of ALL_CARDS — the room toggle is the only way in', () => {
    expect(ALL_CARDS.some(c => c.id === ID)).toBe(false);
    expect(cardsForScenario('firstTimer').some(c => c.id === ID)).toBe(false);
    expect(cardsForScenario('firstTimer', { customCards: [ID] }).some(c => c.id === ID)).toBe(true);
  });

  it('gets its OWN Resource Area pile of a stack of 5 and never enters the Mansion', () => {
    const piles = pilesForScenario('firstTimer', { customCards: [ID] });
    expect(piles.filter(p => p.cardIds.includes(ID))).toEqual([{ pileId: PILE_ID, cardIds: [ID] }]);

    const s = game();
    const dealt = s.marketPiles[PILE_ID]?.cards ?? [];
    expect(dealt).toHaveLength(5);
    expect(dealt.every(pid => s.cards[pid]?.cardId === ID)).toBe(true);
    expect(s.mansionDeck.some(mid => s.cards[mid]?.cardId === ID)).toBe(false);
  });
});

describe('CIT-003 Enhanced Ammo — use', () => {
  it('prompts for a weapon, then doubles that weapon’s damage this turn', () => {
    const { state, id } = takeFromPile(game(), 0, PILE_ID, ID);
    const withGun = addWeapon(state, 0, 'we-009');
    const gunId = withGun.id;
    const before = exploreDamage(withGun.state, 0, [gunId]);

    expect(validateAction(withGun.state, { type: 'playItem', seat: 0, instanceId: id })).toEqual({ ok: true });
    const afterPlay = applyAction(withGun.state, { type: 'playItem', seat: 0, instanceId: id });

    const prompt = afterPlay.prompts.find(p => p.payload?.kind === 'enhancedAmmoChooseWeapon');
    expect(prompt).toBeDefined();
    expect(prompt!.seat).toBe(0);
    expect(prompt!.options).toContain(gunId);

    const option = prompt!.options.indexOf(gunId);
    const afterChoice = applyAction(afterPlay, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option });
    expect(afterChoice.prompts.some(p => p.payload?.kind === 'enhancedAmmoChooseWeapon')).toBe(false);

    const def = CUSTOM_CARDS.find(c => c.id === 'we-009');
    expect(afterChoice.seats[0]?.weaponDamageBonusById?.[gunId]).toBe(def?.damage ?? 10);
    // The explore preview now sees the doubled weapon damage.
    expect(exploreDamage(afterChoice, 0, [gunId]) - before).toBe(def?.damage ?? 10);
  });

  it('returns the item to the bottom of its Resource Area pile (Manny trash ruling)', () => {
    const start = game();
    const pileBefore = start.marketPiles[PILE_ID]?.cards ?? [];
    const { state, id } = takeFromPile(start, 0, PILE_ID, ID);
    const withGun = addWeapon(state, 0, 'we-009');

    const afterPlay = applyAction(withGun.state, { type: 'playItem', seat: 0, instanceId: id });
    expect(afterPlay.seats[0]?.hand).not.toContain(id);
    expect(afterPlay.removed).not.toContain(id);
    const pileAfter = afterPlay.marketPiles[PILE_ID]?.cards ?? [];
    expect(pileAfter).toHaveLength(5);
    expect(pileAfter[pileAfter.length - 1]).toBe(id);
    expect(pileAfter.slice(0, -1)).toEqual(pileBefore.slice(1));
  });

  it('offers a weapon in the Play Area too', () => {
    const { state, id } = takeFromPile(game(), 0, PILE_ID, ID);
    const inPlay = addWeapon(state, 0, 'we-002', 'playArea');
    const afterPlay = applyAction(inPlay.state, { type: 'playItem', seat: 0, instanceId: id });
    const prompt = afterPlay.prompts.find(p => p.payload?.kind === 'enhancedAmmoChooseWeapon');
    expect(prompt).toBeDefined();
    expect(prompt!.options).toContain(inPlay.id);
  });

  it('raises no prompt and trashes the item when no weapon is available', () => {
    const { state, id } = takeFromPile(game(), 0, PILE_ID, ID);
    const afterPlay = applyAction(state, { type: 'playItem', seat: 0, instanceId: id });
    expect(afterPlay.prompts.some(p => p.payload?.kind === 'enhancedAmmoChooseWeapon')).toBe(false);
    expect(afterPlay.seats[0]?.hand).not.toContain(id);
    expect(afterPlay.marketPiles[PILE_ID]?.cards).toHaveLength(5);
  });

  it('the doubled weapon actually defeats an Infected it otherwise would not', () => {
    // ma-001: 20 Health / 10 Attack / 1 Decoration. we-009 (Handgun) deals 10.
    let s = game({ turnAmmo: 200, exploresLeft: 1 });
    const topId = 'ma-001#ea-top';
    s = {
      ...s,
      cards: { ...s.cards, [topId]: { instanceId: topId, cardId: 'ma-001', location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [topId, ...s.mansionDeck],
    };
    const ammo = takeFromPile(s, 0, PILE_ID, ID);
    const gun = addWeapon(ammo.state, 0, 'we-009');
    const played = applyAction(gun.state, { type: 'playItem', seat: 0, instanceId: ammo.id });
    const prompt = played.prompts.find(p => p.payload?.kind === 'enhancedAmmoChooseWeapon');
    expect(prompt).toBeDefined();
    const chosen = applyAction(played, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt!.id,
      option: prompt!.options.indexOf(gun.id),
    });
    const explored = applyAction(chosen, { type: 'explore', seat: 0, weapons: [gun.id], exploreCount: 1 });
    // 10 printed + 10 added = 20 >= 20 Health: defeated, +1 Decoration, no return damage.
    expect(explored.seats[0]?.decorations).toBe(1);
    expect(explored.seats[0]?.hp).toBe(chosen.seats[0]?.hp);
  });
});
