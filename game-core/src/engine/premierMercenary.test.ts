import { describe, expect, test } from 'vitest';
import { applyAction } from './actions';
import {
  PREMIER_COMBO_BONUS_ID,
  PREMIER_MERCENARY_STARTING_TURNS,
  b4mMercenaryAfterTurnEnd,
  b4mMercenaryCheckWin,
  b4mMercenaryComboValue,
  b4mMercenarySetup,
  mercenaryTeamsFromSeatTeams,
  premierMercenaryScoreRound,
} from './b4mMercenary';
import { setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Premier Edition Mercenary Mode (rulebook p.10):
 *
 * - Fixed 15-turn shared clock; a turn is spent once every Team has acted
 *   (i.e. when the seat order wraps).
 * - Defeated Infected go to the Team's Combo Pile. A Team that fails to defeat
 *   an Infected during a Round scores the pile and returns it to the Mansion.
 * - Combo Bonus (MA-021) is excluded from the card-count multiplier and grants
 *   +1 Decoration to every Infected when counting.
 * - Time Bonus (MA-018..020) adds turns automatically and leaves the game.
 * - The three Mercenary scenarios use the rulebook's p.10 starting inventories.
 */

const ID: ScenarioId = 'specialForces';

function makeGame(players = 2, opts: {
  readonly characterIds?: readonly string[];
  readonly teamMode?: 'ffa' | '2v2' | '1v3';
  readonly seatTeams?: readonly number[];
} = {}): GameState {
  const scenarioDef = SCENARIOS.find(s => s.id === ID);
  return setup(
    {
      scenario: ID,
      seed: 7,
      players: Array.from({ length: players }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'human' as const,
        characterCardId: opts.characterIds?.[i]
          ?? ['ch-001', 'ch-002', 'ch-003', 'ch-004'][i],
      })),
      ...(opts.teamMode !== undefined ? { mercenaryTeamMode: opts.teamMode } : {}),
      ...(opts.seatTeams !== undefined ? { mercenarySeatTeams: opts.seatTeams } : {}),
    },
    cardsForScenario(ID),
    pilesForScenario(ID),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
  );
}

let seq = 0;

/** Register a fresh card instance and put it on top of the Mansion. */
function putOnTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#premier${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

/** Register a fresh instance and return the id only. */
function addInstance(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#pile${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'supply', index: 0 } } },
    },
  };
}

function countStarting(state: GameState, seat: number, cardId: string): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  return [...player.hand, ...player.inventory].filter(id => state.cards[id]?.cardId === cardId).length;
}

