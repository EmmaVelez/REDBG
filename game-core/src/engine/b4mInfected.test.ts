import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { applyB4mRevealEffects } from './b4mInfected';
import { resolveExplore, resolveMultiExplore } from './explore';
import type { ExploreWeapon } from './explore';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { BACK_FOR_MORE_CARDS } from '../data/backForMore';
import { applyMercenariesNotDefeatedEffects } from './mercenaries';
import type { CardDef, GameState, InfectedEffect } from '../types';

/**
 * Back For More Infected effects:
 *
 * - Tag resistance / weakness: "takes -10 Damage from 'Melee' Weapons",
 *   "+10 Damage from 'Knife' Weapons".
 * - On-Reveal area damage: "deals 10 Damage to all Characters" (MA-038CM/041/
 *   045), wired into both the single- and multi-Explore reducers.
 *
 * The "when not Defeated" board clauses (gain Ammo, move piles, pass cards)
 * stay text-only approximations — see docs/rules/BACK-FOR-MORE-ENGINE-SPEC.md.
 */

function card(id: string): CardDef {
  const def = BACK_FOR_MORE_CARDS.find(c => c.id === id);
  if (def === undefined) throw new Error(`missing ${id}`);
  return def as CardDef;
}

const melee: ExploreWeapon = { damage: 25, ammoReq: 0, tags: ['melee'] };
const knife: ExploreWeapon = { damage: 25, ammoReq: 0, tags: ['knife'] };
const none: ExploreWeapon = { damage: 25, ammoReq: 0, tags: [] };

function withEffects(id: string, effects: readonly InfectedEffect[]): CardDef {
  return { ...card(id), infectedEffects: effects };
}

describe('Back For More — Infected tag modifiers', () => {
  test('a Melee-resistant Infected survives a Melee hit but not an equal Knife hit', () => {
    const javo = card('b4m-ma-015'); // 20 HP, -10 Damage from Melee
    const meleeHit = resolveExplore({ weapons: [melee], ammo: 0, bonusDamage: 0, revealed: javo });
    const knifeHit = resolveExplore({ weapons: [knife], ammo: 0, bonusDamage: 0, revealed: javo });
    expect(meleeHit.kind).toBe('notDefeated');
    expect(knifeHit.kind).toBe('defeated');
  });

  test('"Knife and Melee" applies the reduction once, not once per matched tag', () => {
    // MA-023JM: -5 from Knife and Melee. A weapon tagged both must only lose 5.
    const rask = withEffects('b4m-ma-023jm', [
      { kind: 'damageReductionFromTag', tag: 'knife', amount: 5 },
      { kind: 'damageReductionFromTag', tag: 'melee', amount: 5 },
    ]);
    const both: ExploreWeapon = { damage: 30, ammoReq: 0, tags: ['knife', 'melee'] };
    const out = resolveExplore({ weapons: [both], ammo: 0, bonusDamage: 0, revealed: rask });
    expect(out.kind).toBe('defeated');
    if (out.kind === 'defeated') expect(out.damage).toBe(25);
  });

  test('a Melee-weak Infected takes +10 from Melee (MA-050)', () => {
    const weak = card('b4m-ma-050'); // 100 HP, +10 Damage from Melee
    const hit: ExploreWeapon = { damage: 95, ammoReq: 0, tags: ['melee'] };
    const plain: ExploreWeapon = { damage: 95, ammoReq: 0, tags: [] };
    const out = resolveExplore({ weapons: [hit], ammo: 0, bonusDamage: 0, revealed: weak });
    const without = resolveExplore({ weapons: [plain], ammo: 0, bonusDamage: 0, revealed: weak });
    expect(out.kind).toBe('defeated');
    if (out.kind === 'defeated') expect(out.damage).toBe(105);
    expect(without.kind).toBe('notDefeated');
  });

  test('"cannot take Damage from Knife/Melee" (MA-036CM) is never defeated by them', () => {
    const mesec = card('b4m-ma-036cm');
    const meleeOut = resolveExplore({ weapons: [melee], ammo: 0, bonusDamage: 0, revealed: mesec });
    const knifeOut = resolveExplore({ weapons: [knife], ammo: 0, bonusDamage: 0, revealed: mesec });
    expect(meleeOut.kind).toBe('notDefeated');
    expect(knifeOut.kind).toBe('notDefeated');
  });

  test('multi-Explore applies the resistance to the pooled Damage', () => {
    const javo = card('b4m-ma-015');
    const resistant = resolveMultiExplore({
      damage: 25,
      revealed: [{ cardId: javo.id, hp: javo.hp ?? 0, attack: 0, infectedEffects: javo.infectedEffects }],
      weapons: [melee],
    });
    const plain = resolveMultiExplore({
      damage: 25,
      revealed: [{ cardId: javo.id, hp: javo.hp ?? 0, attack: 0, infectedEffects: javo.infectedEffects }],
      weapons: [none],
    });
    expect(resistant.defeated).toBe(false);
    expect(plain.defeated).toBe(true);
  });
});

