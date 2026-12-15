import { describe, expect, test } from 'vitest';
import { applyAction } from './actions';
import {
  b4mMercenaryAddToCombo,
  b4mMercenaryAfterTurnEnd,
  b4mMercenaryCollectDefeated,
  b4mMercenaryScoreRound,
  b4mMercenarySetup,
  b4mMercenaryCheckWin,
} from './b4mMercenary';
import { checkWinBase, setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import type { GameState } from '../types';

/**
 * Back For More Mercenary Mode (rulebook p.24-25):
 *
 * - A Classic Mansion plus 2 Combo Bonus and the three Time Bonus Events.
 * - 7 turns per Player (15 solo), plus Time Bonus turns.
 * - Defeated Infected go to the Team's Combo Pile, not the trophy row. At the
 *   end of a Round the pile scores printed Decorations × cards, then attaches.
 * - The Combo only scores when the Team Defeated an Infected that Round.
 * - Highest Combo total wins (tie: most Health); a BOSS defeat never ends a
 *   solo game.
 */

const ID: ScenarioId = 'b4mZombieApocalypseMerc';

function makeGame(players = 2, controller: 'human' | 'bot' = 'human'): GameState {
  const def = b4mScenario(ID);
  const scenarioDef = SCENARIOS.find(s => s.id === ID);
  return setup(
    {
      seed: 7,
      players: Array.from({ length: players }, (_, i) => ({
        name: `P${i + 1}`,
        controller,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013', 'b4m-ch-019', 'b4m-ch-022'][i],
      })),
    },
    cardsForScenario(ID),
    pilesForScenario(ID),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

/** A Co-Op Chapter for the downed-vs-eliminated contrast (b4mJake1). */
const COOP_ID: ScenarioId = 'b4mJake1';

function makeCoopGame(): GameState {
  const def = b4mScenario(COOP_ID);
  const scenarioDef = SCENARIOS.find(s => s.id === COOP_ID);
  return setup(
    {
      seed: 11,
      players: Array.from({ length: 2 }, (_, i) => ({
        name: `C${i + 1}`,
        controller: 'human' as const,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013'][i],
      })),
    },
    cardsForScenario(COOP_ID),
    pilesForScenario(COOP_ID),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

/** Register a fresh card instance and put it on top of the Mansion. */
function putOnTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#merc${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

describe('Mercenary Mode setup', () => {
  test('the derived scenarios keep the Classic Mansion and add the bonus Events', () => {
    const def = b4mScenario(ID);
    expect(def?.mode).toBe('mercenary');
    const counts = new Map(def?.mansionList?.map(c => [c.cardId, c.count]));
    expect(counts.get('b4m-ma-098')).toBe(2);
    expect(counts.get('b4m-ma-099')).toBe(1);
    expect(counts.get('b4m-ma-100')).toBe(1);
    expect(counts.get('b4m-ma-101')).toBe(1);
  });

  test('7 turns per Player, 15 solo', () => {
    expect(b4mMercenarySetup(1).turnsRemaining).toBe(15);
    expect(b4mMercenarySetup(2).turnsRemaining).toBe(14);
    expect(b4mMercenarySetup(3).turnsRemaining).toBe(21);
    expect(b4mMercenarySetup(4).turnsRemaining).toBe(28);
  });

  test('teams are solo seats except 2v2 at four Players', () => {
    expect(b4mMercenarySetup(2).teams.map(t => t.seats)).toEqual([[0], [1]]);
    expect(b4mMercenarySetup(3).teams.map(t => t.seats)).toEqual([[0], [1], [2]]);
    expect(b4mMercenarySetup(4).teams.map(t => t.seats)).toEqual([[0, 1], [2, 3]]);
  });

  test('setup attaches the Mercenary tracker', () => {
    const s = makeGame(2);
    expect(s.b4mMercenary?.turnsRemaining).toBe(14);
    expect(s.b4mRound).toBeUndefined();
  });
});

describe('Mercenary bonus Events', () => {
  test('MA-098 Combo Bonus grants +1 Explore and joins the Combo Pile', () => {
    const before = makeGame(2);
    const { state, id } = putOnTop(before, 'b4m-ma-098');
    const exploresBefore = state.seats[0]?.exploresLeft ?? 0;
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.mansionDeck).not.toContain(id);
    expect(out.b4mMercenary?.teams[0]?.comboPile).toContain(id);
    expect(out.seats[0]?.exploresLeft).toBe(exploresBefore);
    // No Take / send-to-bottom choice for the bonus Event.
    expect(out.prompts.some(p => p.payload?.kind === 'takeOrBottom' && p.payload?.instanceId === id)).toBe(false);
  });

  test('MA-100 Time Bonus grants +1 Explore and offers 2 extra turns', () => {
    const before = makeGame(2);
    const { state, id } = putOnTop(before, 'b4m-ma-100');
    const exploresBefore = state.seats[0]?.exploresLeft ?? 0;
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.removed).toContain(id);
    expect(out.seats[0]?.exploresLeft).toBe(exploresBefore);
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mTimeBonus');
    expect(prompt).toBeDefined();
    expect(prompt?.seat).toBe(0);
    const answered = applyAction(out, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    expect(answered.b4mMercenary?.turnsRemaining).toBe(16);
    expect(answered.b4mMercenary?.bonusTurns).toBe(2);
  });

  test('CS-030 offers its owner an extra turn instead of auto-adding it', () => {
    const before = makeGame(2);
    const { state, id } = putOnTop({
      ...before,
      seats: before.seats.map(s => (s.seat === 0 ? { ...s, campaignSkills: ['b4m-cs-030'], decorations: 1 } : s)),
    }, 'b4m-ma-099');
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.removed).toContain(id);
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mTimeBonus');
    expect(prompt).toBeDefined();
    const answered = applyAction(out, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    // The base Time Bonus landed; CS-030's +1 is a separate choice.
    expect(answered.b4mMercenary?.turnsRemaining).toBe(15);
    const plus = answered.prompts.find(p => p.payload?.kind === 'b4mTimeBonusPlus');
    expect(plus?.seat).toBe(0);
    const boosted = applyAction(answered, { type: 'chooseOption', seat: 0, promptId: plus!.id, option: 0 });
    expect(boosted.b4mMercenary?.turnsRemaining).toBe(16);
  });

  test('CS-030 can be declined', () => {
    const before = makeGame(2);
    const { state } = putOnTop({
      ...before,
      seats: before.seats.map(s => (s.seat === 0 ? { ...s, campaignSkills: ['b4m-cs-030'], decorations: 1 } : s)),
    }, 'b4m-ma-099');
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mTimeBonus')!;
    const answered = applyAction(out, { type: 'chooseOption', seat: 0, promptId: prompt.id, option: 0 });
    const plus = answered.prompts.find(p => p.payload?.kind === 'b4mTimeBonusPlus')!;
    const declined = applyAction(answered, { type: 'chooseOption', seat: 0, promptId: plus.id, option: 1 });
    expect(declined.b4mMercenary?.turnsRemaining).toBe(15);
  });
});

describe('Mercenary Combo Piles', () => {
  test('a Defeated Infected is collected into the Team Combo Pile, not the trophies', () => {
    const before = makeGame(2);
    seq += 1;
    const id = `b4m-ma-057#mercTrophy${seq}`;
    // Start as a Mansion card, then let the normal path attach it.
    const start: GameState = {
      ...before,
      cards: { ...before.cards, [id]: { instanceId: id, cardId: 'b4m-ma-057', location: { zone: 'mansionDeck', index: 0 } } },
    };
    const attached: GameState = {
      ...start,
      cards: { ...start.cards, [id]: { ...start.cards[id]!, location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: start.seats.map(s => (s.seat === 0
        ? { ...s, attached: [...s.attached, id], decorations: s.decorations + 1 }
        : s)),
    };
    const out = b4mMercenaryCollectDefeated(attached, [id]);
    expect(out.seats[0]?.attached).not.toContain(id);
    expect(out.seats[0]?.decorations).toBe(before.seats[0]?.decorations);
    expect(out.b4mMercenary?.teams[0]?.comboPile).toContain(id);
    expect(out.b4mMercenary?.teams[0]?.defeatedThisRound).toBe(true);
  });

  test('round-end scoring is printed Decorations × cards, then the Infected attach', () => {
    const before = makeGame(2);
    // Two 1-Decoration Infected and one 2-Decoration Infected: (1+1+2) × 3 = 12.
    let state = before;
    const ids: string[] = [];
    for (const [cardId, dec] of [['b4m-ma-057', 1], ['b4m-ma-057', 1], ['b4m-ma-062', 2]] as const) {
      seq += 1;
      const id = `${cardId}#score${seq}`;
      ids.push(id);
      state = {
        ...state,
        cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      };
      expect(dec).toBeGreaterThan(0);
    }
    state = b4mMercenaryAddToCombo(state, 0, ids);
    const out = b4mMercenaryScoreRound(state);
    expect(out.b4mMercenary?.teams[0]?.score).toBe(12);
    expect(out.b4mMercenary?.teams[0]?.comboPile).toEqual([]);
    expect(out.seats[0]?.attached).toEqual(expect.arrayContaining(ids));
  });

  test('a Round with no kill breaks the combo and scores nothing', () => {
    const before = makeGame(2);
    let state = before;
    seq += 1;
    const id = `b4m-ma-057#nokill${seq}`;
    state = {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId: 'b4m-ma-057', location: { zone: 'mansionDeck', index: 0 } } },
      b4mMercenary: {
        ...state.b4mMercenary!,
        teams: state.b4mMercenary!.teams.map(t => (t.seats.includes(0)
          ? { ...t, comboPile: [id], defeatedThisRound: false }
          : t)),
      },
    };
    const out = b4mMercenaryScoreRound(state);
    expect(out.b4mMercenary?.teams[0]?.score).toBe(0);
    expect(out.seats[0]?.attached).toContain(id);
  });

  test('a kill by the second seat scores for its own team', () => {
    const before = makeGame(2);
    const withZombie = putOnTop({ ...before, activeSeat: 1 }, 'b4m-ma-057');
    let state = withZombie.state;
    seq += 1;
    const weapon = `b4m-we-026#mercW${seq}`;
    state = {
      ...state,
      cards: { ...state.cards, [weapon]: { instanceId: weapon, cardId: 'b4m-we-026', location: { zone: 'hand', index: 0, seat: 1 } } },
      seats: state.seats.map(s => (s.seat === 1
        ? { ...s, hand: [weapon, ...s.hand], turnAmmo: 0, exploresLeft: Math.max(s.exploresLeft, 1) }
        : s)),
    };
    const out = applyAction(state, { type: 'explore', seat: 1, weapons: [weapon], exploreCount: 1 });
    expect(out.b4mMercenary?.teams[1]?.comboPile).toContain(withZombie.id);
    expect(out.b4mMercenary?.teams[0]?.comboPile).not.toContain(withZombie.id);
    expect(out.seats[1]?.attached).not.toContain(withZombie.id);
  });

  test('MA-098 adds +1 per Infected in the Combo', () => {
    const before = makeGame(2);
    let state = before;
    const ids: string[] = [];
    for (const cardId of ['b4m-ma-098', 'b4m-ma-057', 'b4m-ma-062']) {
      seq += 1;
      const id = `${cardId}#combo${seq}`;
      ids.push(id);
      state = {
        ...state,
        cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      };
    }
    state = b4mMercenaryAddToCombo(state, 0, ids);
    // (0 + 1 + 2) × 3 = 9, then +2 for the two Infected.
    const out = b4mMercenaryScoreRound(state);
    expect(out.b4mMercenary?.teams[0]?.score).toBe(11);
    // The Combo Bonus itself is removed from the game.
    expect(out.removed).toContain(ids[0]);
  });
});

describe('Mercenary turn pool and win condition', () => {
  test('each ended turn spends one turn and a wrap scores the Round', () => {
    const before = makeGame(2);
    let state = before;
    seq += 1;
    const id = `b4m-ma-057#turn${seq}`;
    state = {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId: 'b4m-ma-057', location: { zone: 'mansionDeck', index: 0 } } },
    };
    state = b4mMercenaryAddToCombo(state, 0, [id]);
    // Seat 0 ends; next seat is 1, so the Round is still open.
    const afterFirst = b4mMercenaryAfterTurnEnd({ ...state, activeSeat: 1 }, 0);
    expect(afterFirst.b4mMercenary?.turnsRemaining).toBe(13);
    expect(afterFirst.b4mMercenary?.teams[0]?.comboPile).toContain(id);
    // Seat 1 ends; the order wraps back to 0 and the Round scores.
    const afterWrap = b4mMercenaryAfterTurnEnd({ ...afterFirst, activeSeat: 0 }, 1);
    expect(afterWrap.b4mMercenary?.turnsRemaining).toBe(12);
    expect(afterWrap.b4mMercenary?.teams[0]?.comboPile).toEqual([]);
    expect(afterWrap.b4mMercenary?.teams[0]?.score).toBeGreaterThan(0);
  });

  test('the highest Combo total wins; turns depleted ends the game', () => {
    const before = makeGame(2);
    const state: GameState = {
      ...before,
      b4mMercenary: {
        ...before.b4mMercenary!,
        turnsRemaining: 0,
        teams: before.b4mMercenary!.teams.map(t => (t.seats.includes(0) ? { ...t, score: 9 } : { ...t, score: 4 })),
      },
    };
    const win = checkWinBase(state);
    expect(win.gameOver).toBe(true);
    expect(win.endReason).toBe('mercenaryScore');
    expect(win.winners).toEqual([0]);
  });

  test('defeating the BOSS does not end a solo Mercenary game', () => {
    const before = makeGame(1);
    const state: GameState = {
      ...before,
      endInfectedCardId: before.mansionDeck.find(id => before.cards[id]?.cardId === 'b4m-ma-074'),
    };
    const win = b4mMercenaryCheckWin(state);
    expect(win.gameOver).toBe(false);
  });
});

describe('Mercenary elimination (p.24)', () => {
  test('a Character at 0 Health is eliminated instead of being turned face down', () => {
    const before = makeGame(2);
    const { state: withJavo } = putOnTop(before, 'b4m-ma-001');
    // Unarmed vs a 15-Health J'avo: 0 Damage dealt, 10 Damage taken.
    const state: GameState = {
      ...withJavo,
      seats: withJavo.seats.map(s => (s.seat === 0
        ? { ...s, hp: 5, exploresLeft: Math.max(s.exploresLeft, 1), turnAmmo: 0 }
        : s)),
    };
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.seats[0]?.hp).toBe(0);
    expect(out.seats[0]?.downed).toBe(false);
    expect(out.seats[0]?.dead).toBe(true);
    // "if all of a Team's Characters are at 0, that Team loses."
    const win = checkWinBase(out);
    expect(win.gameOver).toBe(true);
    expect(win.winners).toEqual([1]);
  });

  test('Co-Op Story Mode still turns a Character face down', () => {
    const before = makeCoopGame();
    const { state: withJavo } = putOnTop(before, 'b4m-ma-001');
    const state: GameState = {
      ...withJavo,
      seats: withJavo.seats.map(s => (s.seat === 0
        ? { ...s, hp: 5, exploresLeft: Math.max(s.exploresLeft, 1), turnAmmo: 0 }
        : s)),
    };
    const out = applyAction(state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.seats[0]?.dead ?? false).toBe(false);
    expect(out.seats[0]?.downed).toBe(true);
  });
});