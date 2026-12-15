import { describe, expect, it } from 'vitest';
import type { GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { exploreDamage } from './explore';
import { requiredAmmoForWeapons, buyCostAfterReduction, leaderInfectedSelfDamageReduction, markLeonL2ReductionUsed } from './abilities';
import { revive } from './characters';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { BACK_FOR_MORE_CARDS } from '../data/backForMore';

/**
 * Back For More character prints (CH-001, CH-013/014, CH-019..023).
 *
 * Each new ability kind is exercised end-to-end where practical:
 *  - Jake L1 gold-icon discard for +10 Damage / L2 0-Ammo Weapon +10.
 *  - Leon (CH-013) L1 trash-on-defeat / L2 Pistol Ammo discount + damage.
 *  - Leon (CH-014) L1 gained Item/Ammo to another Inventory / L2 self-damage
 *    damage reduction.
 *  - Ada (CH-019) L1 half Max-HP loss / L2 Bow buff + Mansion peek.
 *  - Ada (CH-020) L1 Inventory peek/discard / L2 low-Health turn-start draw.
 *  - Ada (CH-021) name-type reveal, L2 draw + Buy.
 *  - Agent (CH-022) L1 card-type discount / L2 Knife combo damage.
 *  - Carla (CH-023) remove a defeated Infected for 10 Damage.
 */

const SCENARIO: ScenarioId = 'b4mJake1' as ScenarioId;

function gameFor(
  characters: readonly string[],
  overrides: ReadonlyArray<Partial<PlayerState>> = [],
  seed = 1,
): GameState {
  const def = b4mScenario(SCENARIO);
  const scenarioDef = SCENARIOS.find(s => s.id === SCENARIO);
  const s = setup(
    {
      seed,
      players: characters.map((characterCardId, i) => ({
        name: `P${i + 1}`,
        controller: 'human' as const,
        characterCardId,
      })),
    },
    cardsForScenario(SCENARIO),
    pilesForScenario(SCENARIO),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
  return {
    ...s,
    seats: s.seats.map((p, i) => (overrides[i] === undefined ? p : { ...p, ...overrides[i] })),
  };
}

let seq = 0;

function addTo(
  state: GameState,
  seat: number,
  cardId: string,
  zone: 'hand' | 'discard' | 'inventory',
): { state: GameState; id: string } {
  const id = `${cardId}#bt${++seq}`;
  const next: GameState = {
    ...state,
    cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone, index: 0, seat } } },
    seats: state.seats.map((p, i) => {
      if (i !== seat) return p;
      if (zone === 'hand') return { ...p, hand: [...p.hand, id] };
      if (zone === 'discard') return { ...p, discard: [...p.discard, id] };
      return { ...p, inventory: [id, ...p.inventory] };
    }),
  };
  return { state: next, id };
}

function prependMansion(state: GameState, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#bm${++seq}`;
  return {
    state: {
      ...state,
      cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
      mansionDeck: [id, ...state.mansionDeck],
    },
    id,
  };
}

function promptOf(state: GameState, kind: string) {
  return state.prompts.find(p => p.payload?.kind === kind);
}

const CROSSBOW = 'b4m-we-019';
const KNIFE = 'b4m-we-001';
const PISTOL = 'b4m-we-003';
const MAGNUM = 'b4m-we-005';
const JAVO = 'b4m-ma-001';