function makeGame(id: ScenarioId): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 9,
      players: [
        { name: 'P1', controller: 'bot' as const, characterCardId: 'b4m-ch-001' },
        { name: 'P2', controller: 'bot' as const, characterCardId: 'b4m-ch-013' },
      ],
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

function putOnTop(state: GameState, cardId: string): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#inf${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } },
      },
      mansionDeck: [id, ...state.mansionDeck],
    },
  };
}

function withExplores(state: GameState, seat: number, count: number): GameState {
  return { ...state, seats: state.seats.map(s => (s.seat === seat ? { ...s, exploresLeft: count } : s)) };
}

/** Register a card instance and put it in one of a seat's zones. */
function giveCard(
  state: GameState,
  seat: number,
  cardId: string,
  zone: 'hand' | 'discard',
): { state: GameState; id: string } {
  seq += 1;
  const id = `${cardId}#g${seq}`;
  return {
    id,
    state: {
      ...state,
      cards: {
        ...state.cards,
        [id]: { instanceId: id, cardId, location: { zone, index: 0, seat } },
      },
      seats: state.seats.map(s => (s.seat === seat
        ? { ...s, [zone]: [...(s[zone] as readonly string[]), id] }
        : s)),
    },
  };
}

function withAttached(state: GameState, seat: number, cardIds: readonly string[]): GameState {
  let next = state;
  const ids: string[] = [];
  for (const cardId of cardIds) {
    seq += 1;
    const id = `${cardId}#a${seq}`;
    ids.push(id);
    next = {
      ...next,
      cards: {
        ...next.cards,
        [id]: { instanceId: id, cardId, location: { zone: 'attached', index: 0, seat } },
      },
    };
  }
  return {
    ...next,
    seats: next.seats.map(s => (s.seat === seat
      ? { ...s, attached: [...s.attached, ...ids] }
      : s)),
  };
}

describe('Back For More — on-Reveal area damage', () => {
  test('single Explore: MA-045 deals 10 to every Character', () => {
    let s = makeGame('b4mChris1');
    // Enough Damage to Defeat the 60 HP Ustanak, so only the reveal effect hurts.
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    const hpBefore = s.seats.map(x => x.hp);
    const top = putOnTop(s, 'b4m-ma-045');
    s = top.state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats.map(x => x.hp)).toEqual(hpBefore.map(h => h - 10));
  });

  test('multi Explore: two MA-045 stack to 20 to every Character', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = withExplores(s, 0, 5);
    const hpBefore = s.seats.map(x => x.hp);
    s = putOnTop(s, 'b4m-ma-045').state;
    s = putOnTop(s, 'b4m-ma-045').state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });

    expect(out.seats.map(x => x.hp)).toEqual(hpBefore.map(h => h - 20));
  });

  test('MA-047 hits the Character with the most Decorations', () => {
    let s = makeGame('b4mChris1');
    s = {
      ...s,
      seats: s.seats.map(x => (x.seat === 0
        ? { ...x, weaponDamageBonusThisTurn: 200 }
        : { ...x, decorations: 5 })),
    };
    const hpBefore = s.seats.map(x => x.hp);
    s = putOnTop(s, 'b4m-ma-047').state;

    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats[0]?.hp).toBe(hpBefore[0]);
    expect(out.seats[1]?.hp).toBe((hpBefore[1] ?? 0) - 20);
  });

  test('MA-049 not Defeated: each non-Exploring Character takes 20', () => {
    let s = makeGame('b4mChris1');
    const hpBefore = s.seats.map(x => x.hp);
    s = putOnTop(s, 'b4m-ma-049').state;

    // No weapons: 0 Damage against 80 Health, so the Infected survives.
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    expect(out.seats[1]?.hp).toBe((hpBefore[1] ?? 0) - 20);
    // The explorer still takes the printed Attack for the failed battle.
    expect(out.seats[0]?.hp).toBe((hpBefore[0] ?? 0) - 60);
  });
});

