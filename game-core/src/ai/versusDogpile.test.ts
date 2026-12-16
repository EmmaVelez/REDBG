import { describe, expect, it } from 'vitest';
import { setup } from '../engine/game';
import { applyAction } from '../engine/actions';
import { cardsForScenario, pilesForScenario, SCENARIOS } from '../data/cards';
import {
  chooseGreedyAction,
  choosePlayoutAction,
  versusAttackAdjustment,
  KILL_FEED_PENALTY,
  LEADER_DOWN_BONUS,
} from './policy';
import type { Action, GameState } from '../types';

/**
 * Versus kill-ownership regression (the "all bots vs the human" dogpile fix).
 *
 * Reported: every bot piles the same (lowest-seat / weakest) Character, the
 * last bot in the seat order lands the finishing blow, and that bot runs away
 * with the game. Root cause: the 1-ply scorer priced every attack as if THIS
 * seat collects the Defeat, so bots never asked who is actually seated to take
 * the kill — chip damage to a target a rival can finish gifts that rival the
 * Decoration that is the whole Versus win condition.
 *
 * The fix (policy.ts `versusAttackAdjustment`): an attack that leaves the
 * defender finishable by an alive, standing seat BETWEEN the attacker and the
 * defender's next turn is worth -KILL_FEED_PENALTY (we are feeding a rival),
 * and a lethal attack on a defender one kill from victory (2 Decorations)
 * earns LEADER_DOWN_BONUS (stop the win-leader, don't bunny-hunt).
 */

function scenarioDef() {
  return SCENARIOS.find(s => s.id === 'quickAndEasy') as
    | { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> }
    | undefined;
}

function versus4(over?: (s: GameState) => GameState): GameState {
  const base = setup(
    {
      scenario: 'quickAndEasy',
      seed: 7,
      players: [
        { name: 'A', controller: 'human', characterCardId: 'ch-001' },
        { name: 'B', controller: 'human', characterCardId: 'ch-002' },
        { name: 'C', controller: 'human', characterCardId: 'ch-003' },
        { name: 'D', controller: 'human', characterCardId: 'ch-004' },
      ],
    },
    cardsForScenario('quickAndEasy'),
    pilesForScenario('quickAndEasy'),
    scenarioDef()?.mansionCards,
  );
  return over ? over(base) : base;
}

function tuneSeat(s: GameState, seat: number, over: Partial<GameState['seats'][number]>): GameState {
  return { ...s, seats: s.seats.map((p, i) => (i === seat ? { ...p, ...over } : p)) };
}

/** Register fresh card instances in the requested zones (versus.test pattern). */
function withCards(
  st: GameState,
  entries: ReadonlyArray<{ id: string; cardId: string; zone: 'hand' | 'discard' | 'inventory' | 'playArea' }>,
): GameState {
  const cards = { ...st.cards };
  for (const e of entries) {
    cards[e.id] = { instanceId: e.id, cardId: e.cardId, location: { zone: e.zone, index: 0 } };
  }
  return { ...st, cards };
}

/**
 * Seat 1 is the attacker, armed with a 25-damage Longbow. Seat 0 (the lowest
 * seat — what a human host occupies) is the victim at 40 HP, seat 2 is a
 * finisher (two Longbows, est. 50 damage), seat 3 is a bystander. An attack
 * from seat 1 on seat 0 leaves 15 HP — steadily finishable by seat 2, which
 * acts before seat 0's turn — so it is a feed.
 */
function feedBoard(): GameState {
  let s = versus4();
  s = tuneSeat(s, 0, {
    hp: 40, decorations: 0,
    hand: [], inventory: [], discard: [], playArea: [],
    turnAmmo: 0, turnGold: 0, actionsLeft: 0, buysLeft: 0, exploresLeft: 0,
  });
  s = tuneSeat(s, 1, {
    hp: 100, decorations: 0,
    hand: ['we-002#a1'], inventory: [], discard: [], playArea: [],
    turnAmmo: 50, turnGold: 0, actionsLeft: 1, buysLeft: 1, exploresLeft: 1,
  });
  s = tuneSeat(s, 2, {
    hp: 100, decorations: 0,
    hand: ['we-002#r1', 'we-002#r2'], inventory: [], discard: [], playArea: [],
    turnAmmo: 0, turnGold: 0, actionsLeft: 0, buysLeft: 0, exploresLeft: 0,
  });
  s = tuneSeat(s, 3, {
    hp: 90, decorations: 0,
    hand: [], inventory: [], discard: [], playArea: [],
    turnAmmo: 0, turnGold: 0, actionsLeft: 0, buysLeft: 0, exploresLeft: 0,
  });
  return { ...withCards(s, [
    { id: 'we-002#a1', cardId: 'we-002', zone: 'hand' },
    { id: 'we-002#r1', cardId: 'we-002', zone: 'hand' },
    { id: 'we-002#r2', cardId: 'we-002', zone: 'hand' },
  ]), activeSeat: 1 };
}

