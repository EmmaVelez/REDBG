import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { coopAllocationChoices, resolveMultiExplore } from './explore';
import type { GameState, PlayerState } from '../types';

/**
 * Back For More Co-Op multiple-Infected allocation (B4M p.26).
 *
 * When the pooled Damage cannot Defeat every revealed Infected, the exploring
 * Player chooses which ones to Defeat. Bots keep the deterministic greedy
 * default. The choice is made before the battle resolves and the Explore is
 * then re-dispatched with `b4mAllocationChoice` set.
 */

function makeGame(players = 1, controller: 'human' | 'bot' = 'human'): GameState {
  const id = 'b4mJake1' as ScenarioId;
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: Array.from({ length: players }, (_, i) => ({
        name: `P${i + 1}`,
        controller,
        // Data-only character (no explore abilities), so the Damage stays exact.
        characterCardId: ['b4m-ch-001', 'b4m-ch-013', 'b4m-ch-014'][i],
      })),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

/** Put a fresh instance of `cardId` at `index` of the Mansion deck. */
function rigMansion(state: GameState, cardId: string, index: number): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#alloc${seq}`;
  const deck = [...state.mansionDeck];
  deck.splice(index, 0, id);
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index } },
      },
      mansionDeck: deck,
    },
  };
}

/** Give the exploring seat 25 Damage this turn and spare Explores. */
function armSeat(state: GameState, damage: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === 0
      ? { ...s, hp: 100, maxHp: 100, exploresLeft: 5, weaponDamageBonusThisTurn: damage }
      : s)),
  };
}

function rigBattle(damage: number, controller: 'human' | 'bot' = 'human'): {
  state: GameState;
  cheapId: string;
  toughId: string;
} {
  let s = makeGame(1, controller);
  const a = rigMansion(s, 'b4m-ma-003', 0); // HP 10, Attack 10
  s = a.state;
  const b = rigMansion(s, 'b4m-ma-006', 1); // HP 20, Attack 30
  s = b.state;
  return { state: armSeat(s, damage), cheapId: a.id, toughId: b.id };
}

function allocationPrompt(state: GameState) {
  return state.prompts.find(p => p.payload?.kind === 'b4mAllocation');
}

describe('Back For More — Co-Op allocation choices helper', () => {
  test('lists every feasible Defeat set, best (most Damage blocked) first', () => {
    const choices = coopAllocationChoices({
      damage: 25,
      coopAllocation: true,
      revealed: [
        { cardId: 'cheap', hp: 10, attack: 10 },
        { cardId: 'tough', hp: 20, attack: 30 },
      ],
    });
    expect(choices.needed).toBe(true);
    expect(choices.options[0]).toEqual([1]); // Defeat the 30-Damage Infected
    expect(choices.options).toContainEqual([0]);
    expect(choices.options).toContainEqual([]); // may choose to Defeat none
    expect(choices.options).not.toContainEqual([0, 1]); // 30 HP > 25 Damage
  });

  test('does not prompt when the pooled Damage covers everything', () => {
    const choices = coopAllocationChoices({
      damage: 40,
      coopAllocation: true,
      revealed: [
        { cardId: 'cheap', hp: 10, attack: 10 },
        { cardId: 'tough', hp: 20, attack: 30 },
      ],
    });
    expect(choices.needed).toBe(false);
  });

  test('does not prompt for a single Infected', () => {
    const choices = coopAllocationChoices({
      damage: 5,
      coopAllocation: true,
      revealed: [{ cardId: 'only', hp: 20, attack: 30 }],
    });
    expect(choices.needed).toBe(false);
  });

  test('honours an explicit chosen Defeat set', () => {
    const r = resolveMultiExplore({
      damage: 25,
      coopAllocation: true,
      chosenDefeatedIndices: [1],
      revealed: [
        { cardId: 'cheap', hp: 10, attack: 10 },
        { cardId: 'tough', hp: 20, attack: 30 },
      ],
    });
    expect(r.splashDefeated).toEqual([false, true]);
    expect(r.defeated).toBe(false);
    expect(r.survivingAttack).toBe(10);
    expect(r.excessDamage).toBe(0);
  });

  test('greedy remains the default without a chosen set', () => {
    const r = resolveMultiExplore({
      damage: 25,
      coopAllocation: true,
      revealed: [
        { cardId: 'cheap', hp: 10, attack: 10 },
        { cardId: 'tough', hp: 20, attack: 30 },
      ],
    });
    expect(r.splashDefeated).toEqual([true, false]);
    expect(r.survivingAttack).toBe(30);
  });
});