describe('Back For More — attached-name scaling and seat clauses', () => {
  test('MA-016 gets +5/+5 per attached "J\'avo Mutation"', () => {
    const names = ["N.U. Noga-Oklop (J'avo Mutation)", "N.U. Ruka-Srp (J'avo Mutation)"];
    const withJavo = resolveExplore({
      weapons: [{ damage: 20, ammoReq: 0, tags: [] }],
      ammo: 0,
      bonusDamage: 0,
      revealed: card('b4m-ma-016'),
      attachedInfectedNames: names,
    });
    const without = resolveExplore({
      weapons: [{ damage: 20, ammoReq: 0, tags: [] }],
      ammo: 0,
      bonusDamage: 0,
      revealed: card('b4m-ma-016'),
    });
    // Printed 15 HP; two J'avo add +10, so a 20-Damage hit no longer defeats it.
    expect(without.kind).toBe('defeated');
    expect(withJavo.kind).toBe('notDefeated');
  });

  test('MA-070 counts every two Zombies', () => {
    const three = ['C-Virus Zombie', 'C-Virus Zombie Dog', 'C-Virus Zombie (Exhumed)'];
    const one = ['C-Virus Zombie'];
    const hit = (names: readonly string[]) => resolveExplore({
      weapons: [{ damage: 30, ammoReq: 0, tags: [] }],
      ammo: 0,
      bonusDamage: 0,
      revealed: card('b4m-ma-070'),
      attachedInfectedNames: names,
    });
    // Printed 30 HP; three Zombies = one group of two → 35 HP.
    expect(hit(one).kind).toBe('defeated');
    expect(hit(three).kind).toBe('notDefeated');
  });

  test('MA-041 deals 20 to everyone when its explorer goes first', () => {
    const s = makeGame('b4mChris1');
    const hpBefore = s.seats.map(x => x.hp);
    const out = applyB4mRevealEffects(s, 0, card('b4m-ma-041'));
    expect(out.selfDamage).toBe(20);
    expect(out.state.seats[1]?.hp).toBe((hpBefore[1] ?? 0) - 20);
  });

  test('MA-041 deals only 10 when its explorer does not go first', () => {
    const s = makeGame('b4mChris1');
    const hpBefore = s.seats.map(x => x.hp);
    const out = applyB4mRevealEffects(s, 1, card('b4m-ma-041'));
    expect(out.selfDamage).toBe(10);
    expect(out.state.seats[0]?.hp).toBe((hpBefore[0] ?? 0) - 10);
  });

  test('MA-042 gets +10 Damage when its explorer goes last', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, activeSeat: 1 };
    s = withExplores(s, 1, 2);
    s = putOnTop(s, 'b4m-ma-042').state;
    const hpBefore = s.seats[1]?.hp ?? 0;
    const out = applyAction(s, { type: 'explore', seat: 1, weapons: [], exploreCount: 1 });
    // Printed Attack 20 + 10 (last seat) = 30 to the explorer.
    expect(out.seats[1]?.hp).toBe(hpBefore - 30);
  });

  test('MA-019 arms the next Player\'s Action-card lock', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = putOnTop(s, 'b4m-ma-019').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.seats[1]?.b4mNoActionCardsNextTurn).toBe(true);
  });

  test('the Action-card lock rejects an Action play during that turn', () => {
    let s = makeGame('b4mChris1');
    const g = giveCard(s, 0, 'b4m-ac-001', 'hand');
    s = { ...g.state, seats: g.state.seats.map(x => (x.seat === 0 ? { ...x, b4mNoActionCardsThisTurn: true } : x)) };
    const verdict = validateAction(s, { type: 'playActionCard', seat: 0, instanceId: g.id });
    expect(verdict.ok).toBe(false);
  });

  test('MA-066 gives every Player a Knife Weapon', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = putOnTop(s, 'b4m-ma-066').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    for (const seat of [0, 1]) {
      const hasKnife = (out.seats[seat]?.discard ?? []).some(id =>
        out.cardDefs[out.cards[id]?.cardId ?? '']?.id === 'b4m-we-001');
      expect(hasKnife).toBe(true);
    }
  });

  test('MA-071 gives every Player the cheapest Weapon', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = putOnTop(s, 'b4m-ma-071').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    // Every living seat gained exactly one Weapon.
    for (const seat of [0, 1]) {
      const gainedWeapons = (out.seats[seat]?.discard ?? []).filter(id =>
        out.cardDefs[out.cards[id]?.cardId ?? '']?.type === 'weapon');
      expect(gainedWeapons.length).toBeGreaterThanOrEqual(1);
    }
  });

  test('MA-020 removes the top card of a random Weapon pile from the game', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = putOnTop(s, 'b4m-ma-020').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const removedWeapon = out.removed.some(id =>
      out.cardDefs[out.cards[id]?.cardId ?? '']?.type === 'weapon');
    expect(removedWeapon).toBe(true);
  });

  test('MA-055 not Defeated grants a Knife Weapon', () => {
    let s = makeGame('b4mChris1');
    s = putOnTop(s, 'b4m-ma-055').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const hasKnife = (out.seats[0]?.discard ?? []).some(id =>
      out.cardDefs[out.cards[id]?.cardId ?? '']?.id === 'b4m-we-001');
    expect(hasKnife).toBe(true);
  });

  test('MA-058 asks each Player to pass a card to their right', () => {
    let s = makeGame('b4mChris1');
    const hand0 = giveCard(s, 0, 'b4m-ac-001', 'hand');
    s = hand0.state;
    const hand1 = giveCard(s, 1, 'b4m-ac-002', 'hand');
    s = hand1.state;
    s = putOnTop(s, 'b4m-ma-058').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const pass = out.prompts.find(p => p.payload?.kind === 'ma086PassCard' && p.seat === 0);
    expect(pass).toBeDefined();
    // Two seats: seat 0's right-hand neighbour is seat 1.
    expect(pass?.payload?.targetSeat).toBe('1');
  });

  test('MA-036CM is Defeated outright when Exploring with an Explosive Weapon', () => {
    let s = makeGame('b4mJake1');
    const placed = putOnTop(s, 'b4m-ma-036cm');
    s = placed.state;
    // Hand Grenades deal 25, less than Mesec's 35 Health, so only the printed
    // "Defeat this Infected" shortcut can win this battle.
    const grenade = giveCard(s, 0, 'b4m-we-022', 'hand');
    s = withExplores(grenade.state, 0, 1);
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [grenade.id], exploreCount: 1 });
    expect(out.seats[0]?.attached).toContain(placed.id);
    expect(out.removed).not.toContain(placed.id);
  });

  test('MA-048 locks a random Player out of Weapon cards next turn', () => {
    let s = makeGame('b4mJake2');
    s = putOnTop(s, 'b4m-ma-048').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const locked = out.seats.filter(x => x.b4mNoWeaponCardsNextTurn === true);
    expect(locked).toHaveLength(1);
    // No ASSIST cards in hand: nothing to prevent it.
    expect(out.prompts.some(p => p.payload?.kind === 'b4mUstanakCage')).toBe(false);
  });

  test('MA-048 trashing an ASSIST card cancels the Weapon lock', () => {
    let s = makeGame('b4mJake2');
    const assist = giveCard(s, 0, 'b4m-ac-003', 'hand');
    s = assist.state;
    s = putOnTop(s, 'b4m-ma-048').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const prompt = out.prompts.find(p => p.payload?.kind === 'b4mUstanakCage');
    expect(prompt).toBeDefined();
    const cleared = applyAction(out, {
      type: 'chooseOption',
      seat: prompt!.seat,
      promptId: prompt!.id,
      option: prompt!.options.indexOf(assist.id),
    });
    expect(cleared.seats.filter(x => x.b4mNoWeaponCardsNextTurn === true)).toHaveLength(0);
    expect(cleared.removed).not.toContain(assist.id);
    expect(Object.values(cleared.marketPiles).some(p => p.cards.includes(assist.id))).toBe(true);
  });

  test('MA-048 blocks Weapon-card plays and Weapon use on the locked turn', () => {
    let s = makeGame('b4mJake2');
    const weapon = giveCard(s, 0, 'b4m-we-003', 'hand');
    s = weapon.state;
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, b4mNoWeaponCardsThisTurn: true } : x)) };
    const check = validateAction(s, { type: 'playWeapon', seat: 0, instanceId: weapon.id });
    expect(check.ok).toBe(false);
    const explore = validateAction(s, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    expect(explore.ok).toBe(false);
    // An unarmed Explore is still legal.
    const unarmed = validateAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(unarmed.ok).toBe(true);
  });

  test('MA-082 removes attached Carla Spores and shuffles them into the Mansion', () => {
    let s = makeGame('b4mAda3');
    const spores = withAttached(s, 1, ['b4m-ma-081', 'b4m-ma-081']);
    s = withAttached(spores, 0, ['b4m-ma-081']);
    s = putOnTop(s, 'b4m-ma-082').state;
    const sporeIds = s.seats[1]?.attached ?? [];
    const explorerSporeIds = s.seats[0]?.attached ?? [];
    expect(sporeIds).toHaveLength(2);
    expect(explorerSporeIds).toHaveLength(1);
    // Damage the boss so it is Defeated (220 HP needs a lot).
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 400 } : x)) };
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    // No Carla Spore remains attached to either Player.
    expect(out.seats[1]?.attached.filter(id => sporeIds.includes(id))).toHaveLength(0);
    expect(out.seats[0]?.attached.filter(id => explorerSporeIds.includes(id))).toHaveLength(0);
    // They all rejoined the Mansion deck.
    expect([...sporeIds, ...explorerSporeIds].every(id => out.mansionDeck.includes(id))).toBe(true);
  });

  test('MA-025JM deals 30 to the explorer at 80+ Damage', () => {
    let s = makeGame('b4mJake2');
    s = putOnTop(s, 'b4m-ma-025jm').state;
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 80 } : x)) };
    const hpBefore = s.seats[0]?.hp ?? 0;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect((out.seats[0]?.hp ?? 0)).toBe(hpBefore - 30);
  });

  test('MA-025JM at 20-75 Damage grants +1 Explore and +30 Damage', () => {
    let s = makeGame('b4mJake2');
    s = putOnTop(s, 'b4m-ma-025jm').state;
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 50 } : x)) };
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    // Explore spent is refunded, and the +30 sticks for the next Explore.
    expect(out.seats[0]?.weaponDamageBonusThisTurn).toBe(80);
  });

  test('MA-006 arms a random turn order for the next Round on reveal', () => {
    let s = makeGame('b4mJake2');
    s = withExplores(s, 0, 1);
    s = putOnTop(s, 'b4m-ma-006').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(out.b4mRandomTurnNextRound).toBe(true);
  });

  test('MA-050 removes the top 3 Mansion cards when it is not Defeated', () => {
    let s = makeGame('b4mJake2');
    s = withExplores(s, 0, 1);
    s = putOnTop(s, 'b4m-ma-050').state;
    // putOnTop puts Ustanak (Melee) on top; the next three are the cards the
    // printed clause removes.
    const removedTop = s.mansionDeck.slice(1, 4);
    expect(removedTop).toHaveLength(3);
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(removedTop.every(id => out.removed.includes(id))).toBe(true);
    expect(removedTop.every(id => !out.mansionDeck.includes(id))).toBe(true);
  });

  test('MA-037CM lets a human pick which used Weapon drops to 0', () => {
    let s = makeGame('b4mJake2');
    // The test harness seats bots; make the explorer human so the choice prompts.
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, controller: 'human' as const } : x)) };
    s = withExplores(s, 0, 1);
    const napad = putOnTop(s, 'b4m-ma-037cm');
    s = napad.state;
    const magnum = giveCard(s, 0, 'b4m-we-020', 'hand');
    s = magnum.state;
    const knife = giveCard(s, 0, 'b4m-we-001', 'hand');
    s = knife.state;
    const parked = applyAction(s, {
      type: 'explore', seat: 0, weapons: [magnum.id, knife.id], exploreCount: 1,
    });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mZeroWeapon');
    expect(prompt).toBeDefined();
    expect(parked.b4mZeroWeaponAsk?.weapons).toContain(magnum.id);
    expect(parked.seats[0]?.attached.length).toBe(0);

    // Zero the 60-Damage Crossbow: only the Knife's 5 lands, so Napad survives.
    const resolved = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.indexOf(magnum.id),
    });
    expect(resolved.mansionDeck).toContain(napad.id);
    expect(resolved.seats[0]?.attached).not.toContain(napad.id);
    expect(resolved.seats[0]?.b4mZeroWeaponChoice).toBeUndefined();
  });

  test('MA-037CM also prompts in a multi-Explore and resolves the choice', () => {
    let s = makeGame('b4mJake2');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, controller: 'human' as const } : x)) };
    s = withExplores(s, 0, 2);
    s = putOnTop(s, 'b4m-ma-090').state;
    s = putOnTop(s, 'b4m-ma-037cm').state;
    const magnum = giveCard(s, 0, 'b4m-we-020', 'hand');
    s = magnum.state;
    const knife = giveCard(s, 0, 'b4m-we-001', 'hand');
    s = knife.state;
    const parked = applyAction(s, {
      type: 'explore', seat: 0, weapons: [magnum.id, knife.id], exploreCount: 2,
    });
    const prompt = parked.prompts.find(p => p.payload?.kind === 'b4mZeroWeapon');
    expect(prompt).toBeDefined();
    const resolved = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt!.id, option: prompt!.options.indexOf(knife.id),
    });
    expect(resolved.b4mZeroWeaponAsk).toBeUndefined();
    expect(resolved.seats[0]?.b4mZeroWeaponChoice).toBeUndefined();
  });
});