describe('Premier Mercenary setup', () => {
  test('the scenario marker enables Premier teams and 15 turns', () => {
    const s = makeGame(2);
    expect(s.b4mMercenary?.mode).toBe('premier');
    expect(s.b4mMercenary?.turnsRemaining).toBe(PREMIER_MERCENARY_STARTING_TURNS);
    expect(s.b4mMercenary?.teams.map(t => t.seats)).toEqual([[0], [1]]);
  });

  test('the Mansion uses the Mercenary modification', () => {
    const s = makeGame(2);
    const ids = s.mansionDeck.map(id => s.cards[id]?.cardId);
    expect(ids.filter(id => id === PREMIER_COMBO_BONUS_ID)).toHaveLength(2);
    expect(ids).toContain('ma-018');
    expect(ids).toContain('ma-019');
    expect(ids).toContain('ma-020');
    expect(ids).not.toContain('ma-016');
    expect(ids).not.toContain('ma-007');
    expect(ids).not.toContain('ma-012');
    expect(ids.filter(id => id === 'ma-008')).toHaveLength(0);
  });

  test('the rulebook p.10 starting inventories are used automatically', () => {
    const s = makeGame(2, { characterIds: ['ch-001', 'ch-002'] });
    // Albert Wesker: 7x am-001, 2x we-009, 1x ac-011.
    expect(countStarting(s, 0, 'am-001')).toBe(7);
    expect(countStarting(s, 0, 'we-009')).toBe(2);
    expect(countStarting(s, 0, 'ac-011')).toBe(1);
    // Leon S. Kennedy: 7x am-001, 2x we-009, 1x ac-005.
    expect(countStarting(s, 1, 'am-001')).toBe(7);
    expect(countStarting(s, 1, 'we-009')).toBe(2);
    expect(countStarting(s, 1, 'ac-005')).toBe(1);
    // No default Combat Knife unless the character's table lists it.
    expect(countStarting(s, 0, 'we-004')).toBe(0);
  });

  test('a Story scenario only uses Mercenary Mode when toggled on', () => {
    const scenarioDef = SCENARIOS.find(s => s.id === 'firstTimer');
    const make = (mercenaryMode: boolean): GameState => setup(
      {
        seed: 3,
        players: [{ name: 'A', controller: 'human', characterCardId: 'ch-001' }],
        mercenaryMode,
      },
      cardsForScenario('firstTimer'),
      pilesForScenario('firstTimer'),
      (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    );
    expect(make(false).b4mMercenary).toBeUndefined();
    expect(make(true).b4mMercenary?.mode).toBe('premier');
    expect(make(true).b4mMercenary?.turnsRemaining).toBe(15);
  });

  test('team compositions can be assigned explicitly', () => {
    expect(mercenaryTeamsFromSeatTeams(4, [0, 1, 1, 0], '2v2')).toEqual([[0, 3], [1, 2]]);
    expect(mercenaryTeamsFromSeatTeams(4, [0, 1, 1, 1], '1v3')).toEqual([[0], [1, 2, 3]]);
    expect(b4mMercenarySetup(4, { mode: 'premier', teamMode: '2v2' }).teams.map(t => t.seats)).toEqual([[0, 1], [2, 3]]);
    expect(b4mMercenarySetup(4, { mode: 'premier', teamMode: '1v3' }).teams.map(t => t.seats)).toEqual([[0], [1, 2, 3]]);
    // 2v2 / 1v3 need four players; a smaller table falls back to free-for-all
    // even when a stale seat-team array is still present.
    expect(mercenaryTeamsFromSeatTeams(3, [0, 0, 1], '2v2')).toEqual([[0], [1], [2]]);
    expect(b4mMercenarySetup(3, { mode: 'premier', teamMode: '1v3', seatTeams: [0, 1, 1] }).teams.map(t => t.seats)).toEqual([[0], [1], [2]]);
  });
});

describe('Premier Mercenary bonus Events', () => {
  test('MA-019 Time Bonus adds 2 turns automatically and leaves the game', () => {
    const before = makeGame(2);
    const { state, id } = putOnTop(before, 'ma-019');
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.removed).toContain(id);
    expect(out.b4mMercenary?.turnsRemaining).toBe(17);
    expect(out.b4mMercenary?.bonusTurns).toBe(2);
    expect(out.prompts.some(p => p.payload?.kind === 'b4mTimeBonus')).toBe(false);
  });

  test('MA-021 Combo Bonus joins the Team pile without granting an Explore', () => {
    const before = makeGame(2);
    const { state, id } = putOnTop(before, 'ma-021');
    const exploresBefore = state.seats[0]?.exploresLeft ?? 0;
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.b4mMercenary?.teams[0]?.comboPile).toContain(id);
    expect(out.seats[0]?.exploresLeft).toBe(exploresBefore - 1);
  });
});

