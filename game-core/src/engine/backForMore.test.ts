import { describe, test, expect } from 'vitest';
import { checkWinBase, setup, startTurn } from './game';
import { applyAction } from './actions';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { b4mApplyCountdownExcess, b4mClearCountdown, b4mHealCountdownZombieReveal, b4mLocationDefeatEffects, b4mMustExplore, b4mResolveCountdownLeavers, b4mTurnStart, recordB4mExplore, revealB4mLocation } from './backForMore';
import { resolveMultiExplore } from './explore';
import { mustExploreNow } from './abilities';
import type { GameState } from '../types';

function makeGame(id: ScenarioId, players = 2, seed = 1): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    { seed, players: Array.from({ length: players }, (_, i) => ({ name: `P${i + 1}`, controller: 'human' as const })) },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    (scenarioDef as { winInfectedCardId?: string } | undefined)?.winInfectedCardId,
    def,
  );
}

function nextTurn(state: GameState, seat: number): GameState {
  return startTurn(applyAction(state, { type: 'endTurn', seat }));
}

describe('Back For More — Round tracking', () => {
  test('the Round advances only when the turn wraps to the first living seat', () => {
    const s = makeGame('b4mJake1', 2);
    expect(s.b4mRound?.number).toBe(1);

    const seat1 = nextTurn(s, 0);
    expect(seat1.activeSeat).toBe(1);
    expect(seat1.b4mRound?.number).toBe(1); // same Round

    const seat0 = nextTurn(seat1, 1);
    expect(seat0.activeSeat).toBe(0);
    expect(seat0.b4mRound?.number).toBe(2); // new Round
    expect(seat0.b4mRound?.exploredThisTurn).toEqual([]);
  });

  test('the first turn does not count as a wrap', () => {
    // `setup` itself starts turn 1; b4mTurnStart must be idempotent for it.
    const s = makeGame('b4mJake1', 2);
    const again = startTurn(s);
    expect(again.b4mRound?.number).toBe(1);
  });

  test('Classic scenarios have no Round state and are untouched', () => {
    const s = makeGame('b4mZombieApocalypse', 2);
    const next = nextTurn(s, 0);
    expect(next.b4mRound).toBeUndefined();
    expect(mustExploreNow(next, next.activeSeat)).toBe(false);
  });

  test('MA-006 shuffles the next Round order and keeps the Round boundary', () => {
    let s = makeGame('b4mJake1', 3);
    s = nextTurn(s, 0);
    s = nextTurn(s, 1);
    // Arm the flag just before the wrap into Round 2.
    s = { ...s, b4mRandomTurnNextRound: true };
    s = nextTurn(s, 2);

    expect(s.b4mRound?.number).toBe(2);
    expect(s.b4mRandomTurnNextRound).toBeUndefined();
    const order = s.b4mRound?.order ?? [];
    expect(order[0]).toBe(0);
    expect([...order].sort()).toEqual([0, 1, 2]);

    // Turn advancement follows the shuffled order.
    const after = nextTurn(s, 0);
    expect(after.activeSeat).toBe(order[1]);
    expect(after.b4mRound?.number).toBe(2);

    // Once the shuffled Round ends, the next Round starts on the same seat and
    // goes back to ascending order from there.
    let round3 = after;
    for (const seat of order.slice(1)) {
      round3 = nextTurn(round3, round3.activeSeat);
    }
    expect(round3.b4mRound?.number).toBe(3);
    expect(round3.activeSeat).toBe(0);
    expect(round3.b4mRound?.order).toEqual([0, 1, 2]);
  });
});

