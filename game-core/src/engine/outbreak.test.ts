import { describe, expect, test } from 'vitest';
import { setup, startTurn, checkWin } from './game';
import { exploreDamage } from './explore';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { enumerateLegalActions } from '../ai/enumerate';
import { ALL_CARDS, OUTBREAK_PILES, OUTBREAK_MANSION } from '../data/cards';
import { SCENARIOS } from '../data/cards';
import type { Action, GameState, PlayerState } from '../types';

function withCards(st: GameState, ids: readonly string[]): GameState {
  const cards = { ...st.cards };
  for (const id of ids) {
    const cardId = id.split("#")[0]!;
    cards[id] = { instanceId: id, cardId, location: { zone: "hand", index: 0 } };
  }
  return { ...st, cards };
}
function pr(s: GameState): { id: string; payload?: Record<string, string>; options: string[]; seat: number } {
  return s.prompts[0] as unknown as { id: string; payload?: Record<string, string>; options: string[]; seat: number };
}
function outbreakState(over: (s: GameState) => GameState = s => s): GameState {
  const base = setup(
    {
      seed: 7,
      players: [
        { name: 'A', controller: 'human' },
        { name: 'B', controller: 'human' },
      ],
      scenario: 'outbreak',
    },
    ALL_CARDS,
    OUTBREAK_PILES,
    OUTBREAK_MANSION,
  );
  return over(base);
}

describe('Outbreak PvP is strictly cross-type (stated ruling 2026-11-25)', () => {
  // Uninfected Characters can only attack Infected Characters; Infected
  // Characters can only attack uninfected Characters, and only with Infection
  // cards — never weapons.
  const humanWithWeapon = (s: GameState): GameState => ({
    ...s,
    seats: s.seats.map((x, i) =>
      i === 0 ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, exploresLeft: 1 } : x),
  });
  const infectS1 = (s: GameState): GameState => ({
    ...s,
    seats: s.seats.map((x, i) =>
      i === 1 ? { ...x, isInfectedCharacter: true as const, characterInstanceId: 'ch-031#9', hp: 140, maxHp: 140, exploresLeft: 1, hand: [...x.hand, 'in-001#z1'] } : x),
    cards: {
      ...s.cards,
      'ch-031#9': { instanceId: 'ch-031#9', cardId: 'ch-031', location: { zone: 'hand' as const, index: 0 } },
      'in-001#z1': { instanceId: 'in-001#z1', cardId: 'in-001', location: { zone: 'hand' as const, index: 0 } },
    },
  });

  test('a non-Infected character can attack an Infected character', () => {
    const s = infectS1(humanWithWeapon(outbreakState()));
    const v = validateAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    expect(v.ok).toBe(true);
  });

  test('a non-Infected character CANNOT attack another non-Infected character', () => {
    const s = humanWithWeapon(outbreakState());
    const v = validateAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/non-infected can only attack infected/);
    // defense-in-depth: applying the illegal action throws (engine validates first)
    expect(() => applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' })).toThrow(/non-infected can only attack infected/);
  });

  test('an Infected character can attack a non-Infected character', () => {
    const s = infectS1(outbreakState());
    const v = validateAction({ ...s, activeSeat: 1 }, { type: 'attack', seat: 1, targetSeat: 0, infectionCardIds: ['in-001#z1'] });
    expect(v.ok).toBe(true);
  });

  test('an Infected character CANNOT attack another Infected character', () => {
    const s = infectS1(outbreakState());
    const both = {
      ...s,
      seats: s.seats.map((x, i) =>
        i === 0 ? { ...x, isInfectedCharacter: true as const, characterInstanceId: 'ch-032#9', hp: 140, maxHp: 140 } : x),
      cards: {
        ...s.cards,
        'ch-032#9': { instanceId: 'ch-032#9', cardId: 'ch-032', location: { zone: 'hand' as const, index: 0 } },
      },
    };
    const v = validateAction({ ...both, activeSeat: 1 }, { type: 'attack', seat: 1, targetSeat: 0, infectionCardIds: ['in-001#z1'] });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/infected cannot attack infected/);
  });

  test('an Infected character attacks with Infection cards only — weapons are rejected', () => {
    const s = infectS1(humanWithWeapon(outbreakState()));
    const v = validateAction({ ...s, activeSeat: 1 }, { type: 'attack', seat: 1, targetSeat: 0, weaponInstanceId: 'we-009#1' });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/infection cards, not weapons/);
  });

  test('bots offer attacks only across the types, and only with legal payloads', () => {
    // Human with a weapon vs ONLY another human: no attack is enumerated.
    const humansOnly = humanWithWeapon(outbreakState());
    const humanActs = enumerateLegalActions(humansOnly, 0);
    expect(humanActs.some(a => a.type === 'attack')).toBe(false);
    // Same human vs an Infected character: weapon attacks ARE enumerated.
    const withZombie = infectS1(humanWithWeapon(outbreakState()));
    const withZombieActs = enumerateLegalActions(withZombie, 0);
    expect(withZombieActs.some(a => a.type === 'attack' && a.targetSeat === 1)).toBe(true);
    // Infected attacker vs a human: infection-card attacks only, never weapons.
    // (enumerateLegalActions validates against the active seat, so seat 1 must
    // be the one whose turn it is.)
    const infectedActs = enumerateLegalActions({ ...withZombie, activeSeat: 1 }, 1);
    const atks = infectedActs.filter(a => a.type === 'attack') as Array<
      { type: 'attack'; targetSeat: number; weaponInstanceId?: string; infectionCardIds?: readonly string[] }>;
    expect(atks.length).toBeGreaterThan(0);
    for (const a of atks) {
      expect(a.targetSeat).toBe(0);
      expect(a.weaponInstanceId).toBeUndefined();
    }
    // Infected attacker with ONLY infected targets: no attack at all.
    const zombiesOnly = {
      ...infectS1(outbreakState()),
      seats: infectS1(outbreakState()).seats.map((x, i) =>
        i === 0 ? { ...x, isInfectedCharacter: true as const } : x),
    };
    const zombieActs = enumerateLegalActions(zombiesOnly, 1);
    expect(zombieActs.some(a => a.type === 'attack')).toBe(false);
  });
});

