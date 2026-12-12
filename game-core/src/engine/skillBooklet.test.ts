import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario, isSkillSystemScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Complete Scenario Booklet v2 Skill System Modification scenarios (p.6):
 * Additional Benefits and Hand To Hand (Mercenaries), Law Of Thieves
 * (Premier + Mercenaries), Old Meets New (Alliance + Mercenaries). The
 * Skill draft always runs for them — no lobby toggle needed.
 */

const IDS: readonly ScenarioId[] = [
  'additionalBenefits', 'handToHand', 'lawOfThieves', 'oldMeetsNew',
];

function makeGame(id: ScenarioId, skillSystem?: boolean): GameState {
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      scenario: id,
      seed: 7,
      players: [
        { name: 'P1', controller: 'human', characterCardId: 'ch-001' },
        { name: 'P2', controller: 'human', characterCardId: 'ch-002' },
      ],
      ...(skillSystem !== undefined ? { skillSystem } : {}),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
  );
}

describe('booklet Skill System scenarios — data', () => {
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

  test('the pool always carries the 30 Skill cards, toggle or not', () => {
    for (const id of IDS) {
      const skills = cardsForScenario(id).filter(c => c.type === 'skill');
      expect(skills, id).toHaveLength(30);
      expect(isSkillSystemScenario(id), id).toBe(true);
    }
    expect(isSkillSystemScenario('firstTimer')).toBe(false);
  });
});

describe('booklet Skill System scenarios — setup', () => {
  test('the draft runs automatically without the skillSystem flag', () => {
    for (const id of IDS) {
      const s = makeGame(id);
      expect(s.phase, id).toBe('skillDraft');
      expect(s.skillDraft, id).toBeDefined();
      expect(s.skillDraft!.hands[0], id).toHaveLength(5);
      expect(s.skillDraft!.hands[1], id).toHaveLength(5);
      expect(s.prompts[0]?.payload?.kind, id).toBe('skillDraftPick');
    }
  });

  test('mansion is the Mercenaries mansion and the game is not Mercenary Mode', () => {
    const s = makeGame('additionalBenefits');
    expect(s.b4mMercenary).toBeUndefined();
    const ids = s.mansionDeck.map(mid => s.cards[mid]?.cardId);
    expect(ids).toContain('ma-073');
  });
});
