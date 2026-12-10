import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { cardsForScenario, pilesForScenario, SCENARIOS } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import {
  b4mActiveCampaignSkills,
  b4mBuyCampaignSkill,
  b4mCampaignPointsEarned,
  b4mCampaignSkillActive,
  b4mOwnedCampaignSkills,
} from './campaignSkills';
import type { GameState } from '../types';

function makeGame(setupOverrides: { campaignSkills?: Record<number, readonly string[]>; campaignPoints?: Record<number, number> } = {}): GameState {
  const id = 'b4mJake1' as ScenarioId;
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: [{ name: 'P1', controller: 'human' }, { name: 'P2', controller: 'human' }],
      ...setupOverrides,
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

function withDecorations(state: GameState, seat: number, decorations: number): GameState {
  return {
    ...state,
    seats: state.seats.map(s => (s.seat === seat ? { ...s, decorations } : s)),
  };
}

describe('Back For More - Campaign Skills', () => {
  test('setup carries bought Skills and banked points', () => {
    const state = makeGame({
      campaignSkills: { 0: ['b4m-cs-001'], 1: ['b4m-cs-008'] },
      campaignPoints: { 0: 40, 1: 100 },
    });
    expect(b4mOwnedCampaignSkills(state, 0)).toEqual(['b4m-cs-001']);
    expect(b4mOwnedCampaignSkills(state, 1)).toEqual(['b4m-cs-008']);
    expect(state.b4mCampaignPoints).toEqual({ 0: 40, 1: 100 });
  });

  test('a Skill only applies once its Decoration requirement is met', () => {
    const state = makeGame({ campaignSkills: { 0: ['b4m-cs-001'], 1: ['b4m-cs-008'] } });
    expect(b4mCampaignSkillActive(state, 0, 'b4m-cs-001')).toBe(false);
    expect(b4mCampaignSkillActive(withDecorations(state, 0, 5), 0, 'b4m-cs-001')).toBe(true);
    // CS-008 has requirement 0.
    expect(b4mCampaignSkillActive(state, 1, 'b4m-cs-008')).toBe(true);
    // Owning is required.
    expect(b4mCampaignSkillActive(state, 1, 'b4m-cs-001')).toBe(false);
    // Non-Skill cards never qualify.
    expect(b4mCampaignSkillActive(state, 0, 'b4m-we-001')).toBe(false);
  });

  test('active Skills exclude unmet requirements and unowned cards', () => {
    const state = makeGame({ campaignSkills: { 0: ['b4m-cs-001', 'b4m-cs-008'] } });
    expect(b4mActiveCampaignSkills(state, 0).map(c => c.id)).toEqual(['b4m-cs-008']);
    const equipped = withDecorations(state, 0, 5);
    expect(b4mActiveCampaignSkills(equipped, 0).map(c => c.id).sort()).toEqual(['b4m-cs-001', 'b4m-cs-008']);
  });

  test('points earned after a Chapter are Decorations x players', () => {
    expect(b4mCampaignPointsEarned(7, 3)).toBe(21);
    expect(b4mCampaignPointsEarned(0, 4)).toBe(0);
  });

  test('buying a Skill spends points with no prerequisite chain', () => {
    const state = makeGame();
    const lv2 = state.cardDefs['b4m-cs-002']!;
    const bought = b4mBuyCampaignSkill(100, [], lv2);
    expect(bought).toBeDefined();
    expect(bought!.points).toBe(100 - (lv2.skillPointCost ?? 0));
    expect(bought!.owned).toEqual(['b4m-cs-002']);
    // Duplicate and unaffordable purchases are rejected.
    expect(b4mBuyCampaignSkill(100, ['b4m-cs-002'], lv2)).toBeUndefined();
    expect(b4mBuyCampaignSkill(1, [], lv2)).toBeUndefined();
    // A non-Skill card is not purchasable.
    expect(b4mBuyCampaignSkill(100, [], state.cardDefs['b4m-we-001']!)).toBeUndefined();
  });
});