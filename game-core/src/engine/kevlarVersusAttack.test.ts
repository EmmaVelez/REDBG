import { describe, expect, test } from 'vitest';
import { applyAction } from './actions';
import { setup } from './game';
import { cardsForScenario, pilesForScenario } from '../data/cards';
import type { GameState } from '../types';

/**
 * Kevlar Jacket (MA-054o) at the Versus / Infected-character attack site:
 *  - the target is held at pre-attack Health until the jacket is resolved,
 *  - accepting moves the jacket to the bottom of the Mansion and prevents the
 *    whole hit,
 *  - declining lands the full hit — and, when the hit is lethal in Versus, the
 *    same Decoration / defeat semantics as every other held attack window.
 *
 * Quick and Easy is the Versus scenario (versus: true). The attacker plays a
 * Handgun (10 damage); the defender wears the jacket.
 */

const human = (name: string) => ({ name, controller: 'human' as const });

function vsGame(over: (s: GameState) => GameState = s => s): GameState {
  const s = setup(
    { scenario: 'quickAndEasy', seed: 7, players: [human('A'), human('B')] },
    cardsForScenario('quickAndEasy'),
    pilesForScenario('quickAndEasy'),
    [],
  );
  return over(s);
}

/** Register fresh card instances in the player Zones. */
function withInstances(st: GameState, ids: readonly string[]): GameState {
  const cards = { ...st.cards };
  for (const id of ids) {
    const cardId = id.split('#')[0]!;
    cards[id] = { instanceId: id, cardId, location: { zone: 'hand', index: 0 } };
  }
  return { ...st, cards };
}

/** A lethal-loss rig: defender at 5 HP, one Handgun hit (10 damage). */
function lethalRig(): GameState {
  const base = vsGame(s => ({
    ...s,
    activeSeat: 0,
    seats: s.seats.map((p, i) => (i === 0
      ? { ...p, hand: ['we-009#h1'], turnAmmo: 20, exploresLeft: 1, hp: 100, maxHp: 100 }
      : {
          ...p,
          hp: 5,
          attached: ['ma-054o#j'],
          hand: [],
          discard: [],
          playArea: [],
          inventory: ['am-001#i1', 'am-001#i2', 'am-001#i3', 'am-001#i4', 'am-001#i5'],
        })),
  }));
  return withInstances(base, ['we-009#h1', 'ma-054o#j', 'am-001#i1', 'am-001#i2', 'am-001#i3', 'am-001#i4', 'am-001#i5']);
}

/** A survivable rig: defender at 100 HP, one Handgun hit (10 damage). */
function survivableRig(): GameState {
  const base = vsGame(s => ({
    ...s,
    activeSeat: 0,
    seats: s.seats.map((p, i) => (i === 0
      ? { ...p, hand: ['we-009#h1'], turnAmmo: 20, exploresLeft: 1, hp: 100, maxHp: 100 }
      : { ...p, hp: 100, attached: ['ma-054o#j'] })),
  }));
  return withInstances(base, ['we-009#h1', 'ma-054o#j']);
}

function attackerShot(s: GameState) {
  return applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#h1'] });
}

describe('Kevlar Jacket at the Versus attack site', () => {
  test('a lethal hit is HELD: target untouched until the jacket is resolved', () => {
    const after = attackerShot(lethalRig());
    const prompt = after.prompts.find(p => p.payload?.kind === 'kevlarJacket');
    expect(prompt).toBeDefined();
    expect(prompt!.seat).toBe(1);
    expect(prompt!.options).toEqual(['Prevent the damage', 'Decline']);
    expect(prompt!.payload?.amount).toBe('10');
    // Target held at pre-attack Health and keeps the jacket while held.
    expect(after.seats[1]!.hp).toBe(5);
    expect(after.seats[1]!.attached).toContain('ma-054o#j');
  });

  test('accepting prevents the damage: jacket to the bottom of the Mansion, no defeat', () => {
    const after = attackerShot(lethalRig());
    const prompt = after.prompts.find(p => p.payload?.kind === 'kevlarJacket')!;
    const accepted = applyAction(after, { type: 'chooseOption', seat: 1, promptId: prompt.id, option: 0 });
    expect(accepted.seats[1]!.hp).toBe(5);
    expect(accepted.seats[1]!.attached).not.toContain('ma-054o#j');
    expect(accepted.mansionDeck.filter(id => id === 'ma-054o#j')).toHaveLength(1);
    expect(accepted.seats[1]!.downed).toBe(false);
    expect(accepted.seats[1]!.hp).toBeGreaterThan(0);
    expect(accepted.seats[0]!.decorations).toBe(0);
  });

  test('declining lands the full hit: target defeated, attacker gains a Decoration', () => {
    const after = attackerShot(lethalRig());
    const prompt = after.prompts.find(p => p.payload?.kind === 'kevlarJacket')!;
    const declined = applyAction(after, { type: 'chooseOption', seat: 1, promptId: prompt.id, option: 1 });
    // Versus Mode: defeat (face-down), never permanent death.
    const defender = declined.seats[1]!;
    expect(defender.hp).toBe(0);
    expect(defender.downed).toBe(true);
    expect(defender.dead).toBe(false);
    expect(declined.seats[0]!.decorations).toBe(1);
    // No Weapons to loot -> no loot prompt; defender resets to a 5-card hand.
    expect(declined.prompts.filter(p => p.payload?.kind === 'versusLoot')).toHaveLength(0);
    expect(defender.hand).toHaveLength(5);
  });

  test('a non-lethal hit is settled with the jacket, and the jacket stays if declined', () => {
    const after = attackerShot(survivableRig());
    const prompt = after.prompts.find(p => p.payload?.kind === 'kevlarJacket')!;
    expect(after.seats[1]!.hp).toBe(100);

    const accepted = applyAction(after, { type: 'chooseOption', seat: 1, promptId: prompt.id, option: 0 });
    expect(accepted.seats[1]!.hp).toBe(100);
    expect(accepted.seats[1]!.attached).not.toContain('ma-054o#j');
    expect(accepted.mansionDeck.filter(id => id === 'ma-054o#j')).toHaveLength(1);

    const declined = applyAction(after, { type: 'chooseOption', seat: 1, promptId: prompt.id, option: 1 });
    expect(declined.seats[1]!.hp).toBe(90);
    expect(declined.seats[1]!.attached).toContain('ma-054o#j');
    expect(declined.seats[0]!.decorations).toBe(0);
    expect(declined.seats[1]!.downed).toBe(false);
  });
});
