import { describe, expect, test } from 'vitest';
import { setup, checkWin } from './game';
import { playBotGame } from '../ai/sim';
import {
  SCENARIOS, cardsForScenario, pilesForScenario,
  MERCENARIES_MANSION, THE_CULT_MANSION, TRIBAL_TECHNOLOGY_MANSION, MAJINI_ROCK_MANSION,
} from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState, MercenaryDifficulty } from '../types';

/**
 * Mercenaries difficulty mansions (RE5 rulebook pp.10-11 / Complete Scenario
 * Booklet v2 p.3): "The Cult" (Easy, 26), "Tribal Technology" (Normal, 30) and
 * "Majini Rock" (Hard, 30) replace the Mercenaries mansion when selected.
 *
 * - Story Mode: the game ends when the preset's BOSS, Red Executioner
 *   (MA-078), is Defeated; most Decorations wins, tie = less damage taken.
 * - Mercenary Mode: the Bonus cards (MA-018..021, 5 cards) join the preset and
 *   the shared-clock end rules apply — defeating the BOSS never ends the game.
 * - Versus and Back For More ignore the option entirely.
 */

const PRESETS: ReadonlyArray<{
  readonly difficulty: MercenaryDifficulty;
  readonly mansion: ReadonlyArray<{ cardId: string; count: number }>;
  readonly total: number;
}> = [
  { difficulty: 'theCult', mansion: THE_CULT_MANSION, total: 26 },
  { difficulty: 'tribalTechnology', mansion: TRIBAL_TECHNOLOGY_MANSION, total: 30 },
  { difficulty: 'majiniRock', mansion: MAJINI_ROCK_MANSION, total: 30 },
];

function makeGame(id: ScenarioId, opts: {
  readonly difficulty?: MercenaryDifficulty;
  readonly mercenaryMode?: boolean;
  readonly versusMode?: boolean;
  readonly players?: number;
} = {}): GameState {
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      scenario: id,
      seed: 7,
      players: Array.from({ length: opts.players ?? 2 }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'human' as const,
        characterCardId: ['ch-001', 'ch-002', 'ch-003', 'ch-004'][i],
      })),
      ...(opts.difficulty !== undefined ? { mercenaryDifficulty: opts.difficulty } : {}),
      ...(opts.mercenaryMode === true ? { mercenaryMode: true } : {}),
      ...(opts.versusMode === true ? { versusMode: true } : {}),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    (scenarioDef as { winInfectedCardId?: string } | undefined)?.winInfectedCardId,
    (scenarioDef as { b4m?: never } | undefined)?.b4m,
  );
}

/** cardId -> count multiset of the face-down Mansion. */
function mansionCounts(s: GameState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const instanceId of s.mansionDeck) {
    const cardId = s.cards[instanceId]?.cardId;
    if (cardId === undefined) continue;
    out[cardId] = (out[cardId] ?? 0) + 1;
  }
  return out;
}

function countsOf(list: ReadonlyArray<{ cardId: string; count: number }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const entry of list) out[entry.cardId] = (out[entry.cardId] ?? 0) + entry.count;
  return out;
}

describe('Mercenaries difficulty mansions — Story Mode', () => {
  test('each preset replaces the Mercenaries mansion card-for-card', () => {
    for (const { difficulty, mansion, total } of PRESETS) {
      const s = makeGame('mercenaries', { difficulty });
      expect(s.mansionDeck, difficulty).toHaveLength(total);
      expect(mansionCounts(s), difficulty).toEqual(countsOf(mansion));
      expect(s.endInfectedCardId, difficulty).toBe('ma-078');
      // The presets carry no Uroboros Aheri — Red Executioner is the BOSS.
      expect(mansionCounts(s)['ma-010'], difficulty).toBeUndefined();
      expect(s.b4mMercenary, difficulty).toBeUndefined();
    }
  });

  test('the option applies to every Mercenaries-mansion Story scenario', () => {
    for (const id of ['neophyte', 'standardPlay', 'easyActions', 'giveaway', 'goldenStandard', 'interaction', 'buyingSpree', 'bigInventoryWins', 'everyWayOut', 'additionalBenefits', 'handToHand', 'lawOfThieves', 'oldMeetsNew'] as ScenarioId[]) {
      const s = makeGame(id, { difficulty: 'majiniRock' });
      expect(s.mansionDeck, id).toHaveLength(30);
      expect(mansionCounts(s), id).toEqual(countsOf(MAJINI_ROCK_MANSION));
      expect(s.endInfectedCardId, id).toBe('ma-078');
    }
  });

  test('without the option the default Mercenaries mansion is untouched', () => {
    const s = makeGame('mercenaries');
    const total = MERCENARIES_MANSION.reduce((n, m) => n + m.count, 0);
    expect(s.mansionDeck).toHaveLength(total);
    expect(mansionCounts(s)).toEqual(countsOf(MERCENARIES_MANSION));
    // Default Story win stays Uroboros Aheri via the generic shuffleBack check.
    expect(s.endInfectedCardId).toBeUndefined();
    expect(mansionCounts(s)['ma-010']).toBe(1);
  });

  test('the game ends when Red Executioner is Defeated — most Decorations wins', () => {
    const s = makeGame('mercenaries', { difficulty: 'theCult' });
    expect(checkWin(s).gameOver).toBe(false);
    const boss = s.mansionDeck.find(id => s.cards[id]?.cardId === 'ma-078');
    expect(boss).toBeDefined();
    const ended: GameState = {
      ...s,
      mansionDeck: s.mansionDeck.filter(id => id !== boss),
      seats: s.seats.map((seat, i) => i === 0
        ? { ...seat, attached: [boss!], decorations: 5, hp: 10 }
        : { ...seat, decorations: 8, hp: 4 }),
    };
    const win = checkWin(ended);
    expect(win.gameOver).toBe(true);
    expect(win.endReason).toBe('scenarioInfectedDefeated');
    expect(win.winners).toEqual([1]);
  });

  test('Decoration tie breaks on less damage taken (more Health)', () => {
    const s = makeGame('mercenaries', { difficulty: 'tribalTechnology' });
    const boss = s.mansionDeck.find(id => s.cards[id]?.cardId === 'ma-078')!;
    const ended: GameState = {
      ...s,
      mansionDeck: s.mansionDeck.filter(id => id !== boss),
      seats: s.seats.map((seat, i) => i === 0
        ? { ...seat, attached: [boss], decorations: 8, hp: 10 }
        : { ...seat, decorations: 8, hp: 4 }),
    };
    expect(checkWin(ended).winners).toEqual([0]);
    // A full tie shares the win.
    const tied: GameState = {
      ...ended,
      seats: ended.seats.map(seat => ({ ...seat, decorations: 8, hp: 10 })),
    };
    expect(checkWin(tied).winners).toEqual([0, 1]);
  });
});

