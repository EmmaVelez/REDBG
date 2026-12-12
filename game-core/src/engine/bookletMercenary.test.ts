import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Complete Scenario Booklet v2 Mercenary Mode scenarios (pp.9-13) plus the
 * Mercenaries-set Story scenarios (p.9): pile lists transcribed from the
 * booklet, Mercenary Mode scenarios on the Premier Mercenary engine
 * (teams, 15-turn clock, Bonus-card Mansion modification).
 */

const MERCENARY_IDS: readonly ScenarioId[] = [
  'quickTactics', 'weaponClub', 'drawPower', 'differentMethods',
  'infestedPoliceStation', 'infestedGunShop',
  'infestedSupplyDepotOutbreak', 'infestedShoppingMallOutbreak',
  'sacrifice', 'sluggish', 'zombieHunters',
  'infestedShoppingMall', 'infestedSupplyDepot',
  'specialForcesOutbreak', 'jackOfAllTradesOutbreak', 'limitedMovementOutbreak',
];

const STORY_IDS: readonly ScenarioId[] = [
  'neophyte', 'standardPlay', 'easyActions', 'giveaway',
  'goldenStandard', 'interaction', 'buyingSpree', 'control',
  'bigInventoryWins', 'everyWayOut',
];

function makeGame(id: ScenarioId): GameState {
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      scenario: id,
      seed: 7,
      players: [
        { name: 'P1', controller: 'human', characterCardId: 'ch-001' },
        { name: 'P2', controller: 'human', characterCardId: 'ch-002' },
      ],
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
  );
}

function countStarting(state: GameState, seat: number, cardId: string): number {
  const player = state.seats[seat];
  if (player === undefined) return 0;
  return [...player.hand, ...player.inventory].filter(id => state.cards[id]?.cardId === cardId).length;
}

describe('booklet Mercenary Mode scenarios — data', () => {
  test('every pile card resolves in the scenario pool', () => {
    for (const id of [...MERCENARY_IDS, ...STORY_IDS]) {
      const pool = new Set(cardsForScenario(id).map(c => c.id));
      for (const pile of pilesForScenario(id)) {
        for (const cardId of pile.cardIds) {
          expect(pool.has(cardId), `${id}/${pile.pileId}/${cardId}`).toBe(true);
        }
      }
    }
  });

  test('Mercenary Mode entries carry the mercenary marker; Story entries do not', () => {
    for (const id of MERCENARY_IDS) {
      const def = SCENARIOS.find(s => s.id === id) as { mercenary?: boolean } | undefined;
      expect(def?.mercenary, id).toBe(true);
    }
    for (const id of STORY_IDS) {
      const def = SCENARIOS.find(s => s.id === id) as { mercenary?: boolean } | undefined;
      expect(def).toBeDefined();
      expect(def?.mercenary, id).toBeUndefined();
    }
  });
});

describe('booklet Mercenary Mode scenarios — setup', () => {
  test('Quick Tactics auto-enables Premier Mercenary teams/clock and the Bonus Mansion', () => {
    const s = makeGame('quickTactics');
    expect(s.b4mMercenary?.mode).toBe('premier');
    expect(s.b4mMercenary?.turnsRemaining).toBe(15);
    expect(s.b4mMercenary?.teams.map(t => t.seats)).toEqual([[0], [1]]);
    const ids = s.mansionDeck.map(id => s.cards[id]?.cardId);
    expect(ids).toContain('ma-021');
    expect(ids).toContain('ma-018');
    expect(ids).toContain('ma-073'); // Mercenaries mansion infected
  });

  test('Infested Police Station plays on the Nightmare mansion with Bonus cards', () => {
    const s = makeGame('infestedPoliceStation');
    expect(s.b4mMercenary?.mode).toBe('premier');
    const ids = s.mansionDeck.map(id => s.cards[id]?.cardId);
    expect(ids).toContain('ma-054'); // Osmund Saddler (Nightmare mansion)
    expect(ids).toContain('ma-021');
  });

  test('Special Forces (Outbreak) auto-enables Mercenary Mode on the Outbreak mansion', () => {
    const s = makeGame('specialForcesOutbreak');
    expect(s.b4mMercenary?.mode).toBe('premier');
    const ids = s.mansionDeck.map(id => s.cards[id]?.cardId);
    expect(ids).toContain('ma-041'); // Outbreak mansion
    expect(ids).toContain('ma-021');
  });

  test('every new scenario setups cleanly with two players', () => {
    for (const id of [...MERCENARY_IDS, ...STORY_IDS]) {
      const s = makeGame(id);
      expect(s.seats).toHaveLength(2);
      expect(Object.keys(s.marketPiles).length).toBeGreaterThan(0);
      expect(s.mansionDeck.length).toBeGreaterThan(0);
    }
  });
});

describe('booklet Mercenaries Story scenarios — setup', () => {
  test('Neophyte uses the Mercenaries basic starting inventory and no Mercenary Mode', () => {
    const s = makeGame('neophyte');
    expect(s.b4mMercenary).toBeUndefined();
    // 7x Mercenaries Ammo x10, 1x Custom Standard Sidearm, 2x Reliable Blade.
    expect(countStarting(s, 0, 'am-005')).toBe(7);
    expect(countStarting(s, 0, 'we-049')).toBe(1);
    expect(countStarting(s, 0, 'we-050')).toBe(2);
    const ids = s.mansionDeck.map(id => s.cards[id]?.cardId);
    expect(ids).toContain('ma-073');
    expect(ids).not.toContain('ma-021'); // no Mercenary bonus modification in Story Mode
  });
});