describe('Outbreak Infected Characters cannot Explore the Mansion or use Weapons', () => {
  // Regression: a dead player who reanimated as an Infected Character was
  // explored by the bot with the Combat Knives it had drawn. Rulebook
  // ("Infected Characters"): 0 Buys / 0 Actions / 1 Explore, "CANNOT Explore
  // the Mansion", and cannot play Items or Weapons unless a card says
  // otherwise. The single Explore is spent Attacking another Character.
  const KNIFE = 'we-004#z1';
  const HERB = 'it-001#z1';
  const infectedTurn = (
    over: (p: PlayerState) => PlayerState = p => p,
  ): GameState => outbreakState(st => ({
    ...st,
    activeSeat: 1,
    seats: st.seats.map((x, i) => (i === 1
      ? over({
          ...x,
          isInfectedCharacter: true as const,
          characterInstanceId: 'ch-031#9',
          hp: 140,
          maxHp: 140,
          exploresLeft: 1,
          turnAmmo: 0,
          hand: [...x.hand, KNIFE, HERB],
        })
      : x)),
    cards: {
      ...st.cards,
      'ch-031#9': { instanceId: 'ch-031#9', cardId: 'ch-031', location: { zone: 'hand' as const, index: 0 } },
      [KNIFE]: { instanceId: KNIFE, cardId: 'we-004', location: { zone: 'hand' as const, index: 0 } },
      [HERB]: { instanceId: HERB, cardId: 'it-001', location: { zone: 'hand' as const, index: 0 } },
    },
  }));

  test('explore is rejected even with a usable weapon in hand', () => {
    const s = infectedTurn();
    const v = validateAction(s, { type: 'explore', seat: 1, weapons: [KNIFE], exploreCount: 1 });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/infected characters cannot explore/);
    expect(() => applyAction(s, { type: 'explore', seat: 1, weapons: [KNIFE], exploreCount: 1 }))
      .toThrow(/infected characters cannot explore/);
  });

  test('an unarmed explore is rejected too (the Mansion is off limits)', () => {
    const v = validateAction(infectedTurn(), { type: 'explore', seat: 1, weapons: [], exploreCount: 1 });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/infected characters cannot explore/);
  });

  test('the bot enumerates no explore, but still finds its Attack', () => {
    const acts = enumerateLegalActions(infectedTurn(), 1);
    expect(acts.some(a => a.type === 'explore')).toBe(false);
    expect(acts.some(a => a.type === 'attack')).toBe(true);
  });

  test('playWeapon (hold) is rejected', () => {
    const v = validateAction(infectedTurn(), { type: 'playWeapon', seat: 1, instanceId: KNIFE });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/infected characters cannot play weapons/);
  });

  test('playItem is rejected', () => {
    const v = validateAction(infectedTurn(), { type: 'playItem', seat: 1, instanceId: HERB });
    expect(v.ok).toBe(false);
    expect(!v.ok && v.reason).toMatch(/infected characters cannot play items/);
  });

  test('a forced-Explore debt cannot deadlock an Infected Character turn', () => {
    const s = infectedTurn(p => ({ ...p, mustExplore: true }));
    expect(validateAction(s, { type: 'endTurn', seat: 1 }).ok).toBe(true);
  });

  test('the game ends once every Character is an Infected Character (Decorations decide)', () => {
    // Rulebook (Game End): "If every Player's Character is either Permanently
    // Defeated and/or is an Infected Character, the game ends, and all Players
    // total up their Decorations." Without this the all-infected table has no
    // legal move (no Explore, no cross-type Attack) and stalls forever.
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => ({
        ...x,
        isInfectedCharacter: true as const,
        hp: i === 0 ? 100 : 140,
        decorations: i === 1 ? 4 : 2,
      })),
    }));
    const win = checkWin(s);
    expect(win.gameOver).toBe(true);
    expect(win.endReason).toBe('allInfected');
    expect(win.winners).toEqual([1]);
  });

  test('a dead seat still waiting to reanimate keeps the game alive', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true as const }
        : { ...x, dead: true, hp: 0, pendingReanimate: true })),
    }));
    expect(checkWin(s).gameOver).toBe(false);
  });
});

