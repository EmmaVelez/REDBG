import { describe, test, expect } from 'vitest';
import { setup } from './game';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { B4M_SCENARIOS, b4mBasicInfectedCount, b4mMutationBand, b4mMutationPool, b4mScenario } from '../data/backForMoreScenarios';
import type { GameState } from '../types';

function makeGame(id: ScenarioId, players: number, seed = 1): GameState {
  const def = b4mScenario(id);
  expect(def, `unknown B4M scenario ${id}`).toBeDefined();
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  const playerList = Array.from({ length: players }, (_, i) => ({ name: `P${i + 1}`, controller: 'human' as const }));
  return setup(
    { seed, players: playerList },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    (scenarioDef as { winInfectedCardId?: string } | undefined)?.winInfectedCardId,
    def,
  );
}

function countCard(state: GameState, cardId: string): number {
  return Object.values(state.cards).filter(ci => ci.cardId === cardId).length;
}

function pileCardIds(state: GameState, pileId: string): string[] {
  const pile = state.marketPiles[pileId];
  if (pile === undefined) return [];
  return pile.cards.map(id => state.cardDefs[state.cards[id]!.cardId]!.id);
}

describe('Back For More — scenario data', () => {
  test('12 campaign Chapters across 4 campaigns, each with Location A/B + BOSS', () => {
    const campaignChapters = B4M_SCENARIOS.filter(s => s.mode === 'coop');
    expect(campaignChapters).toHaveLength(12);
    for (const campaign of ['jake', 'chris', 'leon', 'ada'] as const) {
      expect(campaignChapters.filter(s => s.campaign === campaign)).toHaveLength(3);
    }
    for (const sc of campaignChapters) {
      expect(sc.mansion, sc.id).toBeDefined();
      const m = sc.mansion!;
      expect(m.locationA, sc.id).toMatch(/^b4m-lo-/);
      expect(m.locationB, sc.id).toMatch(/^b4m-lo-/);
      expect(m.locationA, sc.id).not.toBe(m.locationB);
      expect(sc.boss, sc.id).toMatch(/^b4m-ma-/);
      expect(sc.safeRounds).toBe(2);
    }
  });

  test('every B4M scenario id is registered in SCENARIOS', () => {
    const registry = new Set(SCENARIOS.map(s => s.id));
    for (const sc of B4M_SCENARIOS) expect(registry.has(sc.id as ScenarioId), sc.id).toBe(true);
  });

  test('every scenario sets up a playable starting hand for 1-4 players', () => {
    for (const sc of B4M_SCENARIOS) {
      for (const players of [1, 2, 3, 4]) {
        const state = makeGame(sc.id as ScenarioId, players, 7);
        for (const seat of state.seats) {
          expect(seat.characterInstanceId, `${sc.id} P${seat.seat} character`).toBeDefined();
          expect(seat.hand.length, `${sc.id} P${seat.seat} hand`).toBeGreaterThan(0);
          expect(seat.inventory.length, `${sc.id} P${seat.seat} inventory`).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('Back For More — Basic Infected scaling', () => {
  test('2 / 4 / 6 / 6 for 1-4 players', () => {
    expect(b4mBasicInfectedCount(1)).toBe(2);
    expect(b4mBasicInfectedCount(2)).toBe(4);
    expect(b4mBasicInfectedCount(3)).toBe(6);
    expect(b4mBasicInfectedCount(4)).toBe(6);
  });

  test('setup expands the flagged Basic Infected by Player count', () => {
    const def = b4mScenario('b4mJake1')!;
    const basic = def.mansion!.basicInfected!;
    const counts = [1, 2, 3, 4].map(n => countCard(makeGame('b4mJake1', n), basic));
    expect(counts).toEqual([2, 4, 6, 6]);
  });
});

describe('Back For More — split Mansion', () => {
  test('Mansion order is Part A stack, Location B, Part B stack', () => {
    const def = b4mScenario('b4mJake1')!;
    const m = def.mansion!;
    const state = makeGame('b4mJake1', 1);
    const locationBId = `${m.locationB}#locB1`;
    const boundary = state.mansionDeck.indexOf(locationBId);
    expect(boundary).toBeGreaterThan(0);

    const partIds = new Set([...m.partA, ...m.partB].map(c => c.cardId));
    const coreIds = new Set([...m.core.map(c => c.cardId), m.basicInfected!]);
    const before = state.mansionDeck.slice(0, boundary).map(id => state.cardDefs[state.cards[id]!.cardId]!.id);
    const after = state.mansionDeck.slice(boundary + 1).map(id => state.cardDefs[state.cards[id]!.cardId]!.id);
    // Nothing from Part B is above Location B; nothing from Part A is below it.
    expect(before.some(id => m.partB.some(p => p.cardId === id))).toBe(false);
    expect(after.some(id => m.partA.some(p => p.cardId === id))).toBe(false);
    for (const id of [...before, ...after]) {
      expect(partIds.has(id) || coreIds.has(id), `unexpected Mansion card ${id}`).toBe(true);
    }
    // Every Part A/B/Core/Basic card is in the deck exactly once per count.
    const expected = m.core.reduce((n, c) => n + c.count, 0)
      + m.partA.reduce((n, c) => n + c.count, 0)
      + m.partB.reduce((n, c) => n + c.count, 0)
      + b4mBasicInfectedCount(1);
    expect(state.mansionDeck).toHaveLength(expected + 1); // + Location B
    expect(state.b4mMansion?.locationB).toBe(locationBId);
    expect(state.b4mMansion?.phase).toBe('partA');
  });

  test('Side cards stay out of the Mansion and live in the supply zone', () => {
    const def = b4mScenario('b4mJake2')!;
    const side = def.mansion!.side ?? [];
    expect(side.length).toBeGreaterThan(0);
    const state = makeGame('b4mJake2', 2);
    // LO-003 moves 1 Key Item from the Side into each Weapon Resource pile at
    // setup, so fewer Key Items are left on the Side.
    const weaponPileCount = Object.values(state.marketPiles).filter(p => p.cards.some(id =>
      state.cardDefs[state.cards[id]?.cardId ?? '']?.type === 'weapon')).length;
    for (const sc of side) {
      const instances = Object.values(state.cards).filter(ci => ci.cardId === sc.cardId);
      expect(instances.length).toBeGreaterThanOrEqual(sc.count);
      for (const inst of instances) {
        expect(state.mansionDeck).not.toContain(inst.instanceId);
        if (sc.cardId === 'b4m-it-003') {
          const inPile = Object.values(state.marketPiles).some(p => p.cards.includes(inst.instanceId));
          expect(inPile || (state.supply ?? []).includes(inst.instanceId)).toBe(true);
          continue;
        }
        expect(state.supply).toContain(inst.instanceId);
      }
    }
    expect(state.b4mMansion?.side.length).toBe(side.reduce((n, c) => n + c.count, 0) - weaponPileCount);
  });

  test('Location A starts active and in the supply zone', () => {
    const def = b4mScenario('b4mJake1')!;
    const state = makeGame('b4mJake1', 1);
    const active = state.b4mActiveLocation!;
    expect(active.cardId).toBe(def.mansion!.locationA);
    expect(state.supply).toContain(active.instanceId);
    expect(state.mansionDeck).not.toContain(active.instanceId);
  });
});

describe('Back For More — Resource Area', () => {
  test('combined "&" piles contain both cards', () => {
    const state = makeGame('b4mJake1', 1);
    const rifle = pileCardIds(state, 'b4m-w-rifle');
    expect(rifle).toContain('b4m-we-008');
    expect(rifle).toContain('b4m-we-010');
    const explosive = pileCardIds(state, 'b4m-w-explosive');
    expect(explosive).toContain('b4m-we-022');
    expect(explosive).toContain('b4m-we-024');
  });

  test('"+" cards sit under the basic resource (basic on top)', () => {
    const state = makeGame('b4mJake1', 1);
    expect(pileCardIds(state, 'b4m-knife')[0]).toBe('b4m-we-001');
    expect(pileCardIds(state, 'b4m-knife')).toContain('b4m-we-002');
    expect(pileCardIds(state, 'b4m-pistol')[0]).toBe('b4m-we-003');
    expect(pileCardIds(state, 'b4m-pistol')).toContain('b4m-we-004');
    expect(pileCardIds(state, 'b4m-herb')[0]).toBe('b4m-it-001');
    expect(pileCardIds(state, 'b4m-herb')).toContain('b4m-it-002');
  });

  test('Leon 3 adds the Rocket Launcher to the Explosives pile', () => {
    const state = makeGame('b4mLeon3', 1);
    expect(pileCardIds(state, 'b4m-w-explosive')).toContain('b4m-we-026');
  });

  test('Ada uses the Zombie Hunter Resource setup', () => {
    const state = makeGame('b4mAda1', 1);
    expect(state.marketPiles['b4m-ac-009']).toBeDefined(); // Welcome to the Club
    expect(state.marketPiles['b4m-ac-010']).toBeUndefined(); // Onslaught is not in either setup
    expect(pileCardIds(state, 'b4m-w-explosive')).toContain('b4m-we-025'); // Remote Bomb
    expect(pileCardIds(state, 'b4m-w-explosive')).not.toContain('b4m-we-026');
    expect(pileCardIds(state, 'b4m-pistol')).toContain('b4m-we-006'); // Wing Shooter +
  });
});

describe('Back For More — Co-Op state', () => {
  test('campaign scenario seeds round/mansion/location state and the BOSS win condition', () => {
    const state = makeGame('b4mJake1', 2);
    expect(state.b4mRound?.number).toBe(1);
    expect(state.b4mRound?.safeRounds).toBe(2);
    expect(state.b4mRound?.mandatoryFrom).toBe(3);
    expect(state.b4mMansion?.side).toBeDefined();
    expect(state.b4mActiveLocation?.cardId).toBe('b4m-lo-001');
    expect(state.endInfectedCardId).toBe('b4m-ma-046');
  });

  test('Easy Mode gives four safe Rounds', () => {
    const def = b4mScenario('b4mJake1')!;
    const state = setup(
      { seed: 1, players: [{ name: 'P1', controller: 'human' }], easyMode: true },
      cardsForScenario('b4mJake1'),
      pilesForScenario('b4mJake1'),
      undefined,
      undefined,
      def,
    );
    expect(state.b4mRound?.safeRounds).toBe(4);
    expect(state.b4mRound?.mandatoryFrom).toBe(5);
  });

  test('classic B4M Mansion is flat, has a BOSS, and no Co-Op round state', () => {
    const state = makeGame('b4mZombieApocalypse', 2);
    expect(state.b4mRound).toBeUndefined();
    expect(state.b4mMansion).toBeUndefined();
    expect(state.endInfectedCardId).toBe('b4m-ma-074');
    const expected = b4mScenario('b4mZombieApocalypse')!.mansionList!.reduce((n, c) => n + c.count, 0);
    expect(state.mansionDeck).toHaveLength(expected);
  });

  test('Mutation Mayhem deals 6 / 6 / 4 random JM/CM Mutations by Decoration band', () => {
    const state = makeGame('b4mMutationMayhem', 2, 11);
    const def = b4mScenario('b4mMutationMayhem')!;
    const staticCount = def.mansionList!.reduce((n, c) => n + c.count, 0);
    expect(state.mansionDeck).toHaveLength(staticCount + 16);

    const randomIds = state.mansionDeck.filter(id => id.includes('#rand'));
    expect(randomIds).toHaveLength(16);
    const defs = randomIds.map(id => state.cardDefs[state.cards[id]!.cardId]!);
    const bands = defs.map(d => b4mMutationBand(d));
    expect(bands.filter(b => b === 2)).toHaveLength(6);
    expect(bands.filter(b => b === 3)).toHaveLength(6);
    expect(bands.filter(b => b === '4-5')).toHaveLength(4);

    // Never draw more copies than the box contains, and never a non-Mutation.
    const drawn = new Map<string, number>();
    for (const d of defs) {
      expect(d.type).toBe('infected');
      drawn.set(d.id, (drawn.get(d.id) ?? 0) + 1);
    }
    for (const [cardId, count] of drawn) {
      expect(count, cardId).toBeLessThanOrEqual(state.cardDefs[cardId]!.copies);
    }
    // Each band's draw fits its physical pool.
    for (const slot of def.randomMutations!) {
      expect(b4mMutationPool(cardsForScenario('b4mMutationMayhem'), slot.band).length, String(slot.band))
        .toBeGreaterThanOrEqual(slot.count);
    }
  });

  test('Mutation Mayhem random slots are deterministic per seed', () => {
    const a = makeGame('b4mMutationMayhem', 2, 42);
    const b = makeGame('b4mMutationMayhem', 2, 42);
    const c = makeGame('b4mMutationMayhem', 2, 43);
    const randomOrder = (s: GameState) => s.mansionDeck.filter(id => id.includes('#rand'));
    expect(randomOrder(a)).toEqual(randomOrder(b));
    expect(randomOrder(a)).not.toEqual(randomOrder(c));
  });
});