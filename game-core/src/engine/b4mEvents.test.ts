import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import type { GameState, PlayerState } from '../types';

/**
 * Back For More Events that resolve from the Mansion:
 *
 * - MA-088 Explosive Barrel: 80+ Damage → the explorer takes 30; otherwise
 *   +30 Damage and +1 Explore. Removed from the game.
 * - MA-090 Tank Blockade: waits 5 Time Counters, then every Character takes 10.
 * - MA-091 Aerial Assault: waits 6 Time Counters, then a random Character
 *   takes 20.
 * - MA-094 Viral Gas Cloud: 10 Damage per Action in the explorer's Play Area,
 *   then removed from the game.
 */

function makeGame(id: ScenarioId, players = 2): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 5,
      players: Array.from({ length: players }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'bot' as const,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013', 'b4m-ch-019', 'b4m-ch-022'][i],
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

/** Register a fresh card instance and put it on top of the Mansion. */
function putOnTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#ev${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } },
      },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

/** Put `count` fresh Action cards into the seat's Play Area. */
function withActionsInPlay(state: GameState, seat: number, count: number): GameState {
  let cards = state.cards;
  const actions: string[] = [];
  for (let i = 0; i < count; i += 1) {
    seq += 1;
    const id = `b4m-ac-001#play${seq}`;
    cards = { ...cards, [id]: { instanceId: id, cardId: 'b4m-ac-001', location: { zone: 'playArea', index: 0, seat } } };
    actions.push(id);
  }
  return {
    ...state,
    cards,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, playArea: [...s.playArea, ...actions] } : s)),
  };
}

/** Refill the seat's Explore pool (a second Explore in the same turn). */
function withExplores(state: GameState, seat: number, count = 5): GameState {
  return { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, exploresLeft: count } : s)) };
}

const seat0 = (s: GameState): PlayerState => s.seats[0] as PlayerState;

describe('Back For More — Mansion Events', () => {
  test('MA-088 Explosive Barrel below 80 Damage: +1 Explore, +30 Damage this turn, no self-Damage', () => {
    let s = makeGame('b4mJake2');
    const hp = seat0(s).hp;
    const explores = seat0(s).exploresLeft;
    const bonus = seat0(s).weaponDamageBonusThisTurn;
    const top = putOnTop(s, 'b4m-ma-088');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(hp);
    // Explore spent one, the Barrel refunded one.
    expect(seat0(out).exploresLeft).toBe(explores);
    // The printed +30 applies to the next Explore this turn.
    expect(seat0(out).weaponDamageBonusThisTurn).toBe(bonus + 30);
    expect(out.removed).toContain(top.id);
    expect(out.mansionDeck).not.toContain(top.id);
  });

  test('MA-088 Explosive Barrel at 80+ Damage: the explorer takes 30', () => {
    let s = makeGame('b4mJake2');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 100 } : x)) };
    const hp = seat0(s).hp;
    const explores = seat0(s).exploresLeft;
    const top = putOnTop(s, 'b4m-ma-088');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(hp - 30);
    expect(seat0(out).exploresLeft).toBe(explores - 1);
    expect(out.removed).toContain(top.id);
  });

  test('MA-094 Viral Gas Cloud: 10 Damage per Action in the Play Area', () => {
    let s = makeGame('b4mLeon1');
    s = withActionsInPlay(s, 0, 3);
    const hp = seat0(s).hp;
    const top = putOnTop(s, 'b4m-ma-094');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(seat0(out).hp).toBe(hp - 30);
    expect(out.removed).toContain(top.id);
  });

  test('MA-090 Tank Blockade: enters the Countdown Area with 5 Time Counters', () => {
    let s = makeGame('b4mChris1');
    const top = putOnTop(s, 'b4m-ma-090');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    const entry = (out.b4mCountdown ?? []).find(e => e.instanceId === top.id);
    expect(entry?.timeCounters).toBe(5);
    expect(out.removed).not.toContain(top.id);
  });

  test('MA-090 Tank Blockade: at 0 Time Counters every Character takes 10', () => {
    let s = makeGame('b4mChris1');
    const top = putOnTop(s, 'b4m-ma-090');
    s = top.state;
    s = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    // Run the Countdown down to zero and give the next explore a harmless reveal.
    s = withExplores({
      ...s,
      b4mCountdown: (s.b4mCountdown ?? []).map(e => (e.instanceId === top.id ? { ...e, timeCounters: 0 } : e)),
    }, 0);
    const harmless = putOnTop(s, 'b4m-ma-098');
    s = harmless.state;
    const hpBefore = s.seats.map(x => x.hp);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats.map(x => x.hp)).toEqual(hpBefore.map(h => h - 10));
    expect(out.removed).toContain(top.id);
    expect((out.b4mCountdown ?? []).some(e => e.instanceId === top.id)).toBe(false);
  });

  test('MA-091 Aerial Assault: at 0 Time Counters one Character takes 20', () => {
    let s = makeGame('b4mChris2');
    const top = putOnTop(s, 'b4m-ma-091');
    s = top.state;
    s = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    s = withExplores({
      ...s,
      b4mCountdown: (s.b4mCountdown ?? []).map(e => (e.instanceId === top.id ? { ...e, timeCounters: 0 } : e)),
    }, 0);
    const harmless = putOnTop(s, 'b4m-ma-098');
    s = harmless.state;
    const hpBefore = s.seats.map(x => x.hp);

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    const loss = out.seats.reduce((sum, x, i) => sum + ((hpBefore[i] ?? 0) - x.hp), 0);
    expect(loss).toBe(20);
    expect(out.removed).toContain(top.id);
  });
});