/**
 * Seat 0 is armed (25-damage Longbow, six-shooter-free board). Seat 1 is a
 * walkover (20 HP, no weapons, no Decoration) the attacker can kill, and
 * seat 2 is the win-leader at 20 HP with 2 Decorations (one kill from victory).
 */
function leaderBoard(): GameState {
  let s = versus4();
  s = tuneSeat(s, 0, {
    hp: 100, decorations: 0,
    hand: ['we-002#a1'], inventory: [], discard: [], playArea: [],
    turnAmmo: 50, turnGold: 0, actionsLeft: 1, buysLeft: 1, exploresLeft: 1,
  });
  s = tuneSeat(s, 1, {
    hp: 20, decorations: 0,
    hand: [], inventory: [], discard: [], playArea: [],
    turnAmmo: 0, turnGold: 0, actionsLeft: 0, buysLeft: 0, exploresLeft: 0,
  });
  s = tuneSeat(s, 2, {
    hp: 20, decorations: 2,
    hand: [], inventory: [], discard: [], playArea: [],
    turnAmmo: 0, turnGold: 0, actionsLeft: 0, buysLeft: 0, exploresLeft: 0,
  });
  s = tuneSeat(s, 3, {
    hp: 100, decorations: 0,
    hand: [], inventory: [], discard: [], playArea: [],
    turnAmmo: 0, turnGold: 0, actionsLeft: 0, buysLeft: 0, exploresLeft: 0,
  });
  return { ...withCards(s, [{ id: 'we-002#a1', cardId: 'we-002', zone: 'hand' }]), activeSeat: 0 };
}

describe('versus kill-ownership (anti-feed)', () => {
  it('marks a softening attack that gifts a rival the kill as negative', () => {
    const s = feedBoard();
    const action: Action = { type: 'attack', seat: 1, targetSeat: 0, weapons: ['we-002#a1'] };
    const next = applyAction(s, action);
    // 40 - 25 = 15 HP left; seat 2, acting before seat 0's turn, has 50 damage.
    expect(next.seats[0]!.hp).toBe(15);
    expect(versusAttackAdjustment(s, action, next)).toBe(-KILL_FEED_PENALTY);
  });

  it('does not penalise an attack no rival can finish', () => {
    const s = feedBoard();
    // Attacking seat 2 leaves 75 HP — above the finisher's reach, so no gift.
    const action: Action = { type: 'attack', seat: 1, targetSeat: 2, weapons: ['we-002#a1'] };
    const next = applyAction(s, action);
    expect(versusAttackAdjustment(s, action, next)).toBe(0);
  });

  it('never penalises the kill the attacker lands itself', () => {
    const s = leaderBoard();
    const action: Action = { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-002#a1'] };
    const next = applyAction(s, action);
    expect(next.seats[1]!.downed).toBe(true);
    expect(versusAttackAdjustment(s, action, next)).toBe(0);
  });

  it('stays silent outside Versus and for non-attack actions', () => {
    const s = feedBoard();
    const attack: Action = { type: 'attack', seat: 1, targetSeat: 0, weapons: ['we-002#a1'] };
    const next = applyAction(s, attack);
    expect(versusAttackAdjustment({ ...s, versusMode: undefined }, attack, next)).toBe(0);
    expect(versusAttackAdjustment(s, { type: 'buy', seat: 1, pileId: 'p1' }, s)).toBe(0);
    expect(versusAttackAdjustment(s, { type: 'endTurn', seat: 1 }, s)).toBe(0);
  });

  it('greedy bot turns away from the victim it would otherwise feed to a rival', () => {
    // Seat 1's only tempting target is seat 0 (the weakest / lowest seat); a
    // swing there hands seat 2 the kill, so the bot must pick another target.
    const s = feedBoard();
    const chosen = chooseGreedyAction(s, 1);
    expect(chosen.type).toBe('attack');
    if (chosen.type === 'attack') {
      expect(chosen.targetSeat).not.toBe(0);
      expect(chosen.targetSeat).toBe(2); // deterministic: first non-fed target
    }
  });

  it('playout bot agrees and does not initiate the pile-on', () => {
    const s = feedBoard();
    const chosen = choosePlayoutAction(s, 1);
    if (chosen.type === 'attack') {
      expect(chosen.targetSeat).not.toBe(0);
    }
  });
});

describe('versus win-leader focus', () => {
  it('prefers downing the 2-Decoration leader (one kill from victory) over a walkover', () => {
    const s = leaderBoard();
    const chosen = chooseGreedyAction(s, 0);
    expect(chosen.type).toBe('attack');
    if (chosen.type === 'attack') expect(chosen.targetSeat).toBe(2);
  });

  it('credits a lethal blow on the win-leader with the leader bonus', () => {
    const s = leaderBoard();
    const action: Action = { type: 'attack', seat: 0, targetSeat: 2, weapons: ['we-002#a1'] };
    const next = applyAction(s, action);
    expect(next.seats[2]!.downed).toBe(true);
    expect(versusAttackAdjustment(s, action, next)).toBe(LEADER_DOWN_BONUS);
  });
});