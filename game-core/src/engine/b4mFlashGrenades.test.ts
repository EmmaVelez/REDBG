import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import type { GameState } from '../types';

/**
 * B4M-WE-021 Flash Grenades:
 * "(TRASH ONCE USED) You get +1 Explore this turn. When an Infected is Revealed
 *  this turn, if it has 40 or less Health you can put it on the bottom of the
 *  Mansion."
 *
 * The reveal is parked before anything is spent, and accepting ends the Explore
 * with no battle (the card goes to the Mansion bottom).
 */

function makeGame(): GameState {
  const id = 'b4mJake1' as ScenarioId;
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  const state = setup(
    {
      seed: 1,
      players: Array.from({ length: 2 }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'human' as const,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013'][i],
      })),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
  // Keep the Assist window quiet: no other seat holds an Assist card.
  return {
    ...state,
    seats: state.seats.map((p, i) => (i === 0 ? { ...p, exploresLeft: 1 } : { ...p, hand: [] })),
  };
}

let seq = 0;

function addToHand(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#flash${++seq}`;
  const next: GameState = {
    ...state,
    cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand', index: 0 } } },
    seats: state.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p)),
  };
  return { state: next, id };
}

function setMansionTop(state: GameState, cardIds: readonly string[]): { state: GameState; ids: string[] } {
  const cards = { ...state.cards };
  const ids: string[] = [];
  for (const c of cardIds) {
    const id = `${c}#flashtop${++seq}`;
    cards[id] = { instanceId: id, cardId: c, location: { zone: 'mansionDeck', index: 0 } };
    ids.push(id);
  }
  return { state: { ...state, cards, mansionDeck: [...ids, ...state.mansionDeck] }, ids };
}

function flashPrompt(state: GameState) {
  return state.prompts.find(p => p.payload?.kind === 'b4mFlashGrenade');
}

describe('Back For More - WE-021 Flash Grenades', () => {
  test('parks a single Explore and bottoms an accepted low-Health Infected', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-021');
    // Oko: 10 HP, so it would be Defeated by Flash Grenades' own 10 Damage.
    const { state: s1, ids } = setMansionTop(state, ['b4m-ma-005']);

    const parked = applyAction(s1, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    const prompt = flashPrompt(parked);
    expect(prompt).toBeDefined();
    expect(parked.b4mFlashGrenadeAsk?.infectedInstanceId).toBe(ids[0]);
    // Nothing has been spent yet.
    expect(parked.seats[0]?.exploresLeft).toBe(1);
    expect(parked.seats[0]?.decorations).toBe(0);

    if (prompt === undefined) return;
    const accepted = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf(ids[0] as string),
    });

    expect(flashPrompt(accepted)).toBeUndefined();
    expect(accepted.b4mFlashGrenadeAsk).toBeUndefined();
    // The Infected was put on the bottom, not defeated and not attached.
    expect(accepted.mansionDeck[accepted.mansionDeck.length - 1]).toBe(ids[0]);
    expect(accepted.seats[0]?.decorations).toBe(0);
    expect(accepted.seats[0]?.attached).not.toContain(ids[0]);
    // The Explore was spent (and Flash Grenades granted +1 Explore back), the
    // Weapon was trashed (TRASH ONCE USED), and no battle Damage was taken.
    expect(accepted.seats[0]?.exploresLeft).toBe(1);
    expect(accepted.seats[0]?.hp).toBe(parked.seats[0]?.hp);
    expect(accepted.seats[0]?.hand).not.toContain(weapon);
  });

  test('declining lets the normal battle resolve', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-021');
    const { state: s1, ids } = setMansionTop(state, ['b4m-ma-005']);

    const parked = applyAction(s1, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    const prompt = flashPrompt(parked);
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;

    const declined = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('Decline'),
    });

    // Oko is Defeated by the 10 Damage and its Decoration is banked.
    expect(declined.seats[0]?.decorations).toBe(1);
    expect(declined.mansionDeck).not.toContain(ids[0]);
    expect(declined.b4mFlashGrenadeAsk).toBeUndefined();
    expect(declined.seats[0]?.b4mFlashGrenadeSkip).toBeUndefined();
  });

  test('does not prompt for an Infected above the Health threshold', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-021');
    // Ogroman: 50 HP (above 40).
    const { state: s1 } = setMansionTop(state, ['b4m-ma-008']);

    const out = applyAction(s1, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    expect(out.b4mFlashGrenadeAsk).toBeUndefined();
    expect(flashPrompt(out)).toBeUndefined();
  });

  test('does not prompt on a multi-card Explore', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-021');
    const { state: s1 } = setMansionTop(state, ['b4m-ma-005', 'b4m-ma-005']);
    const prepared: GameState = {
      ...s1,
      seats: s1.seats.map((p, i) => (i === 0 ? { ...p, exploresLeft: 2 } : p)),
    };

    const out = applyAction(prepared, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 2 });
    expect(out.b4mFlashGrenadeAsk).toBeUndefined();
    expect(flashPrompt(out)).toBeUndefined();
  });
});