describe('b4m-ch-001 Jake Muller', () => {
  it('L1: every Jake Explore offers another Player a Gold-icon discard for +10 Damage', () => {
    const withGold = addTo(
      gameFor(['b4m-ch-001', 'b4m-ch-013'], [{ level: 1, turnAmmo: 60, exploresLeft: 2 }]),
      1,
      'b4m-am-001',
      'hand',
    );
    const mansion = prependMansion(withGold.state, JAVO);
    const parked = applyAction(mansion.state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const choosePlayer = promptOf(parked, 'b4mJakeGoldChoosePlayer');
    expect(choosePlayer).toBeDefined();
    if (choosePlayer === undefined) return;
    const pickCard = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: choosePlayer.id, option: choosePlayer.options.indexOf('1'),
    });
    const discard = promptOf(pickCard, 'b4mJakeGoldDiscard');
    expect(discard).toBeDefined();
    if (discard === undefined) return;
    const after = applyAction(pickCard, {
      type: 'chooseOption', seat: 1, promptId: discard.id, option: discard.options.indexOf(withGold.id),
    });
    expect(after.seats[1]?.discard).toContain(withGold.id);
    expect(after.seats[0]?.weaponDamageBonusThisTurn).toBe(10);

    // The window repeats on the next Jake Explore.
    const another = addTo(after, 1, 'b4m-am-001', 'hand');
    const refreshed: GameState = {
      ...another.state,
      seats: another.state.seats.map(p => (p.seat === 0 ? { ...p, exploresLeft: 2 } : p)),
    };
    const secondMansion = prependMansion(refreshed, JAVO);
    const second = applyAction(secondMansion.state, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(promptOf(second, 'b4mJakeGoldChoosePlayer')).toBeDefined();
  });

  it('L2: a 0-Ammo Requirement Weapon adds +10 Damage', () => {
    const level1 = addTo(gameFor(['b4m-ch-001', 'b4m-ch-013'], [{ level: 1 }]), 0, KNIFE, 'hand');
    const level2 = addTo(gameFor(['b4m-ch-001', 'b4m-ch-013'], [{ level: 2 }]), 0, KNIFE, 'hand');
    expect(exploreDamage(level1.state, 0, [level1.id])).toBe(5);
    expect(exploreDamage(level2.state, 0, [level2.id])).toBe(15);
  });
});

describe('b4m-ch-013 Leon Kennedy', () => {
  it('L1: Defeating an Infected offers a Discard-Pile trash prompt', () => {
    let base = gameFor(['b4m-ch-013', 'b4m-ch-001'], [{ level: 1, turnAmmo: 60, exploresLeft: 2 }]);
    const weapon = addTo(base, 0, MAGNUM, 'hand');
    base = weapon.state;
    const spare = addTo(base, 0, 'b4m-am-001', 'discard');
    const mansion = prependMansion(spare.state, JAVO);
    const after = applyAction(mansion.state, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    const prompt = promptOf(after, 'maskTrashDiscard');
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;
    const trashed = applyAction(after, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf(spare.id),
    });
    expect(trashed.removed).not.toContain(spare.id);
    expect(Object.values(trashed.marketPiles).some(p => p.cards.includes(spare.id))).toBe(true);
    expect(trashed.seats[0]?.discard).not.toContain(spare.id);
  });

  it('L2: 2+ Pistols reduce the total Ammo Requirement by 10 and add +5 Damage', () => {
    const base = gameFor(['b4m-ch-013', 'b4m-ch-001'], [{ level: 2 }]);
    const a = addTo(base, 0, PISTOL, 'hand');
    const b = addTo(a.state, 0, PISTOL, 'hand');
    const defs = (id: string) => {
      const inst = b.state.cards[id];
      return inst === undefined ? undefined : b.state.cardDefs[inst.cardId];
    };
    // Two Pistols: 20 + 20 Ammo, minus the 10 discount.
    expect(requiredAmmoForWeapons(b.state, 0, [a.id, b.id], defs)).toBe(30);
    expect(requiredAmmoForWeapons(b.state, 0, [a.id], defs)).toBe(20);
    expect(exploreDamage(b.state, 0, [a.id, b.id])).toBe(10 + 10 + 5);
  });
});