describe('Outbreak mode', () => {
  test('setup builds the Infection Deck and the per-seat infection fields', () => {
    const s = outbreakState();
    // IN-001..IN-007 copies 5,6,6,6,6,6,5 = 40
    expect(s.infectionDeck).toHaveLength(40);
    expect(s.endInfectedCardId).toBe('ma-041');
    expect(s.seats[0]!.infectionCards).toEqual([]);
    expect(s.seats[0]!.isInfectedCharacter).toBe(false);
    expect(s.seats[0]!.exploredOrAttackedThisTurn).toBe(false);
    // the scenario is registered with its own piles + mansion
    const def = SCENARIOS.find(x => x.id === 'outbreak') as { mansionCards?: readonly unknown[] } | undefined;
    expect(def?.mansionCards?.length).toBe(17);
  });

  test('ending a turn without Exploring raises the Infection Level by 1', () => {
    const s = outbreakState();
    const after = applyAction(s, { type: 'endTurn', seat: 0 });
    expect(after.seats[0]!.infectionCards).toHaveLength(1);
    expect(after.infectionDeck).toHaveLength(39);
  });

  test('Exploring the Mansion suppresses the end-of-turn Infection increase', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20 } : x)),
    }));
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    expect(explored.seats[0]!.exploredOrAttackedThisTurn).toBe(true);
    const after = applyAction(explored, { type: 'endTurn', seat: 0 });
    expect(after.seats[0]!.infectionCards).toHaveLength(0);
    expect(after.infectionDeck).toHaveLength(40);
  });

  test('reaching the Maximum Infection Level kills the Character, who reanimates as a Zombie', () => {
    const nine = ['in-001#1', 'in-001#2', 'in-001#3', 'in-001#4', 'in-001#5', 'in-002#1', 'in-002#2', 'in-002#3', 'in-002#4'];
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, infectionCards: [...nine] } : x)),
    }));
    const after = applyAction(s, { type: 'endTurn', seat: 0 });
    expect(after.infectionDeck).toHaveLength(39); // one Infection drawn
    expect(after.seats[0]!.dead).toBe(true);
    expect(after.seats[0]!.pendingReanimate).toBe(true);
    // the face-up Infections were shuffled into the Inventory
    expect(after.seats[0]!.infectionCards).toEqual([]);

    const reanimated = startTurn({ ...after, activeSeat: 0 });
    expect(reanimated.seats[0]!.dead).toBe(false);
    expect(reanimated.seats[0]!.isInfectedCharacter).toBe(true);
    const zid = reanimated.cards[reanimated.seats[0]!.characterInstanceId]?.cardId;
    expect(['ch-031', 'ch-032', 'ch-033']).toContain(zid);
    // Infected Character restrictions: 0 Buys, 0 Actions, 1 Explore
    expect(reanimated.seats[0]!.actionsLeft).toBe(0);
    expect(reanimated.seats[0]!.buysLeft).toBe(0);
    expect(reanimated.seats[0]!.exploresLeft).toBe(1);
  });

  test('a non-infected Character Attacks an Infected Character with a weapon', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20 };
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#2', hp: 140, maxHp: 140 };
      }),
      cards: {
        ...st.cards,
        'ch-033#2': { instanceId: 'ch-033#2', cardId: 'ch-033', location: { zone: 'hand', index: 0 } },
      },
    }));
    const before = s.seats[0]!.hp;
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    // Handgun 10 damage vs Zombie C 140 HP -> survives, so it deals its 10 base
    // Damage back to the attacker.
    expect(atk.seats[1]!.hp).toBe(130);
    expect(atk.seats[0]!.hp).toBe(before - 10);
    expect(atk.seats[0]!.exploresLeft).toBe(0);
  });

  test('an Infected Character Attacks with its base Damage', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) {
          return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#1', hp: 140, maxHp: 140, exploresLeft: 1 };
        }
        return x;
      }),
      cards: {
        ...st.cards,
        'ch-033#1': { instanceId: 'ch-033#1', cardId: 'ch-033', location: { zone: 'hand', index: 0 } },
      },
    }));
    const targetBefore = s.seats[1]!.hp;
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1 });
    expect(atk.seats[1]!.hp).toBe(targetBefore - 10);
    expect(atk.seats[0]!.exploresLeft).toBe(0);
  });

  test('the logged attack records the resolved hit and the Weapon used', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: ['we-009#1'], turnAmmo: 20, exploresLeft: 1 };
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#1', hp: 140, maxHp: 140 };
      }),
      cards: {
        ...st.cards,
        'we-009#1': { instanceId: 'we-009#1', cardId: 'we-009', location: { zone: 'hand', index: 0 } },
        'ch-033#1': { instanceId: 'ch-033#1', cardId: 'ch-033', location: { zone: 'hand', index: 0 } },
      },
    }));
    // The player selects the Weapon exactly like an explore; the logged result
    // must name every Weapon used for the client's reveal.
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#1'] });
    const logged = atk.log[atk.log.length - 1]?.action;
    expect(logged?.type).toBe('attack');
    if (logged?.type !== 'attack') return;
    expect(logged.attackResult).toEqual({
      damage: 10,
      targetHp: 130,
      targetMaxHp: 140,
      targetDefeated: false,
      counterDamage: 10,
      usedWeaponId: 'we-009#1',
      usedWeaponIds: ['we-009#1'],
    });
  });

  test('Attacking an Infected Character counts as Exploring for the Infection check', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20 };
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-031#2', hp: 140, maxHp: 140 };
      }),
      cards: {
        ...st.cards,
        'ch-031#2': { instanceId: 'ch-031#2', cardId: 'ch-031', location: { zone: 'hand', index: 0 } },
      },
    }));
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    expect(atk.seats[0]!.exploredOrAttackedThisTurn).toBe(true);
    const after = applyAction(atk, { type: 'endTurn', seat: 0 });
    expect(after.seats[0]!.infectionCards).toHaveLength(0);
  });

  // --- infected-card effects ---
  function forceTop(st: GameState, instanceId: string): GameState {
    return {
      ...st,
      mansionDeck: [instanceId, ...st.mansionDeck.filter(id => id !== instanceId)],
    };
  }

  test('MA-042 Yawn: reveal raises the exploring character\'s Infection Level', () => {
    const s = outbreakState(st => forceTop({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20 } : x)),
    }, 'ma-042#1'));
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    // level 0 <= 5 -> +2
    expect(explored.seats[0]!.infectionCards).toHaveLength(2);
    // above the threshold -> +1
    const high = outbreakState(st => forceTop({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, infectionCards: ['in-001#1', 'in-001#2', 'in-001#3', 'in-001#4', 'in-001#5', 'in-002#1'] }
        : x)),
    }, 'ma-042#1'));
    const exploredHigh = applyAction(high, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    expect(exploredHigh.seats[0]!.infectionCards).toHaveLength(7);
  });

  test('MA-043 Nemesis (2nd form): reveal raises every character\'s Infection Level', () => {
    const s = outbreakState(st => forceTop({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20 } : x)),
    }, 'ma-043#1'));
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    expect(explored.seats[0]!.infectionCards).toHaveLength(1);
    expect(explored.seats[1]!.infectionCards).toHaveLength(1);
  });

  test('MA-046 Web Spinner: not defeated raises the Infection Level by 1', () => {
    const s = outbreakState(st => forceTop({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20 } : x)),
    }, 'ma-046#1'));
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    expect(explored.seats[0]!.infectionCards).toHaveLength(1);
  });

  test('MA-041 Tyrant T-002: not defeated raises the Infection Level by 1 + level and shuffles it back', () => {
    const s = outbreakState(st => forceTop({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, level: 2 } : x)),
    }, 'ma-041#1'));
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    expect(explored.seats[0]!.infectionCards).toHaveLength(3); // 1 + level 2
    expect(explored.mansionDeck).toContain('ma-041#1');
    expect(explored.seats[0]!.attached).not.toContain('ma-041#1');
  });

  test('MA-053 Lisa Trevor: defeated raises the Infection Level by 1 and goes to the Mansion bottom', () => {
    const s = outbreakState(st => forceTop({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'we-029#1'], turnAmmo: 60 } : x)),
    }, 'ma-053#1'));
    const explored = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-029#1'], exploreCount: 1 });
    expect(explored.seats[0]!.infectionCards).toHaveLength(1);
    expect(explored.seats[0]!.attached).not.toContain('ma-053#1');
    expect(explored.mansionDeck).toContain('ma-053#1');
  });
  // --- action cards ---
  test('AC-028 Higher Priorities: choose +3 cards or +2 actions', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'ac-028#1'] } : x)),
    })), ['ac-028#1']);
    const baseHand = s.seats[0]!.hand.length;
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-028#1' });
    expect(pr(played).payload?.kind).toBe('higherPriorities');
    const cards = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 0 });
    expect(cards.seats[0]!.hand.length).toBe(baseHand - 1 + 3);
    const actions = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 1 });
    expect(actions.seats[0]!.actionsLeft).toBe(2);
  });

  test('AC-030 Returned Favor: +2 cards, attaches, then +1 card and discards itself next turn', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'ac-030#1'] } : x)),
    })), ['ac-030#1']);
    const baseHand = s.seats[0]!.hand.length;
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-030#1' });
    expect(played.seats[0]!.attached).toContain('ac-030#1');
    expect(played.seats[0]!.hand.length).toBe(baseHand - 1 + 2);
    const next = startTurn({ ...played, activeSeat: 0 });
    expect(next.seats[0]!.attached).not.toContain('ac-030#1');
    expect(next.seats[0]!.discard).toContain('ac-030#1');
  });

  test('AC-027 By Any Means Necessary: +2 actions and a net -1 Infection Level', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, hand: [...x.hand, 'ac-027#1'], infectionCards: ['in-001#1', 'in-001#2', 'in-001#3'] }
        : x)),
    })), ['ac-027#1']);
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-027#1' });
    expect(played.seats[0]!.actionsLeft).toBe(2); // 1 - 1 (play) + 2
    expect(played.seats[0]!.infectionCards).toHaveLength(2);
  });

  test('AC-023 Power of the t-Virus: +20 damage and an optional +20 Gold trash', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'ac-023#1'], turnAmmo: 20 } : x)),
    }));
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-023#1' });
    expect(played.seats[0]!.weaponDamageBonusThisTurn).toBe(20);
    expect(pr(played).payload?.kind).toBe('powerOfTVirus');
    const trashed = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 0 });
    expect(trashed.seats[0]!.turnGold).toBe(20);
    expect(trashed.seats[0]!.playArea).not.toContain('ac-023#1');
  });

  test('AC-023: exploring and ending the turn raises the Infection Level', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, hand: [...x.hand, 'ac-023#1', 'we-009#1'], turnAmmo: 20 }
        : x)),
    }));
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-023#1' });
    const declined = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 1 });
    const explored = applyAction(declined, { type: 'explore', seat: 0, weapons: ['we-009#1'], exploreCount: 1 });
    const after = applyAction(explored, { type: 'endTurn', seat: 0 });
    expect(after.seats[0]!.infectionCards).toHaveLength(1);
  });
  test('AC-026 Injection: discard any number, draw the same, optional -1 Infection', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, hand: [...x.hand, 'ac-026#1'], infectionCards: ['in-001#1', 'in-001#2', 'in-001#3'] }
        : x)),
    })), ['ac-026#1']);
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-026#1' });
    expect(played.seats[0]!.actionsLeft).toBe(1); // 1 - 1 + 1
    expect(pr(played).payload?.kind).toBe('injectionDiscard');
    const d1 = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 0 });
    expect(pr(d1).payload?.count).toBe('1');
    const d2 = applyAction(d1, { type: 'chooseOption', seat: 0, promptId: pr(d1).id, option: 0 });
    expect(pr(d2).payload?.count).toBe('2');
    const donePrompt = pr(d2);
    const done = applyAction(d2, { type: 'chooseOption', seat: 0, promptId: donePrompt.id, option: donePrompt.options.indexOf('DONE') });
    expect(pr(done).payload?.kind).toBe('injectionTrash');
    const trashed = applyAction(done, { type: 'chooseOption', seat: 0, promptId: pr(done).id, option: 0 });
    expect(trashed.seats[0]!.infectionCards).toHaveLength(2);
    // Regression: the Injection prompt must carry the played card's instance id.
    // Without it the card was never trashed, '' was pushed onto `removed`, and
    // the infection card that left the face-up pile vanished from every zone.
    expect(trashed.seats[0]!.playArea).not.toContain('ac-026#1');
    // Trash ruling: the Injection card itself returns to its action pile.
    expect(trashed.removed).not.toContain('ac-026#1');
    expect(Object.values(trashed.marketPiles).some(p => p.cards.includes('ac-026#1'))).toBe(true);
    expect(trashed.removed).not.toContain('');
    expect(trashed.infectionDeck).toContain('in-001#3');
  });

  test('AC-029 Parting Ways: +1 action, trash a card, then gain a Resource card', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, hand: [...x.hand, 'ac-029#1'] } : x)),
    })), ['ac-029#1']);
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-029#1' });
    expect(played.seats[0]!.actionsLeft).toBe(1);
    expect(pr(played).payload?.kind).toBe('partingWays');
    const trashed = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 0 });
    expect(pr(trashed).payload?.kind).toBe('partingWaysGain');
    const declined = applyAction(trashed, { type: 'chooseOption', seat: 0, promptId: pr(trashed).id, option: pr(trashed).options.indexOf('Decline') });
    expect(declined.seats[0]!.hand).not.toContain(pr(played).options[0]!);
  });

  test('AC-031 The Gathering Darkness: target trashes their best Ammunition and gains Ammo x10', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: [...x.hand, 'ac-031#1'] };
        return { ...x, hand: [...x.hand, 'am-003#1'] };
      }),
    })), ['ac-031#1', 'am-003#1']);
    const played = applyAction(s, { type: 'playActionCard', seat: 0, instanceId: 'ac-031#1' });
    expect(pr(played).payload?.kind).toBe('gatheringDarkness');
    const done = applyAction(played, { type: 'chooseOption', seat: 0, promptId: pr(played).id, option: 0 });
    expect(done.seats[1]!.hand).not.toContain('am-003#1');
    expect(done.seats[1]!.discard).toContain('am-003#1');
    // Ammo x30 provides 30 ammo -> three Ammo x10
    expect(done.seats[1]!.hand.filter(id => id.includes('#g') && done.cards[id]?.cardId === 'am-001')).toHaveLength(3);
  });
  // --- infection cards ---
  test('IN-001 Claw: 10 damage and the target is limited to one Action next turn', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-031#1', hp: 140, maxHp: 140, exploresLeft: 1, hand: [...x.hand, 'in-001#1'] }
        : x)),
    })), ['ch-031#1', 'in-001#1']);
    const before = s.seats[1]!.hp;
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-001#1'] });
    expect(atk.seats[1]!.hp).toBe(before - 10);
    expect(atk.seats[1]!.actionsCapNextTurn).toBe(1);
    const next = startTurn({ ...atk, activeSeat: 1 });
    expect(next.seats[1]!.actionsLeft).toBe(1);
    expect(next.seats[1]!.actionsCapNextTurn).toBeUndefined();
  });

  test('IN-006 Devour: 5 damage and heals the infected character', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-031#1', hp: 100, maxHp: 140, exploresLeft: 1, hand: [...x.hand, 'in-006#1'] }
        : x)),
    })), ['ch-031#1', 'in-006#1']);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-006#1'] });
    expect(atk.seats[1]!.hp).toBe(s.seats[1]!.hp - 5);
    expect(atk.seats[0]!.hp).toBe(120);
  });

  test('IN-007 Infection: the target gains 1 Infection Level', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-031#1', hp: 140, maxHp: 140, exploresLeft: 1, hand: [...x.hand, 'in-007#1'] }
        : x)),
    })), ['ch-031#1', 'in-007#1']);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-007#1'] });
    expect(atk.seats[1]!.infectionCards).toHaveLength(1);
    expect(atk.infectionDeck).toHaveLength(39);
  });

  test('IN-005 Drag: the attacked character cannot attack back next turn', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-031#1', hp: 140, maxHp: 140, exploresLeft: 1, hand: [...x.hand, 'in-005#1'] }
        : x)),
    })), ['ch-031#1', 'in-005#1']);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-005#1'] });
    expect(atk.seats[1]!.cannotAttackSeatNextTurn).toBe(0);
  });

  test('IN-003 Bile Vomit: 5 damage plus 5 per other Bile Vomit used', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-031#1', hp: 140, maxHp: 140, exploresLeft: 1, hand: [...x.hand, 'in-003#1', 'in-003#2'] }
        : x)),
    })), ['ch-031#1', 'in-003#1', 'in-003#2']);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-003#1', 'in-003#2'] });
    // 5 + 5 for each card, plus 5 per other Bile Vomit: 5+5 + 5+5 = 20
    expect(atk.seats[1]!.hp).toBe(s.seats[1]!.hp - 20);
  });
  // --- Outbreak characters ---
  test('CH-024 Mark Wilkins L1: +10 damage when using two or more weapons', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-024#1', level: 1, hand: [...x.hand, 'we-009#1', 'we-004#1'], turnAmmo: 20 } : x)),
    })), ['ch-024#1']);
    expect(exploreDamage(s, 0, ['we-009#1', 'we-004#1'])).toBe(10 + 5 + 10); // Handgun + Knife + Mark L1
    expect(exploreDamage(s, 0, ['we-009#1'])).toBe(10);
  });

  test('CH-024 Mark Wilkins L2: +10 damage to Melee weapons', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-024#1', level: 2, hand: [...x.hand, 'we-004#1'], turnAmmo: 0 } : x)),
    })), ['ch-024#1']);
    expect(exploreDamage(s, 0, ['we-004#1'])).toBe(5 + 10); // Combat Knife is a Melee weapon
  });

  test('CH-028 Chris Redfield L1: discard any number for +20 Ammo each', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-028#1', level: 1, hand: [...x.hand, 'we-004#1', 'we-009#1'], turnAmmo: 0 } : x)),
    })), ['ch-028#1']);
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(pr(used).payload?.kind).toBe('discardAnyForAmmo');
    const d1 = applyAction(used, { type: 'chooseOption', seat: 0, promptId: pr(used).id, option: 0 });
    const d2 = applyAction(d1, { type: 'chooseOption', seat: 0, promptId: pr(d1).id, option: 0 });
    const donePrompt = pr(d2);
    const done = applyAction(d2, { type: 'chooseOption', seat: 0, promptId: donePrompt.id, option: donePrompt.options.indexOf('DONE') });
    expect(done.seats[0]!.turnAmmo).toBe(40);
  });

  test('CH-028 Chris Redfield L2: +20 explore damage with over 100 ammo', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-028#1', level: 2, hand: [...x.hand, 'we-009#1'], turnAmmo: 120 } : x)),
    })), ['ch-028#1']);
    expect(exploreDamage(s, 0, ['we-009#1'])).toBe(10 + 20);
    const poor = { ...s, seats: s.seats.map((x, i) => (i === 0 ? { ...x, turnAmmo: 100 } : x)) };
    expect(exploreDamage(poor, 0, ['we-009#1'])).toBe(10);
  });

  test('CH-027 Ada Wong L1: +1 action at turn start when health is 30 or less', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-027#1', hp: 30, level: 1 } : x)),
    })), ['ch-027#1']);
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(next.seats[0]!.actionsLeft).toBe(2);
    const healthy = { ...s, seats: s.seats.map((x, i) => (i === 0 ? { ...x, hp: 31 } : x)) };
    expect(startTurn({ ...healthy, activeSeat: 0 }).seats[0]!.actionsLeft).toBe(1);
  });

  test('CH-030 Hunk L2: +30 base damage at 10 or less health', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, characterInstanceId: 'ch-030#1', level: 2, hp: 10, maxHp: 90, exploresLeft: 1 };
        // Attack targets must be Infected Characters (cross-type ruling)
        if (i === 1) return { ...x, isInfectedCharacter: true as const, characterInstanceId: 'ch-033#2', hp: 140, maxHp: 140 };
        return x;
      }),
      cards: { ...st.cards, 'ch-033#2': { instanceId: 'ch-033#2', cardId: 'ch-033', location: { zone: 'hand' as const, index: 0 } } },
    })), ['ch-030#1']);
    const weaponInHand = s.seats[0]!.hand.find(id => s.cardDefs[s.cards[id]?.cardId ?? '']?.type === 'weapon');
    const atk = applyAction(s, {
      type: 'attack',
      seat: 0,
      targetSeat: 1,
      ...(weaponInHand !== undefined ? { weapons: [weaponInHand] } : {}),
    });
    // Non-Infected attackers still use the selected Weapon; Hunk's +30 is base
    // Damage on top.
    const weaponDamage = weaponInHand !== undefined ? (s.cardDefs[s.cards[weaponInHand]?.cardId ?? '']?.damage ?? 0) : 0;
    expect(s.seats[1]!.hp - atk.seats[1]!.hp).toBe(weaponDamage + 30);
  });
  test('CH-025 Jill Valentine L1: turn start decreases her Infection Level', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, characterInstanceId: 'ch-025#1', level: 1, infectionCards: ['in-001#1', 'in-001#2', 'in-001#3'] }
        : x)),
    })), ['ch-025#1']);
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(next.seats[0]!.infectionCards).toHaveLength(2);
    // the face-up Infection goes to the bottom of the Infection Deck
    expect(next.infectionDeck?.[next.infectionDeck.length - 1]).toBe('in-001#3');
  });

  test('CH-025 Jill Valentine L2: at Infection Level 0 she is immune to infection effects', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-025#1', level: 2, infectionCards: [] } : x)),
    })), ['ch-025#1']);
    const after = applyAction(s, { type: 'endTurn', seat: 0 });
    expect(after.seats[0]!.infectionCards).toHaveLength(0);
    const plain = outbreakState();
    expect(applyAction(plain, { type: 'endTurn', seat: 0 }).seats[0]!.infectionCards).toHaveLength(1);
  });

  test('CH-026 Leon S. Kennedy L1: put a card from hand on top of the inventory', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-026#1', level: 1, hand: [...x.hand, 'we-004#1'] } : x)),
    })), ['ch-026#1']);
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(pr(used).payload?.kind).toBe('leonHandToInventoryTop');
    const p = pr(used);
    const moved = applyAction(used, { type: 'chooseOption', seat: 0, promptId: p.id, option: p.options.indexOf('we-004#1') });
    expect(moved.seats[0]!.hand).not.toContain('we-004#1');
    expect(moved.seats[0]!.inventory[0]).toBe('we-004#1');
  });

  test('CH-026 Leon S. Kennedy L2: discard a card, then move an action card from discard to hand', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, characterInstanceId: 'ch-026#1', level: 2, hand: [...x.hand, 'we-004#1'], discard: ['ac-001#1'] }
        : x)),
    })), ['ch-026#1']);
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 });
    expect(pr(used).payload?.kind).toBe('leonDiscardForAction');
    const p = pr(used);
    const discarded = applyAction(used, { type: 'chooseOption', seat: 0, promptId: p.id, option: p.options.indexOf('we-004#1') });
    expect(pr(discarded).payload?.kind).toBe('leonActionFromDiscard');
    const q = pr(discarded);
    const moved = applyAction(discarded, { type: 'chooseOption', seat: 0, promptId: q.id, option: 0 });
    expect(moved.seats[0]!.hand).toContain('ac-001#1');
    expect(moved.seats[0]!.discard).not.toContain('ac-001#1');
  });

  test('CH-021 Excella Gionne L1: +1 Infection Level for +20 Gold', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-021#1', level: 1 } : x)),
    })), ['ch-021#1']);
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(used.seats[0]!.infectionCards).toHaveLength(1);
    expect(used.seats[0]!.turnGold).toBe(20);
  });

  test('CH-021 Excella Gionne L2: +3 cards at Infection Level 8 or higher', () => {
    const cards8 = ['in-001#1', 'in-001#2', 'in-001#3', 'in-001#4', 'in-001#5', 'in-002#1', 'in-002#2', 'in-002#3'];
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-021#1', level: 2, infectionCards: [...cards8] } : x)),
    })), ['ch-021#1']);
    const before = s.seats[0]!.hand.length;
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(next.seats[0]!.hand.length).toBe(before + 3);
  });

  test('CH-030 Hunk L1: take 10 Damage at turn start for +1 Explore', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-030#1', level: 1, hp: 90 } : x)),
    })), ['ch-030#1']);
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(pr(next).payload?.kind).toBe('turnStartDamageForExplore');
    const p = pr(next);
    const accepted = applyAction(next, { type: 'chooseOption', seat: 0, promptId: p.id, option: 0 });
    expect(accepted.seats[0]!.hp).toBe(80);
    expect(accepted.seats[0]!.exploresLeft).toBe(2);
  });

  test('CH-027 Ada Wong L2: reveal action cards for +1 card each', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-027#1', level: 2, hand: [...x.hand, 'ac-001#1'] } : x)),
    })), ['ch-027#1', 'ac-001#1']);
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(pr(next).payload?.kind).toBe('turnStartRevealActionsForCards');
    const p = pr(next);
    const first = applyAction(next, { type: 'chooseOption', seat: 0, promptId: p.id, option: p.options.indexOf('ac-001#1') });
    const q = pr(first);
    const done = applyAction(first, { type: 'chooseOption', seat: 0, promptId: q.id, option: q.options.indexOf('DONE') });
    expect(done.seats[0]!.hand.length).toBe(s.seats[0]!.hand.length + 1);
  });
  test('CH-022 Kevin Ryman L1: shuffle a Samurai Edge into the inventory', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-022#1', level: 1 } : x)),
    })), ['ch-022#1']);
    const before = s.seats[0]!.inventory.length;
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    expect(used.seats[0]!.inventory.length).toBe(before + 1);
    expect(used.seats[0]!.inventory.some(id => used.cards[id]?.cardId === 'we-027')).toBe(true);
  });

  test('CH-022 Kevin Ryman L2: move a Pistol from the Play Area to the top of the inventory', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, characterInstanceId: 'ch-022#1', level: 2, playArea: [...x.playArea, 'we-009#1'] } : x)),
    })), ['ch-022#1']);
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 });
    expect(pr(used).payload?.kind).toBe('kevinPistolToInventoryTop');
    const p = pr(used);
    const moved = applyAction(used, { type: 'chooseOption', seat: 0, promptId: p.id, option: 0 });
    expect(moved.seats[0]!.playArea).not.toContain('we-009#1');
    expect(moved.seats[0]!.inventory[0]).toBe('we-009#1');
  });
  test('CH-023 David King L1: copy a discarded weapon\'s effect text to another weapon', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, characterInstanceId: 'ch-023#1', level: 1, hand: [...x.hand, 'we-005#1', 'we-004#1', 'we-004#2'], turnAmmo: 0 }
        : x)),
    })), ['ch-023#1', 'we-005#1']);
    const used = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const p = pr(used);
    const discarded = applyAction(used, { type: 'chooseOption', seat: 0, promptId: p.id, option: p.options.indexOf('we-005#1') });
    const q = pr(discarded);
    const copied = applyAction(discarded, { type: 'chooseOption', seat: 0, promptId: q.id, option: q.options.indexOf('we-004#1') });
    expect(copied.seats[0]!.copiedWeaponEffects?.instanceId).toBe('we-004#1');
    // Survival Knife's +5 per other Knife now applies to the Combat Knife,
    // so exploring with two knives deals 5 + 5 + 5.
    expect(exploreDamage(copied, 0, ['we-004#1', 'we-004#2'])).toBe(5 + 5 + 5);
  });

  test('CH-023 David King L2: moving a Knife from the Discard Pile is a CHOICE', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      activeSeat: 0,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, characterInstanceId: 'ch-023#1', level: 2, hand: [...x.hand, 'we-004#1'], turnAmmo: 0, discard: ['we-005#1'], exploresLeft: 1 }
        : x)),
    })), ['ch-023#1', 'we-003#1']);
    // Until the choice is made the Discard-Pile Knife is NOT part of the combat.
    expect(exploreDamage(s, 0, ['we-004#1'])).toBe(5);

    const asked = applyAction(s, { type: 'explore', seat: 0, weapons: ['we-004#1'], exploreCount: 1 });
    const prompt = asked.prompts.find(p => p.payload?.kind === 'davidKnifeChoice');
    expect(prompt).toBeDefined();
    expect(asked.davidKnifeAsk?.seat).toBe(0);
    expect(asked.seats[0]!.discard).toContain('we-005#1');   // not moved yet
    expect(asked.seats[0]!.exploresLeft).toBe(1);           // explore parked

    // Declining: the knife stays in the Discard Pile and the explore resolves.
    const declined = applyAction(asked, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.indexOf('Decline') });
    expect(declined.seats[0]!.discard).toContain('we-005#1');
    expect(declined.seats[0]!.playArea).not.toContain('we-005#1');
    expect(declined.seats[0]!.exploresLeft).toBe(0);
    expect(declined.prompts.some(p => p.payload?.kind === 'davidKnifeChoice')).toBe(false);

    // Accepting: the picked Knife moves Discard -> Play Area and the SAME explore
    // resolves with it (Combat Knife 5 + Survival Knife 10 + its +5 per other Knife).
    const accepted = applyAction(asked, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.indexOf('we-005#1') });
    expect(accepted.seats[0]!.playArea).toContain('we-005#1');
    expect(accepted.seats[0]!.discard).not.toContain('we-005#1');
    expect(accepted.davidKnifeAsk).toBeUndefined();
    expect(accepted.seats[0]!.exploresLeft).toBe(0);
    // The window is not offered twice for the same explore.
    expect(accepted.prompts.some(p => p.payload?.kind === 'davidKnifeChoice')).toBe(false);

    // Without a Knife in the explore, the Discard Pile is untouched.
    expect(exploreDamage(s, 0, ['we-003#1'])).toBe(5 + 5);
  });
  test('CH-029 Rebecca Chambers L1: discard cards at turn start to lower her Infection Level', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, characterInstanceId: 'ch-029#1', level: 1, infectionCards: ['in-001#1', 'in-001#2', 'in-001#3'] }
        : x)),
    })), ['ch-029#1']);
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(pr(next).payload?.kind).toBe('rebeccaDiscardForInfection');
    const handBefore = next.seats[0]!.hand.length;
    const first = next.seats[0]!.hand[0]!;
    const a = applyAction(next, { type: 'chooseOption', seat: 0, promptId: pr(next).id, option: pr(next).options.indexOf(first) });
    const p2 = pr(a);
    const second = a.seats[0]!.hand[0]!;
    const b = applyAction(a, { type: 'chooseOption', seat: 0, promptId: p2.id, option: p2.options.indexOf(second) });
    const p3 = pr(b);
    const done = applyAction(b, { type: 'chooseOption', seat: 0, promptId: p3.id, option: p3.options.indexOf('DONE') });
    expect(done.seats[0]!.infectionCards).toHaveLength(1);
    expect(done.seats[0]!.hand).toHaveLength(handBefore - 2);
  });

  test('CH-029 Rebecca Chambers L2: another character\'s Infection Level drop gives her +1 card', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, characterInstanceId: 'ch-025#1', level: 1, infectionCards: ['in-001#1'] };
        return { ...x, characterInstanceId: 'ch-029#1', level: 2 };
      }),
    })), ['ch-025#1', 'ch-029#1']);
    const before = s.seats[1]!.hand.length;
    const next = startTurn({ ...s, activeSeat: 0 });
    expect(next.seats[0]!.infectionCards).toHaveLength(0);
    expect(next.seats[1]!.hand.length).toBe(before + 1);
  });

  test('CH-029 Rebecca Chambers L2: her own Infection Level drop does not draw', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, characterInstanceId: 'ch-029#1', level: 2, infectionCards: ['in-001#1', 'in-001#2'] }
        : x)),
    })), ['ch-029#1']);
    const next = startTurn({ ...s, activeSeat: 0 });
    const before = next.seats[0]!.hand.length;
    const p = pr(next);
    const first = next.seats[0]!.hand[0]!;
    const a = applyAction(next, { type: 'chooseOption', seat: 0, promptId: p.id, option: p.options.indexOf(first) });
    const p2 = pr(a);
    const done = applyAction(a, { type: 'chooseOption', seat: 0, promptId: p2.id, option: p2.options.indexOf('DONE') });
    expect(done.seats[0]!.infectionCards).toHaveLength(1);
    expect(done.seats[0]!.hand.length).toBe(before - 1);
  });
  test('the game ends when Tyrant T-002 is defeated', () => {
    const s = outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0 ? { ...x, attached: ['ma-041#1'], decorations: 8 } : x)),
    }));
    // ma-041#1 is registered in the mansion deck at setup; attach it as a trophy.
    expect(checkWin(s).gameOver).toBe(true);
    expect(checkWin(s).endReason).toBe('scenarioInfectedDefeated');
  });
});

