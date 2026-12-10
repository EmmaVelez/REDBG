import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { resolveExplore, resolveMultiExplore } from './explore';
import type { ExploreWeapon } from './explore';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { BACK_FOR_MORE_CARDS } from '../data/backForMore';
import type { CardDef, GameState, InfectedEffect } from '../types';

/**
 * Back For More Infected effects:
 *
 * - Tag resistance / weakness: "takes -10 Damage from 'Melee' Weapons",
 *   "+10 Damage from 'Knife' Weapons".
 * - On-Reveal area damage: "deals 10 Damage to all Characters" (MA-038CM/041/
 *   045), wired into both the single- and multi-Explore reducers.
 *
 * The "when not Defeated" board clauses (gain Ammo, move piles, pass cards)
 * stay text-only approximations — see docs/rules/BACK-FOR-MORE-ENGINE-SPEC.md.
 */

function card(id: string): CardDef {
  const def = BACK_FOR_MORE_CARDS.find(c => c.id === id);
  if (def === undefined) throw new Error(`missing ${id}`);
  return def as CardDef;
}

const melee: ExploreWeapon = { damage: 25, ammoReq: 0, tags: ['melee'] };
const knife: ExploreWeapon = { damage: 25, ammoReq: 0, tags: ['knife'] };
const none: ExploreWeapon = { damage: 25, ammoReq: 0, tags: [] };

function withEffects(id: string, effects: readonly InfectedEffect[]): CardDef {
  return { ...card(id), infectedEffects: effects };
}

describe('Back For More — Infected tag modifiers', () => {
  test('a Melee-resistant Infected survives a Melee hit but not an equal Knife hit', () => {
    const javo = card('b4m-ma-015'); // 20 HP, -10 Damage from Melee
    const meleeHit = resolveExplore({ weapons: [melee], ammo: 0, bonusDamage: 0, revealed: javo });
    const knifeHit = resolveExplore({ weapons: [knife], ammo: 0, bonusDamage: 0, revealed: javo });
    expect(meleeHit.kind).toBe('notDefeated');
    expect(knifeHit.kind).toBe('defeated');
  });

  test('"Knife and Melee" applies the reduction once, not once per matched tag', () => {
    // MA-023JM: -5 from Knife and Melee. A weapon tagged both must only lose 5.
    const rask = withEffects('b4m-ma-023jm', [
      { kind: 'damageReductionFromTag', tag: 'knife', amount: 5 },
      { kind: 'damageReductionFromTag', tag: 'melee', amount: 5 },
    ]);
    const both: ExploreWeapon = { damage: 30, ammoReq: 0, tags: ['knife', 'melee'] };
    const out = resolveExplore({ weapons: [both], ammo: 0, bonusDamage: 0, revealed: rask });
    expect(out.kind).toBe('defeated');
    if (out.kind === 'defeated') expect(out.damage).toBe(25);
  });

  test('a Melee-weak Infected takes +10 from Melee (MA-050)', () => {
    const weak = card('b4m-ma-050'); // 100 HP, +10 Damage from Melee
    const hit: ExploreWeapon = { damage: 95, ammoReq: 0, tags: ['melee'] };
    const plain: ExploreWeapon = { damage: 95, ammoReq: 0, tags: [] };
    const out = resolveExplore({ weapons: [hit], ammo: 0, bonusDamage: 0, revealed: weak });
    const without = resolveExplore({ weapons: [plain], ammo: 0, bonusDamage: 0, revealed: weak });
    expect(out.kind).toBe('defeated');
    if (out.kind === 'defeated') expect(out.damage).toBe(105);
    expect(without.kind).toBe('notDefeated');
  });

  test('"cannot take Damage from Knife/Melee" (MA-036CM) is never defeated by them', () => {
    const mesec = card('b4m-ma-036cm');
    const meleeOut = resolveExplore({ weapons: [melee], ammo: 0, bonusDamage: 0, revealed: mesec });
    const knifeOut = resolveExplore({ weapons: [knife], ammo: 0, bonusDamage: 0, revealed: mesec });
    expect(meleeOut.kind).toBe('notDefeated');
    expect(knifeOut.kind).toBe('notDefeated');
  });

  test('multi-Explore applies the resistance to the pooled Damage', () => {
    const javo = card('b4m-ma-015');
    const resistant = resolveMultiExplore({
      damage: 25,
      revealed: [{ cardId: javo.id, hp: javo.hp ?? 0, attack: 0, infectedEffects: javo.infectedEffects }],
      weapons: [melee],
    });
    const plain = resolveMultiExplore({
      damage: 25,
      revealed: [{ cardId: javo.id, hp: javo.hp ?? 0, attack: 0, infectedEffects: javo.infectedEffects }],
      weapons: [none],
    });
    expect(resistant.defeated).toBe(false);
    expect(plain.defeated).toBe(true);
  });
});

function makeGame(id: ScenarioId): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 9,
      players: [
        { name: 'P1', controller: 'bot' as const, characterCardId: 'b4m-ch-001' },
        { name: 'P2', controller: 'bot' as const, characterCardId: 'b4m-ch-013' },
      ],
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

function putOnTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#inf${seq}`;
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

function withExplores(state: GameState, seat: number, count: number): GameState {
  return { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, exploresLeft: count } : s)) };
}

describe('Back For More — on-Reveal area damage', () => {
  test('single Explore: MA-045 deals 10 to every Character', () => {
    let s = makeGame('b4mChris1');
    // Enough Damage to Defeat the 60 HP Ustanak, so only the reveal effect hurts.
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    const hpBefore = s.seats.map(x => x.hp);
    const top = putOnTop(s, 'b4m-ma-045');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats.map(x => x.hp)).toEqual(hpBefore.map(h => h - 10));
  });

  test('multi Explore: two MA-045 stack to 20 to every Character', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = withExplores(s, 0, 5);
    const hpBefore = s.seats.map(x => x.hp);
    s = putOnTop(s, 'b4m-ma-045').state;
    s = putOnTop(s, 'b4m-ma-045').state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });

    expect(out.seats.map(x => x.hp)).toEqual(hpBefore.map(h => h - 20));
  });

  test('MA-047 hits the Character with the most Decorations', () => {
    let s = makeGame('b4mChris1');
    s = {
      ...s,
      seats: s.seats.map(x => (x.seat === 0
        ? { ...x, weaponDamageBonusThisTurn: 200 }
        : { ...x, decorations: 5 })),
    };
    const hpBefore = s.seats.map(x => x.hp);
    s = putOnTop(s, 'b4m-ma-047').state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats[0]?.hp).toBe(hpBefore[0]);
    expect(out.seats[1]?.hp).toBe((hpBefore[1] ?? 0) - 20);
  });

  test('MA-049 not Defeated: each non-Exploring Character takes 20', () => {
    let s = makeGame('b4mChris1');
    const hpBefore = s.seats.map(x => x.hp);
    s = putOnTop(s, 'b4m-ma-049').state;

    // No weapons: 0 Damage against 80 Health, so the Infected survives.
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats[1]?.hp).toBe((hpBefore[1] ?? 0) - 20);
    // The explorer still takes the printed Attack for the failed battle.
    expect(out.seats[0]?.hp).toBe((hpBefore[0] ?? 0) - 60);
  });
});