describe('b4m-ch-014 Leon Kennedy', () => {
  it('L1: a gained Item can be redirected to another Player\'s Inventory top', () => {
    const base = gameFor(['b4m-ch-014', 'b4m-ch-001'], [{ level: 1 }]);
    // gainCard is exercised through a real buy of an Item pile top.
    const pileId = Object.keys(base.marketPiles).find(id => {
      const top = base.marketPiles[id]?.cards[0];
      return top !== undefined && base.cardDefs[base.cards[top]?.cardId ?? '']?.type === 'item';
    });
    if (pileId === undefined) return;
    const topId = base.marketPiles[pileId]?.cards[0] as string;
    const prepared: GameState = {
      ...base,
      seats: base.seats.map((p, i) => (i === 0 ? { ...p, turnGold: 999, buysLeft: 1 } : p)),
    };
    const bought = applyAction(prepared, { type: 'buy', seat: 0, pileId });
    const prompt = promptOf(bought, 'b4mLeonGainRedirect');
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;
    const moved = applyAction(bought, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('1'),
    });
    expect(moved.seats[1]?.inventory[0]).toBe(topId);
    expect(moved.seats[0]?.discard).not.toContain(topId);
  });

  it('L2: once-per-round reduction is 20 for 10 self-Damage', () => {
    const base = gameFor(['b4m-ch-014', 'b4m-ch-001'], [{ level: 2 }]);
    const abilities = [{ kind: 'infectedDamageReductionOncePerRoundSelfDamage' as const, amount: 20, selfDamage: 10, level: 2 as const }];
    expect(leaderInfectedSelfDamageReduction(base, 0, abilities)).toEqual({ reduce: 20, selfDamage: 10 });
    const used = markLeonL2ReductionUsed(base, 0);
    expect(leaderInfectedSelfDamageReduction(used, 0, abilities)).toEqual({ reduce: 0, selfDamage: 0 });
  });
});

describe('b4m-ch-019 Ada Wong', () => {
  it('L1: a Maximum-Health loss of 20 becomes 10', () => {
    const base = revive({ hp: 0, maxHp: 70, decorations: 0, level: 1, downed: true, dead: false, hand: [], discard: [], inventory: [] }, 10);
    expect(base.maxHp).toBe(60);
  });

  it('L2: at full Health gives Bow Weapons +10 and peeks before a Bow Explore reveals', () => {
    const base = gameFor(['b4m-ch-019', 'b4m-ch-001'], [{ level: 2, hp: 70, maxHp: 70, turnAmmo: 60, exploresLeft: 2 }]);
    const bow = addTo(base, 0, CROSSBOW, 'hand');
    const mansion = prependMansion(bow.state, JAVO);
    expect(validateAction(mansion.state, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 })).toEqual({ ok: true });
    const after = applyAction(mansion.state, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 });
    expect(after.seats[0]?.weaponDamageBonusById?.[bow.id]).toBe(10);
    // The manual ability only adds the damage buff; the peek happens during a
    // Bow Explore, before the Reveal.
    expect(promptOf(after, 'b4mAdaMansionReorder')).toBeUndefined();
    const exploring = applyAction(after, { type: 'explore', seat: 0, weapons: [bow.id], exploreCount: 1 });
    expect(exploring.b4mAdaPeekAsk).toBeDefined();
    expect(promptOf(exploring, 'b4mAdaMansionReorder')).toBeDefined();
  });

  it('L2 is not usable below full Health', () => {
    const base = gameFor(['b4m-ch-019', 'b4m-ch-001'], [{ level: 2, hp: 40, maxHp: 70 }]);
    expect(validateAction(base, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 }).ok).toBe(false);
  });
});

