import { describe, test, expect } from 'vitest';
import { playBotGame } from './sim';
import { B4M_SCENARIO_IDS } from '../data/backForMoreScenarios';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Back For More campaign soak.
 *
 * The ten established scenarios keep the strict natural-win soak; the B4M
 * Chapters are much harder (one Permanently Defeated Character loses the
 * Chapter), so this smoke layer only asserts that every one of the 15 B4M
 * Mansions plays without throwing, keeps instances conserved, and reaches a
 * decided/capped state. The per-mechanic behaviour lives in the engine tests.
 */

const DIFFICULTIES = ['hard', 'hard'] as const;
const MAX_ACTIONS = 1200;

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
  for (const seat of state.seats) {
    for (const [name, value] of [
      ['turnAmmo', seat.turnAmmo],
      ['turnGold', seat.turnGold],
      ['actionsLeft', seat.actionsLeft],
      ['buysLeft', seat.buysLeft],
      ['exploresLeft', seat.exploresLeft],
    ] as const) {
      expect(value, `${ctx}: seat ${seat.seat} ${name}`).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(value), `${ctx}: seat ${seat.seat} ${name}`).toBe(true);
    }
    expect(seat.hp, `${ctx}: seat ${seat.seat} hp`).toBeGreaterThanOrEqual(0);
  }
  const seen = new Set<string>();
  for (const id of zoneInstanceIds(state)) {
    expect(state.cards[id], `${ctx}: ${id} registered`).toBeDefined();
    expect(seen.has(id), `${ctx}: ${id} in two zones`).toBe(false);
    seen.add(id);
  }
}

describe('Back For More — campaign soak', () => {
  test('every B4M Mansion plays to a decided or capped state', () => {
    for (const id of B4M_SCENARIO_IDS) {
      const scenario = id as ScenarioId;
      const r = playBotGame({ seed: 7, difficulties: DIFFICULTIES, maxActions: MAX_ACTIONS, scenario });
      expect(['gameOver', 'cap'], id).toContain(r.ended);
      assertSane(r.state, id);
      expect(r.actionsApplied, id).toBeGreaterThan(10);
    }
  }, 240000);

  test('a Co-Op Chapter is deterministic for a fixed seed', () => {
    const a = playBotGame({ seed: 21, difficulties: DIFFICULTIES, maxActions: 400, scenario: 'b4mLeon3' });
    const b = playBotGame({ seed: 21, difficulties: DIFFICULTIES, maxActions: 400, scenario: 'b4mLeon3' });
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.actionsApplied).toBe(b.actionsApplied);
  }, 120000);
});