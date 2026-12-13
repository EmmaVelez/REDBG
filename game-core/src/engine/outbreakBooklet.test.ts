import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario, isOutbreakScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Complete Scenario Booklet v2 Outbreak Mode scenarios (pp.4-5): the
 * Alliance + Outbreak setups (Dawn Of Nightmares, Quick Game, Trouble
 * Around Every Corner, Resident Reaper), Explosions And Flames, and the
 * Premier + Outbreak setups (Infection Balance, Duplicity, Embrace The
 * Darkness) — all on the Outbreak mansion with Outbreak rules on. Plus the
 * two p.3 Outbreak Mode scenarios (Mega Money, A Gun Is A Gun), both
 * Premier + Alliance + Outbreak.
 */

const IDS: readonly ScenarioId[] = [
  'dawnOfNightmares', 'quickGame', 'troubleAroundEveryCorner', 'residentReaper',
  'explosionsAndFlames', 'infectionBalance', 'duplicity', 'embraceTheDarkness',
  'megaMoney', 'aGunIsAGun',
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

describe('booklet Outbreak Mode scenarios — data', () => {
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

  test('all carry the outbreak marker (and the original Outbreak does too)', () => {
    for (const id of IDS) {
      const def = SCENARIOS.find(s => s.id === id) as { outbreak?: boolean } | undefined;
      expect(def?.outbreak, id).toBe(true);
      expect(isOutbreakScenario(id), id).toBe(true);
    }
    expect(isOutbreakScenario('outbreak')).toBe(true);
    expect(isOutbreakScenario('firstTimer')).toBe(false);
  });
});

describe('booklet Outbreak Mode scenarios — setup', () => {
  test('setups cleanly with Outbreak rules on (Infection Deck, Tyrant win)', () => {
    for (const id of IDS) {
      const s = makeGame(id);
      expect(s.seats, id).toHaveLength(2);
      expect(Array.isArray(s.infectionDeck), id).toBe(true);
      expect(s.endInfectedCardId, id).toBe('ma-041');
      for (const seat of s.seats) {
        expect(seat.infectionCards, id).toEqual([]);
      }
      const ids = s.mansionDeck.map(mid => s.cards[mid]?.cardId);
      expect(ids, id).toContain('ma-041'); // Tyrant T-002 (Outbreak mansion)
      expect(Object.keys(s.marketPiles), id).toHaveLength(18);
    }
  });
});
