import { describe, expect, test } from 'vitest';
import { applyAction } from './actions';
import { checkWin, setup, startTurn } from './game';
import { applyVersusDefeat, resolveVersusLoot, versusLevel, VERSUS_WIN_DECORATIONS } from './versus';
import { validateAction } from './validate';
import { SCENARIOS, ALL_CARDS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import type { GameState } from '../types';

/**
 * Premier Versus Mode (rulebook p.18-20, Game Mode 3):
 *
 * - No Mansion: an Explore is spent Attacking another Character.
 * - A defeated Character is flipped face down, the attacker gains 1
 *   Decoration and may loot one Weapon from the defender's Inventory, Hand or
 *   Discard Pile. The defender then shuffles Hand + Discard into the Inventory,
 *   draws 5 and, on its next turn, only flips up and passes.
 * - No Maximum-Health loss and no permanent death in Versus.
 * - First Character to 3 Decorations wins.
 */

const human = (name: string): { name: string; controller: 'human' } => ({ name, controller: 'human' });

function scenarioDef(id: ScenarioId): { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined {
  return SCENARIOS.find(s => s.id === id) as
    | { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> }
    | undefined;
}

function makeVersus(over: (s: GameState) => GameState = s => s): GameState {
  const s = setup(
    { scenario: 'quickAndEasy', seed: 7, players: [human('A'), human('B')] },
    cardsForScenario('quickAndEasy'),
    pilesForScenario('quickAndEasy'),
    scenarioDef('quickAndEasy')?.mansionCards,
  );
  return over(s);
}

/** Register fresh card instances in the requested zones. */
function withCards(
  st: GameState,
  entries: ReadonlyArray<{ id: string; cardId: string; zone: 'hand' | 'discard' | 'inventory' | 'playArea' }>,
): GameState {
  const cards = { ...st.cards };
  for (const e of entries) {
    cards[e.id] = { instanceId: e.id, cardId: e.cardId, location: { zone: e.zone, index: 0 } };
  }
  return { ...st, cards };
}

/** A two-seat Versus game where seat 1 is one hit from defeat. */
function lethalSetups(): GameState {
  const base = makeVersus(st => ({
    ...st,
    activeSeat: 0,
    seats: st.seats.map((p, i) => (i === 1
      ? {
          ...p,
          hp: 5,
          hand: ['we-009#h1'],
          discard: ['we-002#d1'],
          playArea: ['we-001#pa1'],
          inventory: ['am-001#i1', 'am-001#i2', 'am-001#i3', 'am-001#i4', 'am-001#i5'],
        }
      : p)),
  }));
  return withCards(base, [
    { id: 'we-009#h1', cardId: 'we-009', zone: 'hand' },
    { id: 'we-002#d1', cardId: 'we-002', zone: 'discard' },
    { id: 'we-001#pa1', cardId: 'we-001', zone: 'playArea' },
    { id: 'am-001#i1', cardId: 'am-001', zone: 'inventory' },
    { id: 'am-001#i2', cardId: 'am-001', zone: 'inventory' },
    { id: 'am-001#i3', cardId: 'am-001', zone: 'inventory' },
    { id: 'am-001#i4', cardId: 'am-001', zone: 'inventory' },
    { id: 'am-001#i5', cardId: 'am-001', zone: 'inventory' },
  ]);
}

describe('Versus Mode setup', () => {
  test('the dedicated Versus scenarios turn the mode on and build no Mansion', () => {
    const s = makeVersus();
    expect(s.versusMode).toBe(true);
    expect(s.mansionDeck).toHaveLength(0);
    expect(s.b4mMercenary).toBeUndefined();
  });

  test('the Versus toggle works on a normal scenario and adds the reaction piles', () => {
    const def = scenarioDef('firstTimer');
    const s = setup(
      { scenario: 'firstTimer', seed: 7, players: [human('A'), human('B')], versusMode: true },
      cardsForScenario('firstTimer'),
      pilesForScenario('firstTimer', { versusMode: true }),
      def?.mansionCards,
    );
    expect(s.versusMode).toBe(true);
    expect(s.mansionDeck).toHaveLength(0);
    const pileCards = Object.values(s.marketPiles).flatMap(p => p.cards).map(id => s.cards[id]?.cardId);
    expect(pileCards).toContain('ac-008');
    expect(pileCards).toContain('ac-012');
  });

  test('Explore is rejected because Versus has no Mansion', () => {
    const s = makeVersus();
    const result = validateAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('Versus');
  });
});

describe('Versus defeat', () => {
  test('a defeat awards the attacker 1 Decoration and flips the defender face down', () => {
    const s = lethalSetups();
    const after = applyVersusDefeat(s, 0, 1);
    expect(after.seats[0]!.decorations).toBe(1);
    expect(after.seats[0]!.level).toBe(1);
    const defender = after.seats[1]!;
    expect(defender.downed).toBe(true);
    expect(defender.dead).toBe(false);
    expect(defender.hp).toBe(0);
  });

  test('the loot prompt offers only Weapons from Inventory/Hand/Discard, never the Play Area', () => {
    const s = applyVersusDefeat(lethalSetups(), 0, 1);
    const prompt = s.prompts.find(p => p.payload?.kind === 'versusLoot');
    expect(prompt).toBeDefined();
    expect(prompt!.seat).toBe(0);
    expect(prompt!.options).toEqual(['we-009#h1', 'we-002#d1', 'Decline']);
    // Zones stay intact until the attacker chooses.
    expect(s.seats[1]!.hand).toEqual(['we-009#h1']);
    expect(s.seats[1]!.discard).toEqual(['we-002#d1']);
  });

  test('declining the loot shuffles Hand + Discard + Play Area and draws 5', () => {
    const s = applyVersusDefeat(lethalSetups(), 0, 1);
    const after = resolveVersusLoot(s, 0, 1, 'Decline');
    const defender = after.seats[1]!;
    expect(defender.downed).toBe(true);
    expect(defender.hand).toHaveLength(5);
    expect(defender.discard).toEqual([]);
    expect(defender.playArea).toEqual([]);
    // No zone may lose a registered card.
    const allZones = [...defender.hand, ...defender.inventory, ...defender.discard, ...defender.playArea];
    for (const id of ['we-009#h1', 'we-002#d1', 'we-001#pa1', 'am-001#i1', 'am-001#i2', 'am-001#i3', 'am-001#i4', 'am-001#i5']) {
      expect(allZones.filter(x => x === id)).toHaveLength(1);
    }
  });

  test('taking a Weapon moves it to the attacker Discard Pile, then the defender resets', () => {
    const s = applyVersusDefeat(lethalSetups(), 0, 1);
    const after = resolveVersusLoot(s, 0, 1, 'we-009#h1');
    expect(after.seats[0]!.discard).toContain('we-009#h1');
    const defender = after.seats[1]!;
    expect(defender.inventory).not.toContain('we-009#h1');
    expect(defender.hand).not.toContain('we-009#h1');
    expect(defender.hand).toHaveLength(5);
  });

  test('with no Weapon to take the defender resets immediately (no prompt)', () => {
    const base = makeVersus(st => ({
      ...st,
      seats: st.seats.map((p, i) => (i === 1
        ? { ...p, hp: 5, hand: [], discard: [], playArea: [], inventory: ['am-001#i1', 'am-001#i2', 'am-001#i3', 'am-001#i4', 'am-001#i5'] }
        : p)),
    }));
    const s = withCards(base, [
      { id: 'am-001#i1', cardId: 'am-001', zone: 'inventory' },
      { id: 'am-001#i2', cardId: 'am-001', zone: 'inventory' },
      { id: 'am-001#i3', cardId: 'am-001', zone: 'inventory' },
      { id: 'am-001#i4', cardId: 'am-001', zone: 'inventory' },
      { id: 'am-001#i5', cardId: 'am-001', zone: 'inventory' },
    ]);
    const after = applyVersusDefeat(s, 0, 1);
    expect(after.prompts.filter(p => p.payload?.kind === 'versusLoot')).toHaveLength(0);
    expect(after.seats[1]!.downed).toBe(true);
    expect(after.seats[1]!.hand).toHaveLength(5);
  });

  test('an Infected Character keeps Outbreak death semantics in Versus', () => {
    const base = makeVersus(st => ({
      ...st,
      seats: st.seats.map((p, i) => (i === 1 ? { ...p, hp: 0, isInfectedCharacter: true } : p)),
    }));
    const after = applyVersusDefeat(base, 0, 1);
    expect(after.seats[0]!.decorations).toBe(0);
    expect(after.seats[1]!.downed).toBe(false);
  });

  test('attack damage at 0 Health routes through the Versus defeat', () => {
    const base = setup(
      { scenario: 'quickAndEasy', seed: 7, players: [human('A'), human('B')] },
      ALL_CARDS,
      pilesForScenario('quickAndEasy'),
      scenarioDef('quickAndEasy')?.mansionCards,
    );
    const overridden = {
      ...base,
      seats: base.seats.map((p, i) => {
        if (i === 0) {
          return { ...p, isInfectedCharacter: true, characterInstanceId: 'ch-033#z', hp: 140, maxHp: 140, exploresLeft: 1 };
        }
        return { ...p, hp: 5, hand: ['we-009#h1'], discard: [], playArea: [], inventory: [] };
      }),
    };
    const s = withCards(overridden, [
      { id: 'ch-033#z', cardId: 'ch-033', zone: 'hand' },
      { id: 'we-009#h1', cardId: 'we-009', zone: 'hand' },
    ]);
    // Re-register the infection card on the seat, not in a zone.
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1 });
    expect(after.seats[0]!.decorations).toBe(1);
    expect(after.seats[1]!.downed).toBe(true);
    expect(after.seats[1]!.dead).toBe(false);
  });
});

