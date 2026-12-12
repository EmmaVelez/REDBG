import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Complete Scenario Booklet v2 Nightmare-set Story Mode scenarios
 * (pp.5,7,8): Premier + Nightmare, Alliance + Nightmare, and the combined
 * Premier + Alliance + Outbreak + Nightmare setups, all on the Nightmare
 * mansion. Pile lists transcribed from the booklet.
 */

const IDS: readonly ScenarioId[] = [
  'biggerIsBetter', 'surgingForward', 'ambition', 'biohazard', 'loadedForBear',
  'griefing', 'hoarding', 'disposable', 'millionaire', 'competitive',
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

describe('booklet Nightmare-set Story scenarios — data', () => {
  test('every pile card resolves in the scenario pool', () => {
    for (const id of IDS) {
      const pool = new Set(cardsForScenario(id).map(c => c.id));
      for (const pile of pilesForScenario(id)) {
        for (const cardId of pile.cardIds) {
          expect(pool.has(cardId), `${id}/${pile.pileId}/${cardId}`).toBe(true);
        }
      }
    }
  });

  test('each scenario deals the standard 18 Resource piles', () => {
    for (const id of IDS) {
      expect(pilesForScenario(id), id).toHaveLength(18);
    }
  });
});

describe('booklet Nightmare-set Story scenarios — setup', () => {
  test('setups cleanly on the Nightmare mansion without Mercenary Mode', () => {
    for (const id of IDS) {
      const s = makeGame(id);
      expect(s.seats, id).toHaveLength(2);
      expect(s.b4mMercenary, id).toBeUndefined();
      const ids = s.mansionDeck.map(mid => s.cards[mid]?.cardId);
      expect(ids, id).toContain('ma-054'); // Osmund Saddler (Nightmare mansion)
      expect(ids, id).toContain('ma-058');
      expect(Object.keys(s.marketPiles), id).toHaveLength(18);
    }
  });
});