describe('Outbreak infected player Characters are killed permanently at 0 Health', () => {
  /**
   * RE3 rulebook (Infected Characters): "If an Infected Character dies, that
   * Infected Character's Player is now out of the game." Unlike a normal
   * Character, an Infected Character is never turned face down and never
   * revives — Health 0 kills it for good.
   */
  function lethalAttack(over: (s: GameState) => GameState = s => s): GameState {
    return withCards(outbreakState(over), [
      'we-009#1', 'ch-033#1', 'in-001#z1', 'in-002#z2', 'in-004#1', 'ma-001#t1', 'ma-006#t2',
    ]);
  }

  test('a lethal Attack leaves the Infected Character dead, not downed', () => {
    const s = lethalAttack(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, exploresLeft: 1 };
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#1', hp: 10, maxHp: 140, hand: ['in-001#z1'] };
      }),
    }));
    const attackerBefore = s.seats[0]!.hp;
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    const target = after.seats[1]!;
    expect(target.hp).toBe(0);
    expect(target.dead).toBe(true);
    expect(target.downed).toBe(false);
    // A killed Infected does not strike back (it only counters when it survives).
    expect(after.seats[0]!.hp).toBe(attackerBefore);
  });

  test('the dead Infected seat never revives and keeps its own cards', () => {
    const s = lethalAttack(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, exploresLeft: 1 };
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#1', hp: 10, maxHp: 140, hand: ['in-001#z1'], discard: ['in-002#z2'] };
      }),
    }));
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    // Play out the attacker's end of turn: the turn cycle must skip the dead
    // seat instead of handing it a revive turn.
    const ended = applyAction(after, { type: 'endTurn', seat: 0 });
    const target = ended.seats[1]!;
    expect(target.dead).toBe(true);
    expect(target.downed).toBe(false);
    expect(target.maxHp).toBe(140); // no -20 revive penalty
    // Permanently Defeated keeps its cards in front of the player.
    expect(target.hand).toContain('in-001#z1');
    expect(target.discard).toContain('in-002#z2');
  });

  test('the killer takes the victim\'s highest-Decoration trophy without double counting', () => {
    const s = lethalAttack(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) {
          return { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, exploresLeft: 1, decorations: 0, attached: [] };
        }
        return {
          ...x,
          isInfectedCharacter: true,
          characterInstanceId: 'ch-033#1',
          hp: 10,
          maxHp: 140,
          // 1★ Majini + 3★ Licker, already banked into the victim's total.
          attached: ['ma-001#t1', 'ma-006#t2'],
          decorations: 4,
        };
      }),
    }));
    const beforeTotal = s.seats.reduce((sum, x) => sum + x.decorations, 0);
    const after = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    const killer = after.seats[0]!;
    const victim = after.seats[1]!;
    // Highest value (Licker, 3★) moves; the 1★ stays with the dead Character.
    expect(victim.attached).not.toContain('ma-006#t2');
    expect(victim.attached).toContain('ma-001#t1');
    expect(killer.attached).toContain('ma-006#t2');
    // The value MOVES off the victim onto the killer — the table total is
    // unchanged, so the trophy is never counted twice.
    expect(killer.decorations).toBe(3);
    expect(victim.decorations).toBe(1);
    expect(after.seats.reduce((sum, x) => sum + x.decorations, 0)).toBe(beforeTotal);
  });

  test('Slough Armor declining a lethal hit still kills the Infected Character permanently', () => {
    const s = lethalAttack(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) {
          return { ...x, hand: [...x.hand, 'we-009#1'], turnAmmo: 20, exploresLeft: 1, decorations: 0, attached: [] };
        }
        return {
          ...x,
          isInfectedCharacter: true,
          characterInstanceId: 'ch-033#1',
          hp: 10,
          maxHp: 140,
          hand: ['in-004#1'],
          attached: ['ma-001#t1', 'ma-006#t2'],
          decorations: 4,
        };
      }),
    }));
    const attacked = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weaponInstanceId: 'we-009#1' });
    // The choice holds the target at its pre-attack Health while it is open.
    expect(attacked.seats[1]!.hp).toBe(10);
    expect(attacked.seats[1]!.downed).toBe(false);
    const prompt = attacked.prompts.find(p => p.payload?.kind === 'sloughArmor');
    expect(prompt).toBeDefined();
    const resolved = applyAction(attacked, {
      type: 'chooseOption',
      seat: 1,
      promptId: prompt!.id,
      option: prompt!.options.indexOf('Decline'),
    });
    const target = resolved.seats[1]!;
    expect(target.hp).toBe(0);
    expect(target.dead).toBe(true);
    expect(target.downed).toBe(false);
    // The held-window resolver carries the killer seat, so the trophy transfer
    // happens there too.
    expect(resolved.seats[0]!.attached).toContain('ma-006#t2');
    expect(resolved.seats[0]!.decorations).toBe(3);
    expect(target.decorations).toBe(1);
  });
});

