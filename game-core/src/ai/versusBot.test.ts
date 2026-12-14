import { describe, expect, it } from 'vitest';
import { setup } from '../engine/game';
import { applyAction } from '../engine/actions';
import { cardsForScenario, pilesForScenario, SCENARIOS } from '../data/cards';
import { chooseGreedyAction, choosePlayoutAction } from './policy';
import { enumerateLegalActions } from './enumerate';
import { validateAction } from '../engine/validate';
import type { GameState } from '../types';

/**
 * Versus Mode bots must BUILD damage: buy better Weapons with the gold
 * their Ammo earns instead of spamming starter-knife attacks forever
 * (and never attack bare-handed). Regression coverage for the versus
 * weapon-valuation fix in evaluate.ts (damage is the win condition).
 */

function versusGame(): GameState {
  const def = SCENARIOS.find(s => s.id === 'quickAndEasy');
  return setup(
    {
      scenario: 'quickAndEasy',
      seed: 7,
      players: [
        { name: 'P1', controller: 'human', characterCardId: 'ch-001' },
        { name: 'P2', controller: 'human', characterCardId: 'ch-002' },
      ],
    },
    cardsForScenario('quickAndEasy'),
    pilesForScenario('quickAndEasy'),
    (def as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
  );
}

function tune(s: GameState, seat: number, over: Partial<GameState['seats'][number]>): GameState {
  return { ...s, seats: s.seats.map((p, i) => (i === seat ? { ...p, ...over } : p)) };
}

function findCard(s: GameState, seat: number, cardId: string): string {
  const p = s.seats[seat]!;
  const zone = [...p.hand, ...p.inventory, ...p.discard, ...p.playArea].find(id => s.cards[id]?.cardId === cardId);
  if (zone === undefined) throw new Error(`no ${cardId} for seat ${seat}`);
  return zone;
}

describe('versus bot deck building', () => {
  it('buys the shotgun pile with the turn gold, then attacks armed', () => {
    let s = versusGame();
    const knife = findCard(s, 0, 'we-004');
    s = tune(s, 0, {
      hand: [knife],
      inventory: s.seats[0]!.inventory.filter(id => id !== knife),
      hp: 100,
      turnAmmo: 50,
      turnGold: 45,
      buysLeft: 1,
      exploresLeft: 1,
      actionsLeft: 1,
    });

    // Damage is the win condition in Versus: the shotgun buy (bought card
    // at full damage value) beats a starter-knife attack right now — and
    // buying does not spend the Explore, so the attack still follows.
    const first = chooseGreedyAction(s, 0);
    expect(first.type).toBe('buy');
    s = applyAction(s, first);
    // Whatever pile it picked (shotgun/grenade depending on the shuffle),
    // the bought card is a real damage upgrade over the starter knife.
    const bought = s.seats[0]!.discard.map(id => s.cards[id]?.cardId).filter(Boolean) as string[];
    const boughtDamage = bought.map(id => s.cardDefs[id]?.damage ?? 0);
    expect(Math.max(...boughtDamage)).toBeGreaterThanOrEqual(15);

    const second = chooseGreedyAction(s, 0);
    expect(second.type).toBe('attack');
    if (second.type === 'attack') {
      expect((second.weapons ?? []).length).toBeGreaterThan(0);
    }
  });

  it('never volunteers a bare-handed attack', () => {
    let s = versusGame();
    const ammoCards = [...s.seats[0]!.hand, ...s.seats[0]!.inventory]
      .filter(id => s.cards[id]?.cardId === 'am-001');
    s = tune(s, 0, {
      hand: ammoCards.slice(0, 3),
      inventory: [],
      discard: [],
      playArea: [],
      turnGold: 0,
      exploresLeft: 1,
      buysLeft: 1,
    });
    const action = chooseGreedyAction(s, 0);
    if (action.type === 'attack') {
      expect((action.weapons ?? []).length + (action.infectionCardIds ?? []).length).toBeGreaterThan(0);
    }
    // The playout policy agrees.
    const playout = choosePlayoutAction(s, 0);
    if (playout.type === 'attack') {
      expect((playout.weapons ?? []).length + (playout.infectionCardIds ?? []).length).toBeGreaterThan(0);
    }
  });

  it('never attacks a downed player (enumeration and validator both refuse)', () => {
    let s = versusGame();
    const knife = findCard(s, 0, 'we-004');
    s = tune(s, 0, {
      hand: [knife],
      inventory: s.seats[0]!.inventory.filter(id => id !== knife),
      hp: 100,
      turnAmmo: 50,
      turnGold: 0,
      exploresLeft: 1,
    });
    // Down seat 1: a face-down Character cannot be attacked.
    s = tune(s, 1, { downed: true, hp: 0 });

    const attacks = enumerateLegalActions(s, 0).filter(a => a.type === 'attack');
    expect(attacks.some(a => a.type === 'attack' && a.targetSeat === 1)).toBe(false);

    const verdict = validateAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: [knife] });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toContain('downed');
  });
});
