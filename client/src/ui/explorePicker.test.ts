import { describe, it, expect } from 'vitest';
import {
  setup,
  startTurn,
  cardsForScenario,
  pilesForScenario,
  enumerateLegalActions,
} from '@re/game-core';
import type { GameState } from '@re/game-core';
import { evaluateExploreCombo, bestExploreCombo, legalAttacks } from './explorePicker';

/**
 * Versus Mode has no Mansion, so the ActionBar's weapon picker submits an
 * Attack instead of an Explore. Legality must therefore be checked against the
 * engine's Attack actions — checking the (empty) Explore set would label every
 * selection illegal and disable the Attack buttons.
 */

function versusState(): GameState {
  const base = setup(
    {
      seed: 5,
      players: [
        { name: 'Me', controller: 'human' },
        { name: 'Bot', controller: 'human' },
      ],
      scenario: 'quickAndEasy',
    },
    cardsForScenario('quickAndEasy'),
    pilesForScenario('quickAndEasy'),
  );
  // A 0-ammo Knife guarantees an affordable Attack on turn 1.
  const knifeId = 'we-004#probe';
  const prepared: GameState = {
    ...base,
    activeSeat: 0,
    cards: {
      ...base.cards,
      [knifeId]: { instanceId: knifeId, cardId: 'we-004', location: { zone: 'hand', index: 0 } },
    },
    seats: base.seats.map((p, i) =>
      i === 0 ? { ...p, hand: [knifeId, ...p.hand], exploresLeft: 1, turnAmmo: 10 } : p),
  };
  return startTurn(prepared);
}

describe('Versus attack combo evaluation', () => {
  it('accepts a combo the engine enumerates as an Attack', () => {
    const s = versusState();
    const attacks = legalAttacks(s, 0);
    expect(attacks.length).toBeGreaterThan(0);
    const knifeAttack = attacks.find(a => (a.weapons ?? []).includes('we-004#probe'));
    expect(knifeAttack).toBeDefined();
    const result = evaluateExploreCombo(
      s,
      0,
      knifeAttack!.weapons ?? [],
      1,
      knifeAttack!.leader,
      knifeAttack!.ammoByWeapon,
      'attack',
    );
    expect(result.legal).toBe(true);
    expect(result.reason).toBeNull();
  });

  it('still reports the same combo as illegal for Explore in Versus', () => {
    const s = versusState();
    const knifeAttack = legalAttacks(s, 0).find(a => (a.weapons ?? []).includes('we-004#probe'));
    expect(knifeAttack).toBeDefined();
    const result = evaluateExploreCombo(
      s,
      0,
      knifeAttack!.weapons ?? [],
      1,
      knifeAttack!.leader,
      knifeAttack!.ammoByWeapon,
      'explore',
    );
    expect(result.legal).toBe(false);
  });

  it('enumerates no Explore actions in Versus', () => {
    const s = versusState();
    const explores = enumerateLegalActions(s, 0).filter(a => a.type === 'explore');
    expect(explores).toHaveLength(0);
  });

  it('pre-selects an attack combo as the default selection in Versus', () => {
    const s = versusState();
    const best = bestExploreCombo(s, 0, 'main', 'attack');
    expect(best).not.toBeNull();
    expect(best).toContain('we-004#probe');
    // Explore mode has no legal combo, so Versus must not fall back to it.
    expect(bestExploreCombo(s, 0, 'main', 'explore')).toBeNull();
  });
});