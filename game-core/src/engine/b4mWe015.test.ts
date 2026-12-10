import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import type { GameState } from '../types';

/**
 * B4M-WE-015 Anti-Materiel Rifle:
 * "During this turn, when your Character Explores, you can Reveal the top or
 *  bottom card of the Mansion instead."
 *
 * The choice is asked before the reveal (parked like LO-019) and is stored on
 * the seat so the re-dispatched Explore draws from the chosen end. WE-014 is
 * the mandatory "bottom instead of top" version and never prompts.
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
  return {
    ...state,
    seats: state.seats.map((p, i) => (i === 0
      ? { ...p, exploresLeft: 1, turnAmmo: 100 }
      : { ...p, hand: [] })),
  };
}

let seq = 0;

function addToHand(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#dir${++seq}`;
  const next: GameState = {
    ...state,
    cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand', index: 0 } } },
    seats: state.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p)),
  };
  return { state: next, id };
}

/** Replace the Mansion with exactly `cardIds`: first = top, last = bottom. */
function setMansion(state: GameState, cardIds: readonly string[]): { state: GameState; ids: string[] } {
  const cards = { ...state.cards };
  const ids: string[] = [];
  for (const c of cardIds) {
    const id = `${c}#dirdeck${++seq}`;
    cards[id] = { instanceId: id, cardId: c, location: { zone: 'mansionDeck', index: 0 } };
    ids.push(id);
  }
  return { state: { ...state, cards, mansionDeck: [...ids] }, ids };
}

function directionPrompt(state: GameState) {
  return state.prompts.find(p => p.payload?.kind === 'b4mRevealDirection');
}

function lastExploreReveal(state: GameState): readonly string[] {
  const entry = [...state.log].reverse().find(e => e.action.type === 'explore');
  return (entry?.action as { revealedInstanceIds?: readonly string[] } | undefined)?.revealedInstanceIds ?? [];
}

describe('Back For More - WE-015 Anti-Materiel Rifle', () => {
  test('choosing the bottom reveals the bottom card', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-015');
    // Oko on top, J'avo on the bottom; both are Defeated by 45 Damage.
    const { state: s1, ids } = setMansion(state, ['b4m-ma-005', 'b4m-ma-001']);

    const parked = applyAction(s1, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    const prompt = directionPrompt(parked);
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;

    const result = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('Bottom'),
    });
    expect(directionPrompt(result)).toBeUndefined();
    expect(lastExploreReveal(result)).toContain(ids[1]);
    expect(result.seats[0]?.b4mRevealFromBottomChoice).toBeUndefined();
  });

  test('choosing the top reveals the top card', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-015');
    const { state: s1, ids } = setMansion(state, ['b4m-ma-005', 'b4m-ma-001']);

    const parked = applyAction(s1, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    const prompt = directionPrompt(parked);
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;

    const result = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('Top'),
    });
    expect(lastExploreReveal(result)).toContain(ids[0]);
    expect(lastExploreReveal(result)).not.toContain(ids[1]);
  });

  test('WE-014 (mandatory bottom) never prompts', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-014');
    const { state: s1, ids } = setMansion(state, ['b4m-ma-005', 'b4m-ma-001']);

    const out = applyAction(s1, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    expect(directionPrompt(out)).toBeUndefined();
    expect(lastExploreReveal(out)).toContain(ids[1]);
  });
});