describe('Back For More — mandatory Explore', () => {
  test('safe Rounds do not require an Explore', () => {
    const s = makeGame('b4mJake1', 2);
    expect(b4mMustExplore(s, 0)).toBe(false);
    expect(mustExploreNow(s, 0)).toBe(false);
  });

  test('from Round 3 an Explore is required until recorded', () => {
    const s = makeGame('b4mJake1', 2);
    const mandatory: GameState = {
      ...s,
      b4mRound: { ...s.b4mRound!, number: 3, exploredThisTurn: [] },
    };
    expect(b4mMustExplore(mandatory, 0)).toBe(true);
    expect(mustExploreNow(mandatory, 0)).toBe(true);

    const after = recordB4mExplore(mandatory, 0);
    expect(b4mMustExplore(after, 0)).toBe(false);
    expect(mustExploreNow(after, 0)).toBe(false);
    // Other seats still owe their own Explore.
    expect(b4mMustExplore(after, 1)).toBe(true);
  });

  test('endTurn is blocked in Round 3 until the seat Explores', () => {
    const s = makeGame('b4mJake1', 2);
    const mandatory: GameState = {
      ...s,
      b4mRound: { ...s.b4mRound!, number: 3, exploredThisTurn: [] },
    };
    expect(() => applyAction(mandatory, { type: 'endTurn', seat: 0 })).toThrow(/Co-Op rule/);

    const explored = recordB4mExplore(mandatory, 0);
    expect(() => applyAction(explored, { type: 'endTurn', seat: 0 })).not.toThrow();
  });

  test('an actual explore action clears the obligation', () => {
    const s = makeGame('b4mJake1', 1);
    const mandatory: GameState = {
      ...s,
      b4mRound: { ...s.b4mRound!, number: 3, exploredThisTurn: [] },
    };
    const explored = applyAction(mandatory, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(explored.b4mRound?.exploredThisTurn).toContain(0);
    expect(b4mMustExplore(explored, 0)).toBe(false);
  });
});

describe('Back For More — Location B', () => {
  test('revealing Location B activates it, moves the Mansion to Part B, and keeps it in a zone', () => {
    const s = makeGame('b4mJake1', 2);
    const locationB = s.b4mMansion!.locationB!;
    const next = revealB4mLocation(s, locationB);
    expect(next.b4mActiveLocation?.instanceId).toBe(locationB);
    expect(next.b4mActiveLocation?.cardId).toBe('b4m-lo-002');
    expect(next.b4mMansion?.phase).toBe('partB');
    expect(next.b4mMansion?.locationB).toBeUndefined();
    expect(next.supply).toContain(locationB);
    expect(next.cards[locationB]?.location.zone).toBe('supply');
  });

  test('a non-Location-B card is left alone', () => {
    const s = makeGame('b4mJake1', 2);
    const other = s.b4mActiveLocation!.instanceId;
    expect(revealB4mLocation(s, other)).toBe(s);
  });

  test('Easy Mode heals every living Character when Location B is revealed', () => {
    const def = b4mScenario('b4mJake1')!;
    const scenarioDef = SCENARIOS.find(s => s.id === 'b4mJake1');
    const s = setup(
      { seed: 1, players: [{ name: 'P1', controller: 'human' as const }, { name: 'P2', controller: 'human' as const }], easyMode: true },
      cardsForScenario('b4mJake1'),
      pilesForScenario('b4mJake1'),
      (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
      undefined,
      def,
    );
    const hurt: GameState = { ...s, seats: s.seats.map(p => ({ ...p, hp: Math.max(p.maxHp - 30, 1) })) };
    const next = revealB4mLocation(hurt, hurt.b4mMansion!.locationB!);
    for (const seat of next.seats) expect(seat.hp).toBe(seat.maxHp);
  });

  test('an Explore that turns up Location B does not consume the reveal', () => {
    const s = makeGame('b4mJake1', 1);
    const locationB = s.b4mMansion!.locationB!;
    const rest = s.mansionDeck.filter(id => id !== locationB);
    const rigged: GameState = { ...s, mansionDeck: [locationB, ...rest] };
    const next = applyAction(rigged, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(next.b4mMansion?.phase).toBe('partB');
    expect(next.b4mActiveLocation?.cardId).toBe('b4m-lo-002');
    expect(next.mansionDeck).not.toContain(locationB);
    // Location B itself was never treated as a battle target.
    expect(next.seats[0]?.exploresLeft).toBe((s.seats[0]?.exploresLeft ?? 1) - 1);
  });
});

describe('Back For More — Countdown Area', () => {
  const countdownState = (s: GameState): GameState => ({
    ...s,
    b4mCountdown: [
      { instanceId: 'b4m-ma-x#1', cardId: 'b4m-ma-001', timeCounters: 3, damage: 0, revealed: false },
      { instanceId: 'b4m-ma-x#2', cardId: 'b4m-ma-002', timeCounters: 1, damage: 20, revealed: false },
      { instanceId: 'b4m-ma-x#3', cardId: 'b4m-ma-003', timeCounters: 0, damage: 40, revealed: true },
    ],
  });

  test('removes one Time Counter at the start of a turn', () => {
    const s = makeGame('b4mJake1', 2);
    const next = b4mTurnStart(countdownState(s));
    expect(next.b4mCountdown?.map(e => e.timeCounters)).toEqual([2, 0, 0]);
    // Damage persists; already-revealed entries are left alone.
    expect(next.b4mCountdown?.[1]?.damage).toBe(20);
    expect(next.b4mCountdown?.[2]?.revealed).toBe(true);
  });

  test('a face-down (downed) Character skips the Countdown tick', () => {
    const s = makeGame('b4mJake1', 2);
    const downed: GameState = {
      ...countdownState(s),
      seats: s.seats.map(p => (p.seat === s.activeSeat ? { ...p, downed: true } : p)),
    };
    const next = b4mTurnStart(downed);
    expect(next.b4mCountdown?.map(e => e.timeCounters)).toEqual([3, 1, 0]);
  });

  test('non-B4M games ignore the Countdown Area', () => {
    const s = makeGame('b4mZombieApocalypse', 2);
    const next = b4mTurnStart(countdownState(s));
    expect(next.b4mCountdown?.map(e => e.timeCounters)).toEqual([3, 1, 0]);
  });

  test('excess Damage defeats waiting Countdown Infected', () => {
    const s = makeGame('b4mJake1', 1);
    const instanceId = s.mansionDeck.find(id => s.cards[id]?.cardId === 'b4m-ma-001');
    expect(instanceId).toBeDefined();
    const withCountdown: GameState = {
      ...s,
      b4mCountdown: [{ instanceId: instanceId!, cardId: 'b4m-ma-001', timeCounters: 1, damage: 0, revealed: false }],
    };
    const partial = b4mApplyCountdownExcess(withCountdown, 10);
    expect(partial.defeatedIds).toEqual([]);
    expect(partial.state.b4mCountdown).toHaveLength(1);
    // Marked Damage persists (B4M p.29): a partial spill is kept.
    expect(partial.state.b4mCountdown?.[0]?.damage).toBe(10);
    const lethal = b4mApplyCountdownExcess(withCountdown, 15);
    expect(lethal.defeatedIds).toEqual([instanceId!]);
    expect(lethal.state.b4mCountdown).toHaveLength(0);
  });

  test('MA-079 heals 20 per Zombie Revealed from the Countdown Area', () => {
    const s = makeGame('b4mLeon3', 2);
    const bossId = 'b4m-ma-079#heal1';
    const zombieId = 'b4m-ma-057#heal1';
    const withCards: GameState = {
      ...s,
      cards: {
        ...s.cards,
        [bossId]: { instanceId: bossId, cardId: 'b4m-ma-079', location: { zone: 'supply', index: 0 } },
        [zombieId]: { instanceId: zombieId, cardId: 'b4m-ma-057', location: { zone: 'supply', index: 0 } },
      },
      b4mCountdown: [
        { instanceId: bossId, cardId: 'b4m-ma-079', timeCounters: 4, damage: 50, revealed: false },
        { instanceId: zombieId, cardId: 'b4m-ma-057', timeCounters: 0, damage: 0, revealed: false },
      ],
    };
    const healed = b4mHealCountdownZombieReveal(withCards, withCards.b4mCountdown ?? []);
    expect(healed.b4mCountdown?.find(e => e.instanceId === bossId)?.damage).toBe(30);
  });

  test('MA-079 does not heal when no Zombie is Revealed', () => {
    const s = makeGame('b4mLeon3', 2);
    const bossId = 'b4m-ma-079#heal2';
    const withCards: GameState = {
      ...s,
      cards: {
        ...s.cards,
        [bossId]: { instanceId: bossId, cardId: 'b4m-ma-079', location: { zone: 'supply', index: 0 } },
      },
      b4mCountdown: [
        { instanceId: bossId, cardId: 'b4m-ma-079', timeCounters: 4, damage: 50, revealed: false },
      ],
    };
    const healed = b4mHealCountdownZombieReveal(withCards, withCards.b4mCountdown ?? []);
    expect(healed.b4mCountdown?.[0]?.damage).toBe(50);
  });

  test('clearing a Countdown entry leaves the other entries alone', () => {
    const s = makeGame('b4mJake1', 1);
    const ids = s.mansionDeck.filter(id => s.cards[id]?.cardId === 'b4m-ma-001').slice(0, 2);
    expect(ids).toHaveLength(2);
    const withCountdown: GameState = {
      ...s,
      b4mCountdown: ids.map(instanceId => ({ instanceId, cardId: 'b4m-ma-001', timeCounters: 1, damage: 0, revealed: false })),
    };
    const next = b4mClearCountdown(withCountdown, [ids[0]!]);
    expect(next.b4mCountdown?.map(e => e.instanceId)).toEqual([ids[1]]);
  });

  test('a zero-counter Countdown Infected joins the next Explore and leaves the area', () => {
    const s = makeGame('b4mJake1', 1);
    const instanceId = s.mansionDeck.find(id => s.cards[id]?.cardId === 'b4m-ma-001');
    expect(instanceId).toBeDefined();
    const rigged: GameState = {
      ...s,
      mansionDeck: s.mansionDeck.filter(id => id !== instanceId),
      b4mCountdown: [{ instanceId: instanceId!, cardId: 'b4m-ma-001', timeCounters: 0, damage: 0, revealed: false }],
    };
    const next = applyAction(rigged, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(next.b4mCountdown ?? []).toHaveLength(0);
    // No Damage was dealt, so the Countdown Infected survived and went to the
    // bottom of the Mansion with the other undefeated reveal.
    expect(next.mansionDeck[next.mansionDeck.length - 1]).toBe(instanceId);
  });
});

describe('Back For More — Co-Op multiple Infected', () => {
  test('allocates pooled Damage instead of requiring combined Health', () => {
    const r = resolveMultiExplore({
      damage: 30,
      coopAllocation: true,
      revealed: [
        { cardId: 'a', hp: 10, attack: 5 },
        { cardId: 'b', hp: 40, attack: 7 },
      ],
    });
    expect(r.splashDefeated).toEqual([true, false]);
    expect(r.defeated).toBe(false);
    expect(r.survivingAttack).toBe(7);
    expect(r.excessDamage).toBe(0);
  });

  test('defeats everything affordable and reports the spill-over Damage', () => {
    const r = resolveMultiExplore({
      damage: 50,
      coopAllocation: true,
      revealed: [
        { cardId: 'a', hp: 10, attack: 5 },
        { cardId: 'b', hp: 30, attack: 7 },
      ],
    });
    expect(r.splashDefeated).toEqual([true, true]);
    expect(r.defeated).toBe(true);
    expect(r.survivingAttack).toBe(0);
    expect(r.excessDamage).toBe(10);
  });

  test('Classic keeps the all-or-nothing combined-Health rule', () => {
    const r = resolveMultiExplore({
      damage: 30,
      revealed: [
        { cardId: 'a', hp: 10, attack: 5 },
        { cardId: 'b', hp: 40, attack: 7 },
      ],
    });
    expect(r.splashDefeated).toEqual([false, false]);
    expect(r.survivingAttack).toBe(12);
    expect(r.excessDamage).toBe(0);
  });
});

describe('Back For More — Co-Op win and lose', () => {
  const bossOnSeat = (s: GameState, bossCardId: string): GameState => {
    const instanceId = `${bossCardId}#test`;
    return {
      ...s,
      cards: {
        ...s.cards,
        [instanceId]: { instanceId, cardId: bossCardId, location: { zone: 'attached', index: 0 } },
      },
      seats: s.seats.map(p => (p.seat === 0 ? { ...p, attached: [...p.attached, instanceId] } : p)),
    };
  };

  test('defeating the BOSS wins the Chapter for every surviving player', () => {
    const s = makeGame('b4mJake1', 2);
    const win = checkWinBase(bossOnSeat(s, s.endInfectedCardId!));
    expect(win.gameOver).toBe(true);
    expect(win.endReason).toBe('coopBossDefeated');
    expect(win.winners).toEqual([0, 1]);
  });

  test('one Permanently Defeated Character loses the Chapter', () => {
    const s = makeGame('b4mJake1', 2);
    const lost: GameState = {
      ...s,
      seats: s.seats.map(p => (p.seat === 1 ? { ...p, dead: true } : p)),
    };
    const win = checkWinBase(lost);
    expect(win.gameOver).toBe(true);
    expect(win.endReason).toBe('coopPermanentDefeat');
    expect(win.winners).toEqual([]);
  });

  test('LO-012 lets the remaining players continue after a defeat', () => {
    const s = makeGame('b4mJake1', 2);
    const lab: GameState = {
      ...s,
      b4mActiveLocation: { instanceId: 'lab#test', cardId: 'b4m-lo-012', counters: {} },
      seats: s.seats.map(p => (p.seat === 1 ? { ...p, dead: true } : p)),
    };
    expect(checkWinBase(lab).gameOver).toBe(false);
  });

  test('an ordinary game does not use the Co-Op outcome', () => {
    const s = makeGame('b4mZombieApocalypse', 2);
    const lost: GameState = {
      ...s,
      seats: s.seats.map(p => (p.seat === 1 ? { ...p, dead: true } : p)),
    };
    expect(checkWinBase(lost).gameOver).toBe(false);
  });
});

describe('Back For More — Chapter 3 Location BOSS summons', () => {
  function withAttached(state: GameState, cardIds: readonly string[], seat = 0): GameState {
    const cards = { ...state.cards };
    const attached = [...(state.seats[seat]?.attached ?? [])];
    for (const cardId of cardIds) {
      const id = `${cardId}#trophy${Object.keys(cards).length}`;
      cards[id] = { instanceId: id, cardId, location: { zone: 'attached', index: 0, seat } };
      attached.push(id);
    }
    return {
      ...state,
      cards,
      seats: state.seats.map(s => (s.seat === seat ? { ...s, attached } : s)),
    };
  }

  function withLocation(state: GameState, cardId: string, counters: Record<string, number> = {}): GameState {
    return { ...state, b4mActiveLocation: { instanceId: `${cardId}#loc`, cardId, counters } };
  }

  function defeatedIdOf(state: GameState, cardId: string): string {
    return Object.values(state.cards).find(c => c.cardId === cardId && c.location.zone === 'attached')?.instanceId ?? '';
  }

  test('LO-006 summons Ustanak (FINAL BATTLE) after three Ustanaks fall and removes the Mansion', () => {
    let s = makeGame('b4mJake3', 2);
    s = withLocation(s, 'b4m-lo-006');
    s = withAttached(s, ['b4m-ma-044', 'b4m-ma-049', 'b4m-ma-050']);
    const fourth = withAttached(s, ['b4m-ma-044']);
    const out = b4mLocationDefeatEffects(fourth, [defeatedIdOf(fourth, 'b4m-ma-044')]);
    expect(out.b4mLocationBossSpawned).toBe('b4m-ma-051');
    expect(out.b4mCountdown?.map(e => e.cardId)).toEqual(['b4m-ma-051']);
    expect(out.b4mCountdown?.[0]?.timeCounters).toBe(4);
    expect(out.mansionDeck).toEqual([]);
    expect(out.b4mMansion?.phase).toBe('finalBattle');
  });

  test('a Location BOSS is only summoned once', () => {
    let s = makeGame('b4mJake3', 2);
    s = withLocation(s, 'b4m-lo-006');
    s = withAttached(s, ['b4m-ma-044', 'b4m-ma-049', 'b4m-ma-050']);
    const first = b4mLocationDefeatEffects(s, []);
    const second = b4mLocationDefeatEffects(first, []);
    expect(second.b4mCountdown).toHaveLength(1);
  });

  test('LO-012 summons Haos (FINAL BATTLE) and shuffles the Side cards in', () => {
    let s = makeGame('b4mChris3', 2);
    s = withLocation(s, 'b4m-lo-012');
    const haos = withAttached(s, ['b4m-ma-054']);
    const out = b4mLocationDefeatEffects(haos, [defeatedIdOf(haos, 'b4m-ma-054')]);
    expect(out.b4mCountdown?.map(e => e.cardId)).toEqual(['b4m-ma-056']);
    expect(out.b4mCountdown?.[0]?.timeCounters).toBe(4);
    const spawnedNames = Object.values(out.cards)
      .filter(c => c.location.zone === 'mansionDeck' && c.instanceId.includes('#b4mM'))
      .map(c => c.cardId)
      .sort();
    expect(spawnedNames).toEqual(['b4m-ma-055', 'b4m-ma-055', 'b4m-ma-055', 'b4m-ma-092']);
  });

  test('LO-018 summons Derek Simmons (FINAL BATTLE) after three Simmons fall', () => {
    let s = makeGame('b4mLeon3', 2);
    s = withLocation(s, 'b4m-lo-018');
    s = withAttached(s, ['b4m-ma-076', 'b4m-ma-077', 'b4m-ma-078']);
    const out = b4mLocationDefeatEffects(s, []);
    expect(out.b4mCountdown?.map(e => e.cardId)).toEqual(['b4m-ma-079']);
    expect(out.mansionDeck.some(id => out.cards[id]?.cardId === 'b4m-ma-096')).toBe(true);
  });

  test('LO-024 adds Corrupted Counters and summons Carla Radames at 90+ Health', () => {
    let s = makeGame('b4mAda3', 2);
    s = withLocation(s, 'b4m-lo-024', { corrupted: 7 });
    const spores = withAttached(s, ['b4m-ma-081']);
    const out = b4mLocationDefeatEffects(spores, [defeatedIdOf(spores, 'b4m-ma-081')]);
    expect(out.b4mActiveLocation?.counters.corrupted).toBe(8);
    expect(out.b4mCountdown?.map(e => e.cardId)).toEqual(['b4m-ma-082']);
  });

  test('LO-024 summons Carla Radames when the Mansion is empty', () => {
    let s = makeGame('b4mAda3', 2);
    s = withLocation(s, 'b4m-lo-024');
    const out = b4mLocationDefeatEffects({ ...s, mansionDeck: [] }, []);
    expect(out.b4mCountdown?.map(e => e.cardId)).toEqual(['b4m-ma-082']);
  });

  test('b4mResolveCountdownLeavers returns an undefeated Final Battle BOSS with its Damage', () => {
    const s = makeGame('b4mLeon3', 2);
    const bossEntry = { instanceId: 'boss#1', cardId: 'b4m-ma-079', timeCounters: 0, damage: 40, revealed: true };
    const withBoss: GameState = { ...s, b4mCountdown: [bossEntry] };
    const out = b4mResolveCountdownLeavers(withBoss, ['boss#1'], []);
    expect(out.b4mCountdown).toHaveLength(1);
    expect(out.b4mCountdown?.[0]).toMatchObject({ timeCounters: 4, damage: 40, revealed: false });
  });

  test('MA-082 heals its Corrupted-Counter amount when it is not Defeated', () => {
    let s = makeGame('b4mAda3', 2);
    s = withLocation(s, 'b4m-lo-024', { corrupted: 3 });
    const bossEntry = { instanceId: 'boss#1', cardId: 'b4m-ma-082', timeCounters: 0, damage: 90, revealed: true };
    const withBoss: GameState = { ...s, b4mCountdown: [bossEntry] };
    const out = b4mResolveCountdownLeavers(withBoss, ['boss#1'], []);
    // 90 marked Damage - 10 per Corrupted Counter (3) = 60.
    expect(out.b4mCountdown?.[0]).toMatchObject({ timeCounters: 4, damage: 60, revealed: false });
  });

  test('MA-082 does not heal below 0 marked Damage', () => {
    let s = makeGame('b4mAda3', 2);
    s = withLocation(s, 'b4m-lo-024', { corrupted: 8 });
    const bossEntry = { instanceId: 'boss#1', cardId: 'b4m-ma-082', timeCounters: 0, damage: 20, revealed: true };
    const withBoss: GameState = { ...s, b4mCountdown: [bossEntry] };
    const out = b4mResolveCountdownLeavers(withBoss, ['boss#1'], []);
    expect(out.b4mCountdown?.[0]).toMatchObject({ damage: 0 });
  });

  test('LO-006 returns Ustanak with one fewer Time Counter each time', () => {
    const s = makeGame('b4mJake3', 2);
    const bossEntry = { instanceId: 'boss#1', cardId: 'b4m-ma-051', timeCounters: 0, damage: 0, revealed: true, returnCounters: 4 };
    const withBoss: GameState = { ...s, b4mCountdown: [bossEntry] };
    const first = b4mResolveCountdownLeavers(withBoss, ['boss#1'], []);
    expect(first.b4mCountdown?.[0]).toMatchObject({ timeCounters: 3, returnCounters: 3 });
    const second = b4mResolveCountdownLeavers(
      { ...first, b4mCountdown: first.b4mCountdown?.map(e => ({ ...e, timeCounters: 0, revealed: true })) },
      ['boss#1'],
      [],
    );
    expect(second.b4mCountdown?.[0]).toMatchObject({ timeCounters: 2, returnCounters: 2 });
  });

  test('a defeated countdown card leaves the Countdown Area', () => {
    const s = makeGame('b4mJake3', 2);
    const entry = { instanceId: 'normal#1', cardId: 'b4m-ma-001', timeCounters: 0, damage: 0, revealed: true };
    const out = b4mResolveCountdownLeavers({ ...s, b4mCountdown: [entry] }, ['normal#1'], ['normal#1']);
    expect(out.b4mCountdown).toEqual([]);
  });
});