describe('Back For More — on-not-defeated board effects', () => {
  function ctxFor(def: CardDef, seat = 0, weapons: readonly string[] = []) {
    return {
      seat,
      revealedInstanceId: `${def.id}#x`,
      revealedDef: def,
      weapons,
      handAfter: [] as readonly string[],
      attachedInfectedCount: 0,
      characterXp: 0,
    };
  }

  function withPlayArea(
    state: GameState,
    seat: number,
    cardId: string,
    count: number,
  ): { state: GameState; ids: string[] } {
    let next = state;
    const ids: string[] = [];
    for (let i = 0; i < count; i += 1) {
      seq += 1;
      const id = `${cardId}#pa${seq}`;
      ids.push(id);
      next = {
        ...next,
        cards: {
          ...next.cards,
          [id]: { instanceId: id, cardId, location: { zone: 'playArea', index: i, seat } },
        },
      };
    }
    return {
      ids,
      state: {
        ...next,
        seats: next.seats.map(s => (s.seat === seat
          ? { ...s, playArea: [...s.playArea, ...ids] }
          : s)),
      },
    };
  }

  test('MA-012: 10 Damage to every Character (explorer reported separately)', () => {
    const s = makeGame('b4mChris1');
    const hp = s.seats.map(x => x.hp);
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-012')));
    expect(r.explorerSelfDamage).toBe(10);
    expect(r.state.seats[1]?.hp).toBe((hp[1] ?? 0) - 10);
  });

  test('MA-007: 20 Damage to non-Exploring Characters only', () => {
    const s = makeGame('b4mChris1');
    const hp = s.seats.map(x => x.hp);
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-007')));
    expect(r.explorerSelfDamage).toBe(0);
    expect(r.state.seats[1]?.hp).toBe((hp[1] ?? 0) - 20);
  });

  test('MA-008: 40 Damage to non-Exploring Characters', () => {
    const s = makeGame('b4mChris1');
    const hp = s.seats.map(x => x.hp);
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-008')));
    expect(r.state.seats[1]?.hp).toBe((hp[1] ?? 0) - 40);
  });

  test('MA-030JM: 20 Damage to the lowest-Health Character', () => {
    const base = makeGame('b4mChris1');
    const s = {
      ...base,
      seats: base.seats.map(x => (x.seat === 1 ? { ...x, hp: 10 } : { ...x, hp: 50 })),
    };
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-030jm')));
    expect(r.explorerSelfDamage).toBe(0);
    expect(r.state.seats[1]?.hp ?? 0).toBeLessThanOrEqual(0);
  });

  test('MA-030JM: hits the explorer when it has the lowest Health', () => {
    const base = makeGame('b4mChris1');
    const s = {
      ...base,
      seats: base.seats.map(x => (x.seat === 0 ? { ...x, hp: 5 } : { ...x, hp: 50 })),
    };
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-030jm')));
    expect(r.explorerSelfDamage).toBe(20);
  });

  test('MA-028JM: 10 Damage per Action in the Play Area', () => {
    const base = makeGame('b4mChris1');
    const pa = withPlayArea(base, 0, 'b4m-ac-001', 2);
    const r = applyMercenariesNotDefeatedEffects(pa.state, ctxFor(card('b4m-ma-028jm')));
    expect(r.explorerSelfDamage).toBe(20);
  });

  test('MA-024JM: every Player is capped at 1 Action next turn', () => {
    const s = makeGame('b4mChris1');
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-024jm')));
    for (const seat of r.state.seats) expect(seat.actionsCapNextTurn).toBe(1);
  });

  test('MA-046: prompts to Trash one used Weapon', () => {
    const base = makeGame('b4mChris1');
    const pa = withPlayArea(base, 0, 'b4m-we-001', 1);
    const weaponId = pa.ids[0]!;
    const r = applyMercenariesNotDefeatedEffects(pa.state, ctxFor(card('b4m-ma-046'), 0, [weaponId]));
    const prompt = r.prompts.find(p => p.payload?.kind === 'ma090ChooseWeapon');
    expect(prompt?.options).toContain(weaponId);
  });

  test('MA-043: puts 1 attached "Rasklapanje (Hands)" on the Mansion bottom', () => {
    const base = makeGame('b4mChris1');
    const s = withAttached(base, 0, ['b4m-ma-040']);
    const handsId = s.seats[0]!.attached.find(id =>
      s.cardDefs[s.cards[id]?.cardId ?? '']?.name === 'Rasklapanje (Hands)')!;
    const r = applyMercenariesNotDefeatedEffects(s, ctxFor(card('b4m-ma-043')));
    expect(r.state.seats[0]?.attached).not.toContain(handsId);
    expect(r.state.mansionDeck[r.state.mansionDeck.length - 1]).toBe(handsId);
  });

  test('MA-009 Defeated: gains a Key Item from outside the Game', () => {
    let s = makeGame('b4mChris1');
    s = { ...s, seats: s.seats.map(x => (x.seat === 0 ? { ...x, weaponDamageBonusThisTurn: 200 } : x)) };
    s = putOnTop(s, 'b4m-ma-009').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const hasKeyItem = (out.seats[0]?.attached ?? []).some(id =>
      out.cardDefs[out.cards[id]?.cardId ?? '']?.id === 'b4m-it-003');
    expect(hasKeyItem).toBe(true);
  });

  test('multi Explore: MA-024JM Action cap survives the exploring-seat rebuild', () => {
    let s = makeGame('b4mChris1');
    s = withExplores(s, 0, 2);
    s = putOnTop(s, 'b4m-ma-024jm').state;
    s = putOnTop(s, 'b4m-ma-024jm').state;
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    expect(out.seats[0]?.actionsCapNextTurn).toBe(1);
  });

  test('multi Explore: MA-060 gained Ammo survives the exploring-seat rebuild', () => {
    let s = makeGame('b4mChris1');
    s = withExplores(s, 0, 2);
    s = putOnTop(s, 'b4m-ma-060').state;
    s = putOnTop(s, 'b4m-ma-060').state;
    const countAmmo = (st: GameState, seat: number): number => (st.seats[seat]?.discard ?? [])
      .filter(id => st.cardDefs[st.cards[id]?.cardId ?? '']?.type === 'ammunition').length;
    const before = countAmmo(s, 0);
    const out = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 2 });
    expect(countAmmo(out, 0)).toBe(before + 2);
  });

  test('the new B4M mappings are registered on the card data', () => {
    expect(card('b4m-ma-012').infectedEffects?.[0]?.kind).toBe('onNotDefeatedDamageToAllCharacters');
    expect(card('b4m-ma-067').infectedEffects?.some(e => e.kind === 'onNotDefeatedExploringPlayerGainsAmmoX10')).toBe(true);
    expect(card('b4m-ma-029jm').infectedEffects?.[0]).toEqual({ kind: 'onNotDefeatedInsertIntoMansionAt', position: 0 });
    expect(card('b4m-ma-046').infectedEffects?.[0]?.kind).toBe('onNotDefeatedTrashUsedWeapon');
  });
});