describe('Mercenaries difficulty mansions — Mercenary Mode', () => {
  test('the Bonus cards join the preset (toggle on a Story scenario)', () => {
    for (const { difficulty, mansion, total } of PRESETS) {
      const s = makeGame('mercenaries', { difficulty, mercenaryMode: true });
      expect(s.mansionDeck, difficulty).toHaveLength(total + 5);
      const expected = countsOf(mansion);
      expected['ma-018'] = 1;
      expected['ma-019'] = 1;
      expected['ma-020'] = 1;
      expected['ma-021'] = 2;
      expect(mansionCounts(s), difficulty).toEqual(expected);
      expect(s.b4mMercenary, difficulty).toBeDefined();
      // The shared-clock end rules ignore the BOSS.
      expect(s.endInfectedCardId, difficulty).toBeUndefined();
    }
  });

  test('auto-Mercenary booklet scenarios get preset + Bonus too', () => {
    for (const id of ['quickTactics', 'weaponClub', 'drawPower', 'differentMethods'] as ScenarioId[]) {
      const s = makeGame(id, { difficulty: 'theCult' });
      expect(s.mansionDeck, id).toHaveLength(31);
      expect(mansionCounts(s)['ma-021'], id).toBe(2);
      expect(s.b4mMercenary, id).toBeDefined();
      expect(s.endInfectedCardId, id).toBeUndefined();
    }
  });

  test('defeating Red Executioner does NOT end a Mercenary Mode game', () => {
    const s = makeGame('mercenaries', { difficulty: 'majiniRock', mercenaryMode: true });
    const boss = s.mansionDeck.find(id => s.cards[id]?.cardId === 'ma-078')!;
    const attached: GameState = {
      ...s,
      mansionDeck: s.mansionDeck.filter(id => id !== boss),
      seats: s.seats.map((seat, i) => (i === 0 ? { ...seat, attached: [boss] } : seat)),
    };
    expect(checkWin(attached).gameOver).toBe(false);
  });
});

describe('Mercenaries difficulty mansions — where the option does not apply', () => {
  test('Versus Mode ignores it (no Mansion at all)', () => {
    const s = makeGame('mercenaries', { difficulty: 'theCult', versusMode: true });
    expect(s.versusMode).toBe(true);
    expect(s.mansionDeck).toHaveLength(0);
    expect(s.endInfectedCardId).toBeUndefined();
  });

  test('Back For More keeps its own Mansion and BOSS', () => {
    const plain = makeGame('b4mJake1');
    const withDifficulty = makeGame('b4mJake1', { difficulty: 'majiniRock' });
    expect(mansionCounts(withDifficulty)).toEqual(mansionCounts(plain));
    expect(withDifficulty.endInfectedCardId).toBe(plain.endInfectedCardId);
    expect(withDifficulty.endInfectedCardId).toBeDefined();
  });
});

describe('Mercenaries difficulty mansions — bot coverage', () => {
  // Targeted crash-free playthroughs (the full soak keeps its 73-scenario list).
  test('Story Mode bot games run on every preset', () => {
    for (const { difficulty } of PRESETS) {
      for (const seed of [1, 2, 3]) {
        const result = playBotGame({
          seed,
          difficulties: ['hard', 'hard'],
          maxActions: 1500,
          scenario: 'mercenaries',
          mercenaryDifficulty: difficulty,
        });
        expect(result.actionsApplied, `${difficulty}/${seed}`).toBeGreaterThan(0);
        expect(['gameOver', 'cap'], `${difficulty}/${seed}`).toContain(result.ended);
      }
    }
  }, 120000);

  test('Mercenary Mode bot games run on every preset', () => {
    for (const { difficulty } of PRESETS) {
      const result = playBotGame({
        seed: 4,
        difficulties: ['hard', 'hard'],
        maxActions: 1500,
        scenario: 'quickTactics',
        mercenaryDifficulty: difficulty,
      });
      expect(result.actionsApplied, difficulty).toBeGreaterThan(0);
      expect(['gameOver', 'cap'], difficulty).toContain(result.ended);
    }
  }, 120000);
});