describe('Outbreak attacks resolve exactly like an explore', () => {
  test('a multi-Weapon attack pays the combined Ammo and sums the damage', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) return { ...x, hand: ['we-009#1', 'we-004#1'], turnAmmo: 20, exploresLeft: 1 };
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#1', hp: 140, maxHp: 140 };
      }),
    })), ['we-009#1', 'we-004#1', 'ch-033#1']);
    const v = validateAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#1', 'we-004#1'] });
    expect(v.ok).toBe(true);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#1', 'we-004#1'] });
    // Handgun 10 + Combat Knife 5, Handgun's 20 Ammo paid once.
    expect(s.seats[1]!.hp - atk.seats[1]!.hp).toBe(15);
    expect(atk.seats[0]!.turnAmmo).toBe(0);
    expect(atk.seats[0]!.exploresLeft).toBe(0);
    // Used Weapons move to the Play Area (like an explore), not the discard.
    expect(atk.seats[0]!.hand).not.toContain('we-009#1');
    expect(atk.seats[0]!.hand).not.toContain('we-004#1');
    expect(atk.seats[0]!.playArea).toEqual(expect.arrayContaining(['we-009#1', 'we-004#1']));
    expect(atk.seats[0]!.discard).not.toContain('we-009#1');
  });

  test('the Ammo check uses the character\'s discounts (Leon L1 Pistols -10)', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) {
          return {
            ...x,
            characterInstanceId: 'ch-002#1',
            level: 1 as const,
            hand: ['we-009#1'],
            turnAmmo: 10,
            exploresLeft: 1,
          };
        }
        return { ...x, isInfectedCharacter: true, characterInstanceId: 'ch-033#1', hp: 140, maxHp: 140 };
      }),
    })), ['ch-002#1', 'we-009#1', 'ch-033#1']);
    expect(validateAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#1'] }).ok).toBe(true);
    // 9 Ammo cannot pay Leon's discounted 10.
    const poor = { ...s, seats: s.seats.map((x, i) => (i === 0 ? { ...x, turnAmmo: 9 } : x)) };
    expect(validateAction(poor, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#1'] }).ok).toBe(false);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, weapons: ['we-009#1'] });
    expect(atk.seats[0]!.turnAmmo).toBe(0);
    expect(s.seats[1]!.hp - atk.seats[1]!.hp).toBe(10);
  });

  test('an Infected attacker plays ALL selected Infection cards at once', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => {
        if (i === 0) {
          return {
            ...x,
            isInfectedCharacter: true as const,
            characterInstanceId: 'ch-033#1',
            hp: 100,
            maxHp: 140,
            exploresLeft: 1,
            hand: ['in-001#1', 'in-006#1'],
          };
        }
        return { ...x, hp: 60, maxHp: 100 };
      }),
    })), ['ch-033#1', 'in-001#1', 'in-006#1']);
    const v = validateAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-001#1', 'in-006#1'] });
    expect(v.ok).toBe(true);
    const atk = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-001#1', 'in-006#1'] });
    // Zombie C base 10 + Claw 10 + Devour 5.
    expect(s.seats[1]!.hp - atk.seats[1]!.hp).toBe(25);
    expect(atk.seats[0]!.hand).toEqual([]);
    expect(atk.seats[0]!.discard).toEqual(expect.arrayContaining(['in-001#1', 'in-006#1']));
    // Both card effects resolved: Claw caps the victim's next-turn Actions and
    // Devour heals the Infected attacker.
    expect(atk.seats[1]!.actionsCapNextTurn).toBe(1);
    expect(atk.seats[0]!.hp).toBe(120);
  });

  test('the bot offers one attack holding every eligible Infection card', () => {
    const s = withCards(outbreakState(st => ({
      ...st,
      seats: st.seats.map((x, i) => (i === 0
        ? { ...x, isInfectedCharacter: true as const, characterInstanceId: 'ch-033#1', hp: 140, maxHp: 140, exploresLeft: 1, hand: ['in-001#1', 'in-006#1'] }
        : x)),
    })), ['ch-033#1', 'in-001#1', 'in-006#1']);
    const attacks = enumerateLegalActions(s, 0).filter(
      (a): a is Extract<Action, { type: 'attack' }> => a.type === 'attack' && a.targetSeat === 1,
    );
    const combined = attacks.find(a => (a.infectionCardIds?.length ?? 0) === 2);
    expect(combined).toBeDefined();
  });
});

