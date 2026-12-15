import { describe, expect, it } from 'vitest';
import type { GameState } from '../types';
import { setup } from './game';
import { applyAction } from './actions';
import { CUSTOM_CARDS } from '../data/custom';
import { PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * CE-008 Low on Ammo (mansion attachment):
 * "Players may use 'Pistol' Weapons without paying their ammo cost if they do
 * Trash them at the end of the turn. Ammunition cards grant 10 less Ammo."
 *
 * The free route is a CHOICE, so an Explore that uses a Pistol parks BEFORE any
 * Ammo is charged and asks: free (0 Ammo, Trash the Pistols at end of turn) or
 * paid (printed Ammo, keep the Pistols).
 */

let counter = 0;

function game(turnAmmo: number): GameState {
  const s = setup(
    { seed: 17, players: [{ name: 'P', controller: 'human', characterCardId: 'ch-002' }] },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  // Low on Ammo is active as a Mansion attachment.
  const attId = `ce-008#att${++counter}`;
  return {
    ...s,
    cards: { ...s.cards, [attId]: { instanceId: attId, cardId: 'ce-008', location: { zone: 'supply', index: 0 } } },
    mansionAttachments: [attId],
    seats: s.seats.map((p, i) => (i === 0 ? { ...p, turnAmmo } : p)),
  };
}

function withPistol(s: GameState): { state: GameState; pistolId: string } {
  const pistolId = `we-009#p${++counter}`;
  const state: GameState = {
    ...s,
    cards: { ...s.cards, [pistolId]: { instanceId: pistolId, cardId: 'we-009', location: { zone: 'hand', index: 0 } } },
    seats: s.seats.map((p, i) => (i === 0 ? { ...p, hand: [...p.hand, pistolId] } : p)),
    // A 10-HP Infected so the Handgun (10 Damage) defeats it.
    cardDefs: { ...s.cardDefs, 'ma-001': { ...s.cardDefs['ma-001']!, hp: 10 } },
  };
  return { state, pistolId };
}

function stackInfected(s: GameState): { state: GameState; infectedId: string } {
  const infectedId = `ma-001#i${++counter}`;
  return {
    state: {
      ...s,
      cards: { ...s.cards, [infectedId]: { instanceId: infectedId, cardId: 'ma-001', location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [infectedId, ...s.mansionDeck],
    },
    infectedId,
  };
}

function fixture(turnAmmo: number) {
  const base = game(turnAmmo);
  const p = withPistol(base);
  const i = stackInfected(p.state);
  const parked = applyAction(i.state, { type: 'explore', seat: 0, weapons: [p.pistolId], exploreCount: 1 });
  return { parked, pistolId: p.pistolId };
}

describe('CE-008 Low on Ammo', () => {
  it('parks a Pistol explore before charging Ammo', () => {
    const { parked } = fixture(5);
    expect(parked.exploreChoiceAsk?.kind).toBe('lowOnAmmo');
    const prompt = parked.prompts.find(p => p.payload?.kind === 'exploreChoice');
    expect(prompt).toBeDefined();
    // 5 Ammo cannot pay the 20 printed cost, so only the free route is legal.
    expect(prompt?.options).toEqual(['Use Low on Ammo']);
  });

  it('accepting costs 0 Ammo and queues the Pistol for end-of-turn Trash', () => {
    const { parked, pistolId } = fixture(5);
    const prompt = parked.prompts.find(p => p.payload?.kind === 'exploreChoice')!;
    const resolved = applyAction(parked, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: 0 });
    expect(resolved.exploreChoiceAsk).toBeUndefined();
    expect(resolved.seats[0]?.turnAmmo).toBe(5);
    expect(resolved.seats[0]?.trashAtEndOfTurn ?? []).toContain(pistolId);
    // One-Explore lifecycle: the answer does not leak.
    expect(resolved.seats[0]?.lowOnAmmoChoice).toBeUndefined();
  });

  it('declining pays the printed Ammo and keeps the Pistol', () => {
    const { parked, pistolId } = fixture(200);
    const prompt = parked.prompts.find(p => p.payload?.kind === 'exploreChoice')!;
    expect(prompt.options).toEqual(['Use Low on Ammo', 'Decline']);
    // Option 1 is Decline.
    const resolved = applyAction(parked, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: 1 });
    expect(resolved.seats[0]?.turnAmmo).toBe(180);
    expect(resolved.seats[0]?.trashAtEndOfTurn ?? []).not.toContain(pistolId);
  });

  it('accepting with Ammo to spare still spends 0 and Trashes the Pistol', () => {
    const { parked, pistolId } = fixture(200);
    const prompt = parked.prompts.find(p => p.payload?.kind === 'exploreChoice')!;
    const resolved = applyAction(parked, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: 0 });
    expect(resolved.seats[0]?.turnAmmo).toBe(200);
    expect(resolved.seats[0]?.trashAtEndOfTurn ?? []).toContain(pistolId);
  });

  it('is not offered when the explore uses no Pistol', () => {
    const base = game(200);
    const i = stackInfected(base);
    // A melee Knife (cw-005) is not a Pistol.
    const knifeId = `cw-005#k${++counter}`;
    const s: GameState = {
      ...i.state,
      cards: { ...i.state.cards, [knifeId]: { instanceId: knifeId, cardId: 'cw-005', location: { zone: 'hand', index: 0 } } },
      seats: i.state.seats.map((p, idx) => (idx === 0 ? { ...p, hand: [...p.hand, knifeId] } : p)),
    };
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: [knifeId], exploreCount: 1 });
    expect(explored.exploreChoiceAsk).toBeUndefined();
  });
});