describe('Premier Mercenary Combo scoring', () => {
  test('Combo Bonus is excluded from the multiplier and adds +1 per Infected', () => {
    let s = makeGame(2);
    const a = addInstance(s, 'ma-011'); // 3 Decorations
    s = a.state;
    const b = addInstance(s, 'ma-015'); // 2 Decorations
    s = b.state;
    const c1 = addInstance(s, 'ma-021');
    s = c1.state;
    const c2 = addInstance(s, 'ma-021');
    s = c2.state;
    const team = {
      seats: [0],
      comboPile: [a.id, b.id, c1.id, c2.id],
      score: 0,
      defeatedThisRound: true,
    };
    // (3 + 2 + 2 Bonus) x 2 Infected = 18 (the two Bonus cards are not cards
    // in the multiplier).
    expect(b4mMercenaryComboValue(s, team)).toBe(18);
  });

  test('a Team that did not defeat an Infected scores and returns the pile', () => {
    let s = makeGame(2);
    const a = addInstance(s, 'ma-011');
    s = a.state;
    const b = addInstance(s, 'ma-015');
    s = b.state;
    const bonus = addInstance(s, 'ma-021');
    s = bonus.state;
    const before = s;
    s = {
      ...s,
      b4mMercenary: {
        ...s.b4mMercenary!,
        teams: s.b4mMercenary!.teams.map((team, i) => (i === 0
          ? { ...team, comboPile: [a.id, b.id, bonus.id], score: 0, defeatedThisRound: false }
          : team)),
      },
    };
    const out = premierMercenaryScoreRound(s);
    expect(out.b4mMercenary?.teams[0]?.score).toBe(14);
    expect(out.b4mMercenary?.teams[0]?.comboPile).toEqual([]);
    expect(out.seats[0]?.decorations).toBe(before.seats[0]!.decorations + 14);
    expect(out.mansionDeck).toEqual(expect.arrayContaining([a.id, b.id, bonus.id]));
    expect(out.removed).not.toContain(bonus.id);
  });

  test('a Team that did defeat an Infected keeps its pile', () => {
    let s = makeGame(2);
    const a = addInstance(s, 'ma-011');
    s = a.state;
    s = {
      ...s,
      b4mMercenary: {
        ...s.b4mMercenary!,
        teams: s.b4mMercenary!.teams.map((team, i) => (i === 0
          ? { ...team, comboPile: [a.id], defeatedThisRound: true }
          : team)),
      },
    };
    const out = premierMercenaryScoreRound(s);
    expect(out.b4mMercenary?.teams[0]?.score).toBe(0);
    expect(out.b4mMercenary?.teams[0]?.comboPile).toEqual([a.id]);
    expect(out.b4mMercenary?.teams[0]?.defeatedThisRound).toBe(false);
  });
});

describe('Premier Mercenary turn clock', () => {
  test('a turn is spent only after the seat order wraps', () => {
    const s = makeGame(2);
    const midway: GameState = { ...s, activeSeat: 1 };
    expect(b4mMercenaryAfterTurnEnd(midway, 0).b4mMercenary?.turnsRemaining).toBe(15);
    const wrapped: GameState = { ...s, activeSeat: 0 };
    expect(b4mMercenaryAfterTurnEnd(wrapped, 1).b4mMercenary?.turnsRemaining).toBe(14);
  });

  test('highest Combo total wins; ties go to the best individual Health', () => {
    const s = makeGame(2);
    const scored: GameState = {
      ...s,
      b4mMercenary: {
        ...s.b4mMercenary!,
        turnsRemaining: 0,
        teams: s.b4mMercenary!.teams.map((team, i) => ({ ...team, score: i === 0 ? 10 : 20 })),
      },
    };
    expect(b4mMercenaryCheckWin(scored).winners).toEqual([1]);

    const tied: GameState = {
      ...scored,
      seats: scored.seats.map(seat => (seat.seat === 0 ? { ...seat, hp: 90 } : { ...seat, hp: 40 })),
      b4mMercenary: {
        ...scored.b4mMercenary!,
        teams: scored.b4mMercenary!.teams.map(team => ({ ...team, score: 20 })),
      },
    };
    expect(b4mMercenaryCheckWin(tied).winners).toEqual([0]);
  });
});