describe('Outbreak Infected Characters (Zombie A/B/C)', () => {
  /** Three-seat Outbreak game with `seat` reanimated as the given zombie. */
  function zombieState(cardId: string, seat: number, over?: (s: GameState) => GameState): GameState {
    const base = setup(
      {
        seed: 7,
        players: [
          { name: 'A', controller: 'human' },
          { name: 'B', controller: 'human' },
          { name: 'C', controller: 'human' },
        ],
        scenario: 'outbreak',
      },
      ALL_CARDS,
      OUTBREAK_PILES,
      OUTBREAK_MANSION,
    );
    const instanceId = `${cardId}#z`;
    const withZombie: GameState = {
      ...base,
      cards: { ...base.cards, [instanceId]: { instanceId, cardId, location: { zone: 'hand', index: 0 } } },
      seats: base.seats.map((p, i) => (i === seat
        ? { ...p, characterInstanceId: instanceId, isInfectedCharacter: true, hp: 140, maxHp: 140, level: 2 as const }
        : p)),
    };
    return over ? over(withZombie) : withZombie;
  }

  /** Register instance ids AND put them in `seat`'s hand. */
  function withHand(s: GameState, seat: number, ids: readonly string[]): GameState {
    const cards = { ...s.cards };
    ids.forEach((id, i) => {
      const cardId = id.split('#')[0]!;
      cards[id] = { instanceId: id, cardId, location: { zone: 'hand', index: i } };
    });
    return {
      ...s,
      cards,
      seats: s.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, ...ids] } : p)),
    };
  }

  test('Zombie A: attacking deals 10 damage to other non-infected characters', () => {
    const s = zombieState('ch-031', 0);
    const before = s.seats.map(x => x.hp);
    const next = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1 });
    // Zombie A's own base damage is 0, so the target is untouched...
    expect(next.seats[1]?.hp).toBe(before[1]);
    // ...but the third character (not being attacked) takes the AoE.
    expect(next.seats[2]?.hp).toBe(before[2]! - 10);
    expect(next.seats[0]?.hp).toBe(before[0]);
  });

  test('Zombie B: may trash an infection card to raise the affected character\'s level by 1 more', () => {
    let s = zombieState('ch-032', 0, st => withHand(st, 0, ['in-007#1', 'in-001#1']));
    s = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-007#1'] });
    const prompt = s.prompts.find(p => p.payload?.kind === 'zombieBInfectionIncrease');
    expect(prompt).toBeDefined();
    const before = s.seats[1]?.infectionCards?.length ?? 0;
    expect(before).toBe(1);
    s = applyAction(s, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    expect(s.seats[1]?.infectionCards?.length).toBe(before + 1);
    expect(s.seats[0]?.hand).not.toContain('in-001#1');
    expect(s.seats[0]?.discard).toContain('in-001#1');
  });

  test('Zombie B: declining leaves the level unchanged', () => {
    let s = zombieState('ch-032', 0, st => withHand(st, 0, ['in-007#1', 'in-001#1']));
    s = applyAction(s, { type: 'attack', seat: 0, targetSeat: 1, infectionCardIds: ['in-007#1'] });
    const prompt = s.prompts.find(p => p.payload?.kind === 'zombieBInfectionIncrease');
    const before = s.seats[1]?.infectionCards?.length ?? 0;
    s = applyAction(s, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.length - 1 });
    expect(s.seats[1]?.infectionCards?.length).toBe(before);
  });

  test('Zombie C: turn-start swap moves a hand infection to the deck bottom and draws the top', () => {
    const s = zombieState('ch-033', 0, st => withHand(st, 0, ['in-002#1']));
    const top = s.infectionDeck?.[0];
    expect(top).toBeDefined();
    const started = startTurn(s);
    const prompt = started.prompts.find(p => p.payload?.kind === 'zombieCTurnStartInfectionSwap');
    expect(prompt).toBeDefined();
    const resolved = applyAction(started, { type: 'chooseOption', seat: 0, promptId: prompt!.id, option: 0 });
    expect(resolved.seats[0]?.hand).toContain(top as string);
    expect(resolved.seats[0]?.hand).not.toContain('in-002#1');
    const deck = resolved.infectionDeck ?? [];
    expect(deck[deck.length - 1]).toBe('in-002#1');
  });
});