describe('Versus attack reactions', () => {
  test('a surviving target strikes back with its own base Damage', () => {
    const base = makeVersus(st => ({
      ...st,
      activeSeat: 0,
      seats: st.seats.map((p, i) => (i === 0
        ? { ...p, hp: 100, maxHp: 100, turnAmmo: 0, exploresLeft: 1, hand: [], discard: [], playArea: [] }
        : { ...p, hp: 100, maxHp: 100, hand: [], discard: [], playArea: [] })),
    }));
    const characterId = base.seats[1]!.characterInstanceId as string;
    const cardId = base.cards[characterId]!.cardId;
    // Characters print no Damage value; an ability can raise it (Hunk L2).
    const s: GameState = {
      ...withCards(base, [{ id: 'we-004#rb', cardId: 'we-004', zone: 'hand' }]),
      seats: base.seats.map((p, i) => (i === 0 ? { ...p, hand: ['we-004#rb'] } : p)),
      cardDefs: { ...base.cardDefs, [cardId]: { ...base.cardDefs[cardId]!, baseDamage: 10 } },
    };
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-004#rb'] });
    expect(after.seats[1]!.hp).toBe(95); // Combat Knife deals 5
    expect(after.seats[0]!.hp).toBe(90); // target survives and retaliates for 10
  });

  test('Grenade splash deals 5 to the Characters adjacent to the target', () => {
    const base = setup(
      { scenario: 'quickAndEasy', seed: 7, players: [human('A'), human('B'), human('C')] },
      cardsForScenario('quickAndEasy'),
      pilesForScenario('quickAndEasy'),
      scenarioDef('quickAndEasy')?.mansionCards,
    );
    const overridden = {
      ...base,
      activeSeat: 0,
      seats: base.seats.map((p, i) => {
        if (i === 0) return { ...p, turnAmmo: 0, hand: ['we-001#g1'], discard: [], playArea: [] };
        if (i === 1) return { ...p, hp: 100, maxHp: 100 };
        return { ...p, hp: 5, maxHp: 100 };
      }),
    };
    const s = withCards(overridden, [{ id: 'we-001#g1', cardId: 'we-001', zone: 'hand' }]);
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-001#g1'] });
    // Seat 2 is adjacent to the target and takes the 5 splash, defeating it.
    expect(after.seats[2]!.hp).toBe(0);
    expect(after.seats[2]!.downed).toBe(true);
    expect(after.seats[0]!.decorations).toBe(1);
    // The Grenade leaves the hand and returns to its Resource Pile after use.
    const grenadePile = Object.values(after.marketPiles).some(p => p.cards.includes('we-001#g1'));
    expect(grenadePile).toBe(true);
    expect(after.seats[0]!.hand).not.toContain('we-001#g1');
  });

  test('Grenade splash skips Infected Characters (Outbreak edge)', () => {
    const base = setup(
      { scenario: 'quickAndEasy', seed: 7, players: [human('A'), human('B'), human('C')] },
      cardsForScenario('quickAndEasy'),
      pilesForScenario('quickAndEasy'),
      scenarioDef('quickAndEasy')?.mansionCards,
    );
    const overridden = {
      ...base,
      activeSeat: 0,
      seats: base.seats.map((p, i) => {
        if (i === 0) return { ...p, turnAmmo: 0, hand: ['we-001#g2'], discard: [], playArea: [] };
        if (i === 1) return { ...p, hp: 5, maxHp: 100 };
        return { ...p, hp: 100, maxHp: 100, isInfectedCharacter: true as const };
      }),
    };
    const s = withCards(overridden, [{ id: 'we-001#g2', cardId: 'we-001', zone: 'hand' }]);
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-001#g2'] });
    expect(after.seats[2]!.hp).toBe(100);
    expect(after.seats[2]!.downed).toBe(false);
  });

  test('AC-008 Back to Back reduces the attack by 20 when the defender accepts', () => {
    const base = makeVersus(st => ({
      ...st,
      activeSeat: 0,
      seats: st.seats.map((p, i) => {
        if (i === 0) return { ...p, turnAmmo: 0, hand: ['we-002#lb'], discard: [], playArea: [] };
        return { ...p, hp: 10, maxHp: 100, hand: ['ac-008#b2b'], discard: [], playArea: [] };
      }),
    }));
    const s = withCards(base, [
      { id: 'we-002#lb', cardId: 'we-002', zone: 'hand' },
      { id: 'ac-008#b2b', cardId: 'ac-008', zone: 'hand' },
    ]);
    const attacked = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-002#lb'] });
    const prompt = attacked.prompts.find(p => p.payload?.kind === 'ac008BackToBack');
    expect(prompt).toBeDefined();
    expect(prompt!.seat).toBe(1);
    // Target is held at pre-attack Health until the reaction resolves.
    expect(attacked.seats[1]!.hp).toBe(10);
    const after = applyAction(attacked, { type: 'chooseOption', seat: 1, promptId: prompt!.id, option: 0 });
    expect(after.seats[1]!.hp).toBe(5);
    expect(after.seats[1]!.downed).toBe(false);
    expect(after.seats[1]!.discard).toContain('ac-008#b2b');
    expect(after.seats[0]!.decorations).toBe(0);
  });

  test('declining AC-008 applies the full attack and defeats the defender', () => {
    const base = makeVersus(st => ({
      ...st,
      activeSeat: 0,
      seats: st.seats.map((p, i) => {
        if (i === 0) return { ...p, turnAmmo: 0, hand: ['we-002#lb'], discard: [], playArea: [] };
        return { ...p, hp: 10, maxHp: 100, hand: ['ac-008#b2b'], discard: [], playArea: [] };
      }),
    }));
    const s = withCards(base, [
      { id: 'we-002#lb', cardId: 'we-002', zone: 'hand' },
      { id: 'ac-008#b2b', cardId: 'ac-008', zone: 'hand' },
    ]);
    const attacked = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-002#lb'] });
    const prompt = attacked.prompts.find(p => p.payload?.kind === 'ac008BackToBack');
    expect(prompt).toBeDefined();
    const after = applyAction(attacked, { type: 'chooseOption', seat: 1, promptId: prompt!.id, option: 1 });
    expect(after.seats[0]!.decorations).toBe(1);
    expect(after.seats[1]!.downed).toBe(true);
  });
});

