import { describe, test, expect } from 'vitest';
import { playBotGame } from './sim';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Back For More Mercenary Mode soak: the three derived Mercenary Mansions must
 * play without throwing, keep every instance in exactly one zone, and finish.
 * Scoring/win details are unit-tested in `engine/b4mMercenary.test.ts`.
 */

const DIFFICULTIES = ['hard', 'hard'] as const;

function zoneInstanceIds(state: GameState): string[] {
  const ids: string[] = [];
  for (const seat of state.seats) {
    ids.push(
      ...seat.hand,
      ...seat.inventory,
      ...seat.discard,
      ...seat.playArea,
      ...seat.attached,
      ...(seat.counters ?? []),
      ...(seat.infectionCards ?? []),
      ...(seat.partnerAttached ?? []),
    );
  }
  for (const pile of Object.values(state.marketPiles)) ids.push(...pile.cards);
  ids.push(...state.mansionDeck);
  ids.push(...(state.infectionDeck ?? []));
  ids.push(...(state.supply ?? []));
  for (const team of state.b4mMercenary?.teams ?? []) ids.push(...team.comboPile);
  return ids;
}

function assertSane(state: GameState, ctx: string): void {
  expect(state.activeSeat, `${ctx}: activeSeat in range`).toBeGreaterThanOrEqual(0);
  expect(state.activeSeat, `${ctx}: activeSeat in range`).toBeLessThan(state.seats.length);
  const seen = new Set<string>();
  for (const id of zoneInstanceIds(state)) {
    expect(state.cards[id], `${ctx}: ${id} registered`).toBeDefined();
    expect(seen.has(id), `${ctx}: ${id} in two zones`).toBe(false);
    seen.add(id);
  }
}

const MERC_SCENARIOS: ReadonlyArray<ScenarioId> = [
  'b4mZombieApocalypseMerc',
  'b4mNeoUmbrellaMerc',
  'b4mMutationMayhemMerc',
];

describe('Back For More — Mercenary soak', () => {
  for (const scenario of MERC_SCENARIOS) {
    test(`${scenario} plays to a decided or capped state`, () => {
      const r = playBotGame({ seed: 11, difficulties: DIFFICULTIES, maxActions: 500, scenario });
      expect(['gameOver', 'cap']).toContain(r.ended);
      assertSane(r.state, scenario);
      expect(r.actionsApplied).toBeGreaterThan(10);
      expect(r.state.b4mMercenary).toBeDefined();
    }, 120000);
  }
});