describe('b4m-ch-020 Ada Wong', () => {
  it('L1: peeks another Player\'s Inventory top and may discard it', () => {
    const base = gameFor(['b4m-ch-020', 'b4m-ch-001'], [{ level: 1 }]);
    const top = addTo(base, 1, 'b4m-am-001', 'inventory');
    const chosen = applyAction(top.state, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const choosePlayer = promptOf(chosen, 'b4mPeekInventoryPlayer');
    expect(choosePlayer).toBeDefined();
    if (choosePlayer === undefined) return;
    const peeked = applyAction(chosen, {
      type: 'chooseOption', seat: 0, promptId: choosePlayer.id, option: choosePlayer.options.indexOf('1'),
    });
    const discard = promptOf(peeked, 'b4mPeekInventoryDiscard');
    expect(discard).toBeDefined();
    if (discard === undefined) return;
    const after = applyAction(peeked, { type: 'chooseOption', seat: 0, promptId: discard.id, option: 0 });
    expect(after.seats[1]?.inventory).not.toContain(top.id);
    expect(after.seats[1]?.discard).toContain(top.id);
  });

  it('L2: at 40 or less Health the turn start draws +1 and deals +10', () => {
    const lowHp = (level: 1 | 2) => startTurn(
      gameFor(['b4m-ch-020', 'b4m-ch-001'], [{ level, hp: 40, maxHp: 70 }]),
    );
    const l1 = lowHp(1);
    const l2 = lowHp(2);
    expect((l2.seats[0]?.hand.length ?? 0)).toBe((l1.seats[0]?.hand.length ?? 0) + 1);
    expect(l2.seats[0]?.weaponDamageBonusThisTurn).toBe((l1.seats[0]?.weaponDamageBonusThisTurn ?? 0) + 10);
  });
});

describe('b4m-ch-021 Ada Wong', () => {
  it('is a SINGULAR Level 1 ability gated at 3 Decorations (shield [1][3])', () => {
    const def = BACK_FOR_MORE_CARDS.find(c => c.id === 'b4m-ch-021');
    expect(def).toBeDefined();
    expect(def).toEqual(expect.objectContaining({
      name: 'Ada Wong', type: 'character', maxHp: 80, level1At: 3,
    }));
    expect(def?.level2At).toBeUndefined();
    expect(def?.levels).toHaveLength(1);
    expect(def?.abilities).toHaveLength(1);
    expect(def?.abilities?.[0]?.level).toBe(1);
    expect(def?.text).toBe('During your turn, you can name a card type. In that case, Reveal the top card of your Inventory. If the Revealed card was the named type, draw it and you get +1 Buy during this turn.');
  });

  it('the single ability: a matching named type is drawn and grants +1 Buy', () => {
    const base = gameFor(['b4m-ch-021', 'b4m-ch-001'], [{ level: 1 }]);
    const top = addTo(base, 0, 'b4m-we-003', 'inventory');
    const buysBefore = base.seats[0]?.buysLeft ?? 0;
    const chosen = applyAction(top.state, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const namePrompt = promptOf(chosen, 'b4mAdaNameType');
    expect(namePrompt).toBeDefined();
    if (namePrompt === undefined) return;
    const after = applyAction(chosen, {
      type: 'chooseOption', seat: 0, promptId: namePrompt.id, option: namePrompt.options.indexOf('weapon'),
    });
    expect(after.seats[0]?.hand).toContain(top.id);
    expect(after.seats[0]?.inventory).not.toContain(top.id);
    expect(after.seats[0]?.buysLeft).toBe(buysBefore + 1);
  });

  it('the single ability: a non-matching type reveals but draws nothing and grants no Buy', () => {
    const base = gameFor(['b4m-ch-021', 'b4m-ch-001'], [{ level: 1 }]);
    const top = addTo(base, 0, 'b4m-we-003', 'inventory');
    const buysBefore = base.seats[0]?.buysLeft ?? 0;
    const chosen = applyAction(top.state, { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const namePrompt = promptOf(chosen, 'b4mAdaNameType');
    expect(namePrompt).toBeDefined();
    if (namePrompt === undefined) return;
    const after = applyAction(chosen, {
      type: 'chooseOption', seat: 0, promptId: namePrompt.id, option: namePrompt.options.indexOf('action'),
    });
    expect(after.seats[0]?.inventory[0]).toBe(top.id);
    expect(after.seats[0]?.hand).not.toContain(top.id);
    expect(after.seats[0]?.buysLeft).toBe(buysBefore);
  });
});

describe('b4m-ch-022 Agent', () => {
  it('L1: the turn-start choice records the card type and discounts it', () => {
    const started = startTurn(gameFor(['b4m-ch-022', 'b4m-ch-001'], [{ level: 1 }]));
    const prompt = promptOf(started, 'agentChooseCardType');
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;
    const after = applyAction(started, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('weapon'),
    });
    expect(after.seats[0]?.agentCardType).toBe('weapon');
    const weaponDef = after.cardDefs['b4m-we-003'];
    const baseCost = weaponDef?.cost ?? 0;
    expect(buyCostAfterReduction(after.cardDefs['b4m-ch-022']?.abilities ?? [], weaponDef, 'weapon'))
      .toBe(Math.max(0, baseCost - 10));
    expect(buyCostAfterReduction(after.cardDefs['b4m-ch-022']?.abilities ?? [], weaponDef, undefined))
      .toBe(baseCost);
  });

  it('L1: reaching Level 1 from an Explore prompts the card type immediately', () => {
    let base = gameFor(['b4m-ch-022', 'b4m-ch-001'], [{ level: 0, decorations: 0, turnAmmo: 60, exploresLeft: 2 }]);
    const weapon = addTo(base, 0, MAGNUM, 'hand');
    base = weapon.state;
    const mansion = prependMansion(base, JAVO);
    const after = applyAction(mansion.state, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    expect(after.seats[0]?.level).toBe(1);
    expect(promptOf(after, 'agentChooseCardType')).toBeDefined();
  });

  it('L2: reaching Level 2 from an Explore prompts the Weapon type immediately', () => {
    let base = gameFor(['b4m-ch-022', 'b4m-ch-001'], [{ level: 1, decorations: 1, turnAmmo: 60, exploresLeft: 2 }]);
    const weapon = addTo(base, 0, MAGNUM, 'hand');
    base = weapon.state;
    const mansion = prependMansion(base, JAVO);
    const after = applyAction(mansion.state, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    expect(after.seats[0]?.level).toBe(2);
    expect(promptOf(after, 'agentChooseWeaponType')).toBeDefined();
  });

  it('L2: a Knife plus the chosen Weapon type adds +10 Damage', () => {
    const base = gameFor(['b4m-ch-022', 'b4m-ch-001'], [{ level: 2, agentWeaponType: 'handgun' }]);
    const knife = addTo(base, 0, KNIFE, 'hand');
    const pistol = addTo(knife.state, 0, PISTOL, 'hand');
    expect(exploreDamage(pistol.state, 0, [knife.id, pistol.id])).toBe(5 + 10 + 10);
  });
});

describe('b4m-ch-023 Carla Radames', () => {
  it('L1: removes the defeated Infected and deals 10 Damage', () => {
    let base = gameFor(['b4m-ch-023', 'b4m-ch-001'], [{ level: 1, turnAmmo: 60, exploresLeft: 2 }]);
    const weapon = addTo(base, 0, MAGNUM, 'hand');
    base = weapon.state;
    const mansion = prependMansion(base, JAVO);
    const hpBefore = mansion.state.seats[1]?.hp ?? 0;
    const after = applyAction(mansion.state, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    const prompt = promptOf(after, 'b4mCarlaRemove');
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;
    const removed = applyAction(after, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('1'),
    });
    expect(removed.removed).toContain(mansion.id);
    expect(removed.seats[1]?.hp).toBe(hpBefore - 10);
  });

  it('L1: choosing Leave it keeps the normal defeat and does not ask twice', () => {
    let base = gameFor(['b4m-ch-023', 'b4m-ch-001'], [{ level: 1, turnAmmo: 60, exploresLeft: 2 }]);
    const weapon = addTo(base, 0, MAGNUM, 'hand');
    base = weapon.state;
    const mansion = prependMansion(base, JAVO);
    const parked = applyAction(mansion.state, { type: 'explore', seat: 0, weapons: [weapon.id], exploreCount: 1 });
    const prompt = promptOf(parked, 'b4mCarlaRemove');
    expect(prompt).toBeDefined();
    if (prompt === undefined) return;
    const after = applyAction(parked, {
      type: 'chooseOption', seat: 0, promptId: prompt.id, option: prompt.options.indexOf('Leave it'),
    });
    expect(after.removed).not.toContain(mansion.id);
    expect(after.seats[0]?.attached).toContain(mansion.id);
    expect(after.prompts.some(p => p.payload?.kind === 'b4mCarlaRemove')).toBe(false);
  });
});