describe('Versus recovery and victory', () => {
  test('the next turn only flips up at full Health and passes, without max-HP loss', () => {
    const defeated = resolveVersusLoot(applyVersusDefeat(lethalSetups(), 0, 1), 0, 1, 'Decline');
    const maxHp = defeated.seats[1]!.maxHp;
    const hand = defeated.seats[1]!.hand;
    const after = startTurn({ ...defeated, activeSeat: 1 });
    const seat = after.seats[1]!;
    expect(seat.downed).toBe(false);
    expect(seat.dead).toBe(false);
    expect(seat.maxHp).toBe(maxHp);
    expect(seat.hp).toBe(maxHp);
    expect(seat.hand).toEqual(hand);
    expect(after.activeSeat).not.toBe(1);
  });

  test('Decorations level a Versus Character at 1 and 2+', () => {
    expect(versusLevel(0)).toBe(0);
    expect(versusLevel(1)).toBe(1);
    expect(versusLevel(2)).toBe(2);
    expect(versusLevel(3)).toBe(2);
  });

  test('the first Character to 3 Decorations wins with versusVictory', () => {
    const base = makeVersus(st => ({
      ...st,
      seats: st.seats.map((p, i) => (i === 0 ? { ...p, decorations: 2, level: 2 } : p)),
    }));
    const s = applyVersusDefeat(base, 0, 1);
    expect(s.seats[0]!.decorations).toBe(VERSUS_WIN_DECORATIONS);
    expect(s.prompts.filter(p => p.payload?.kind === 'versusLoot')).toHaveLength(0);
    const win = checkWin(s);
    expect(win.gameOver).toBe(true);
    expect(win.winners).toEqual([0]);
    expect(win.endReason).toBe('versusVictory');
  });
});