describe('Back For More — Co-Op allocation prompt', () => {
  test('a human seat is asked which Infected to Defeat, then the battle resolves that choice', () => {
    const { state, cheapId, toughId } = rigBattle(25);

    const parked = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    const prompt = allocationPrompt(parked);
    expect(prompt).toBeDefined();
    expect(parked.b4mAllocationAsk?.exploreSeat).toBe(0);
    // The Explore is parked: nothing has been defeated yet.
    expect((parked.seats[0] as PlayerState).attached).not.toContain(toughId);
    expect(parked.mansionDeck.slice(0, 2)).toContain(cheapId);

    const option = prompt!.options.findIndex(o => o.includes('Rifle')); // b4m-ma-006
    expect(option).toBeGreaterThanOrEqual(0);
    const resolved = applyAction(parked, {
      type: 'chooseOption',
      seat: 0,
      promptId: prompt!.id,
      option,
    });

    // The tough (30-Damage) Infected is Defeated; the cheap one survives and
    // deals 10 Damage to the leading Character.
    expect((resolved.seats[0] as PlayerState).attached).toContain(toughId);
    expect((resolved.seats[0] as PlayerState).attached).not.toContain(cheapId);
    expect((resolved.seats[0] as PlayerState).hp).toBe(90);
    expect(resolved.b4mAllocationAsk).toBeUndefined();
    expect(resolved.seats[0]?.b4mAllocationChoice).toBeUndefined();
    expect(resolved.seats[0]?.b4mAllocationPending).toBeUndefined();
    expect(allocationPrompt(resolved)).toBeUndefined();
  });

  test('choosing "Defeat none" leaves both Infected alive', () => {
    const { state, cheapId, toughId } = rigBattle(25);
    const parked = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    const prompt = allocationPrompt(parked)!;
    const option = prompt.options.findIndex(o => o === 'Defeat none');
    expect(option).toBeGreaterThanOrEqual(0);

    const resolved = applyAction(parked, { type: 'chooseOption', seat: 0, promptId: prompt.id, option });
    expect((resolved.seats[0] as PlayerState).attached).not.toContain(cheapId);
    expect((resolved.seats[0] as PlayerState).attached).not.toContain(toughId);
    // Both survivors deal their Damage (10 + 30).
    expect((resolved.seats[0] as PlayerState).hp).toBe(60);
  });

  test('a bot seat never prompts and uses the greedy allocation', () => {
    const { state, cheapId, toughId } = rigBattle(25, 'bot');
    const resolved = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    expect(allocationPrompt(resolved)).toBeUndefined();
    // Greedy kills the cheapest first; the tough one survives for 30 Damage.
    expect((resolved.seats[0] as PlayerState).attached).toContain(cheapId);
    expect((resolved.seats[0] as PlayerState).attached).not.toContain(toughId);
    expect((resolved.seats[0] as PlayerState).hp).toBe(70);
  });

  test('no prompt when the Damage defeats everything', () => {
    const { state, cheapId, toughId } = rigBattle(40);
    const resolved = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    expect(allocationPrompt(resolved)).toBeUndefined();
    expect((resolved.seats[0] as PlayerState).attached).toContain(cheapId);
    expect((resolved.seats[0] as PlayerState).attached).toContain(toughId);
    expect((resolved.seats[0] as PlayerState).hp).toBe(100);
  });

  test('the parked preview does not consume a one-shot explore bonus', () => {
    // 5 Weapon Damage + 20 Greenhouse = 25: enough for exactly one target.
    let { state, cheapId, toughId } = rigBattle(5);
    state = { ...state, greenhouseDamageBonus: { seat: 0, amount: 20 } };
    const parked = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    // The bonus must still be armed for the re-dispatched Explore.
    expect(parked.greenhouseDamageBonus).toEqual({ seat: 0, amount: 20 });
    const prompt = allocationPrompt(parked)!;
    const option = prompt.options.findIndex(o => o.includes('Rifle'));
    const resolved = applyAction(parked, { type: 'chooseOption', seat: 0, promptId: prompt.id, option });
    expect((resolved.seats[0] as PlayerState).attached).toContain(toughId);
    expect((resolved.seats[0] as PlayerState).attached).not.toContain(cheapId);
    expect(resolved.greenhouseDamageBonus).toBeUndefined();
  });
});