import { describe, expect, test } from 'vitest';
import { setup } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { computeDamage, grantedExploresFor, resolveMultiExplore } from './explore';
import { SCENARIOS, cardsForScenario, pilesForScenario } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { b4mScenario } from '../data/backForMoreScenarios';
import { BACK_FOR_MORE_CARDS } from '../data/backForMore';
import type { GameState } from '../types';

/**
 * Back For More per-card Actions / Weapons that needed new engine kinds:
 *
 * - AC-002 Fateful Encounter: trash 1 from Hand, then may shuffle a Resource Pile.
 * - AC-006 Hunnigan's Research: 3-way choice.
 * - AC-007 Destroy The Evidence: trash 1; +1 Action if its cost was > 0.
 * - AC-011 High-Speed Chase: +1 Action / +1 Explore, then must use all Explores.
 * - AC-012 Pursue And Evade: move an opponent's discard card to their Inventory
 *   top, once per turn.
 * - WE-006 Wing Shooter: +10 while using more than 1 Pistol.
 * - WE-008 Assault Rifle FST: +20 Gold the first time you Defeat an Infected
 *   while using it this turn.
 * - WE-009 / WE-010: other "Knife" / "Explosive" Weapons get +5 / +10 this turn.
 * - WE-011 / WE-013: Explore grants and low-HP damage suppression.
 */

function makeGame(id: ScenarioId = 'b4mJake1' as ScenarioId): GameState {
  const def = b4mScenario(id);
  const scenarioDef = SCENARIOS.find(s => s.id === id);
  return setup(
    {
      seed: 1,
      players: Array.from({ length: 2 }, (_, i) => ({
        name: `P${i + 1}`,
        controller: 'human' as const,
        characterCardId: ['b4m-ch-001', 'b4m-ch-013'][i],
      })),
    },
    cardsForScenario(id),
    pilesForScenario(id),
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)?.mansionCards,
    undefined,
    def,
  );
}

let seq = 0;

function addToHand(state: GameState, seat: number, cardId: string): { state: GameState; id: string } {
  const id = `${cardId}#fx${++seq}`;
  const next: GameState = {
    ...state,
    cards: { ...state.cards, [id]: { instanceId: id, cardId, location: { zone: 'hand', index: 0 } } },
    seats: state.seats.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, id] } : p)),
  };
  return { state: next, id };
}

function setMansionTop(state: GameState, cardIds: readonly string[]): { state: GameState; ids: string[] } {
  const cards = { ...state.cards };
  const ids: string[] = [];
  for (const c of cardIds) {
    const id = `${c}#mtop${++seq}`;
    cards[id] = { instanceId: id, cardId: c, location: { zone: 'mansionDeck', index: 0 } };
    ids.push(id);
  }
  return { state: { ...state, cards, mansionDeck: [...ids, ...state.mansionDeck] }, ids };
}

function promptOf(state: GameState, kind: string) {
  return state.prompts.find(p => p.payload?.kind === kind);
}

describe('Back For More - AC-002 Fateful Encounter', () => {
  test('trashes from hand then offers a Resource Pile shuffle', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-002');
    const { state: withTrash, id: trashId } = addToHand(state, 0, 'b4m-am-001');

    const played = applyAction(withTrash, { type: 'playActionCard', seat: 0, instanceId: id });
    const trash = promptOf(played, 'b4mTrashForShuffle');
    expect(trash).toBeDefined();
    if (trash === undefined) return;
    const option = trash.options.indexOf(trashId);
    const trashed = applyAction(played, { type: 'chooseOption', seat: 0, promptId: trash.id, option });
    // Trash ruling: the trashed card returns to its Resource pile.
    expect(trashed.removed).not.toContain(trashId);
    expect(Object.values(trashed.marketPiles).some(p => p.cards.includes(trashId))).toBe(true);

    const shufflePrompt = promptOf(trashed, 'b4mShuffleChoose');
    expect(shufflePrompt).toBeDefined();
    if (shufflePrompt === undefined) return;
    const pileId = Object.keys(trashed.marketPiles).find(k => (trashed.marketPiles[k]?.cards.length ?? 0) >= 2);
    expect(pileId).toBeDefined();
    if (pileId === undefined) return;
    const before = [...(trashed.marketPiles[pileId]?.cards ?? [])];
    const shuffled = applyAction(trashed, {
      type: 'chooseOption', seat: 0, promptId: shufflePrompt.id, option: shufflePrompt.options.indexOf(pileId),
    });
    expect(shuffled.rngState).not.toEqual(trashed.rngState);
    expect([...(shuffled.marketPiles[pileId]?.cards ?? [])].sort()).toEqual([...before].sort());
  });
});

describe('Back For More - AC-006 Hunnigan\'s Research', () => {
  test('shuffle branch offers and performs a pile shuffle', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-006');
    const played = applyAction(state, { type: 'playActionCard', seat: 0, instanceId: id });
    const choice = promptOf(played, 'b4mHunnigan');
    expect(choice).toBeDefined();
    if (choice === undefined) return;
    const shuffleIdx = choice.options.indexOf('Shuffle a Resource Pile');
    const after = applyAction(played, { type: 'chooseOption', seat: 0, promptId: choice.id, option: shuffleIdx });
    expect(promptOf(after, 'b4mShuffleChoose')).toBeDefined();
  });

  test('end-of-turn branch arms the Mansion peek', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-006');
    const played = applyAction(state, { type: 'playActionCard', seat: 0, instanceId: id });
    const choice = promptOf(played, 'b4mHunnigan');
    if (choice === undefined) return;
    const after = applyAction(played, {
      type: 'chooseOption', seat: 0, promptId: choice.id,
      option: choice.options.indexOf('End-of-turn Mansion peek'),
    });
    expect(after.seats[0]?.b4mEndOfTurnMansionPeekTurn).toBe(after.turnNumber);
  });

  test('inventory-top branch can discard the peeked card', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-006');
    const played = applyAction(state, { type: 'playActionCard', seat: 0, instanceId: id });
    const choice = promptOf(played, 'b4mHunnigan');
    if (choice === undefined) return;
    const peeked = applyAction(played, {
      type: 'chooseOption', seat: 0, promptId: choice.id,
      option: choice.options.indexOf('Look at Inventory top'),
    });
    const topPrompt = promptOf(peeked, 'b4mHunniganDiscardTop');
    expect(topPrompt).toBeDefined();
    if (topPrompt === undefined) return;
    const topId = String(topPrompt.payload?.topCardId ?? '');
    const discarded = applyAction(peeked, {
      type: 'chooseOption', seat: 0, promptId: topPrompt.id, option: 0,
    });
    expect(discarded.seats[0]?.inventory).not.toContain(topId);
    expect(discarded.seats[0]?.discard).toContain(topId);
  });
});

describe('Back For More - AC-007 Destroy The Evidence', () => {
  test('trashing a card that costs more than 0 grants +1 Action', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-007');
    const { state: s1, id: costly } = addToHand(state, 0, 'b4m-am-003'); // 30 Gold
    const played = applyAction(s1, { type: 'playActionCard', seat: 0, instanceId: id });
    const afterPlay = played.seats[0]?.actionsLeft ?? 0;
    const trash = promptOf(played, 'b4mTrashGainAction');
    if (trash === undefined) return;
    const after = applyAction(played, {
      type: 'chooseOption', seat: 0, promptId: trash.id, option: trash.options.indexOf(costly),
    });
    expect(after.seats[0]?.actionsLeft).toBe(afterPlay + 1);
  });

  test('trashing a 0-cost card grants no Action', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-007');
    const { state: s1, id: free } = addToHand(state, 0, 'b4m-we-001'); // Standard Combat Knife: cost 0
    const played = applyAction(s1, { type: 'playActionCard', seat: 0, instanceId: id });
    const afterPlay = played.seats[0]?.actionsLeft ?? 0;
    const trash = promptOf(played, 'b4mTrashGainAction');
    if (trash === undefined) return;
    const after = applyAction(played, {
      type: 'chooseOption', seat: 0, promptId: trash.id, option: trash.options.indexOf(free),
    });
    expect(after.seats[0]?.actionsLeft).toBe(afterPlay);
  });
});

describe('Back For More - AC-011 High-Speed Chase', () => {
  test('grants +1 Action / +1 Explore and owes the whole pool', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-011');
    const before = state.seats[0];
    const played = applyAction(state, { type: 'playActionCard', seat: 0, instanceId: id });
    expect(played.seats[0]?.actionsLeft).toBe((before?.actionsLeft ?? 0) + 1);
    expect(played.seats[0]?.exploresLeft).toBe((before?.exploresLeft ?? 0) + 1);
    expect(played.seats[0]?.exploresRequiredThisTurn).toBe(played.seats[0]?.exploresLeft);
  });
});

describe('Back For More - AC-012 Pursue And Evade', () => {
  test('moves an opponent discard card to the top of their Inventory', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-012');
    const { state: s1, id: card } = addToHand(state, 1, 'b4m-am-001');
    // Move the injected card into seat 1's discard.
    const prepared: GameState = {
      ...s1,
      seats: s1.seats.map((p, i) => (i === 1
        ? { ...p, hand: p.hand.filter(x => x !== card), discard: [...p.discard, card] }
        : p)),
    };
    expect(validateAction(prepared, { type: 'playActionCard', seat: 0, instanceId: id }).ok).toBe(true);
    const played = applyAction(prepared, { type: 'playActionCard', seat: 0, instanceId: id });
    expect(played.seats[0]?.b4mPursueUsedTurn).toBe(played.turnNumber);

    const choosePlayer = promptOf(played, 'b4mPursueChoosePlayer');
    expect(choosePlayer).toBeDefined();
    if (choosePlayer === undefined) return;
    const chooseCard = applyAction(played, {
      type: 'chooseOption', seat: 0, promptId: choosePlayer.id, option: choosePlayer.options.indexOf('1'),
    });
    const cardPrompt = promptOf(chooseCard, 'b4mPursueChooseCard');
    expect(cardPrompt).toBeDefined();
    if (cardPrompt === undefined) return;
    const moved = applyAction(chooseCard, {
      type: 'chooseOption', seat: 0, promptId: cardPrompt.id, option: cardPrompt.options.indexOf(card),
    });
    expect(moved.seats[1]?.discard).not.toContain(card);
    expect(moved.seats[1]?.inventory[0]).toBe(card);
  });

  test('a second copy is rejected the same turn', () => {
    const base = makeGame();
    const { state, id } = addToHand(base, 0, 'b4m-ac-012');
    const { state: s1, id: second } = addToHand(state, 0, 'b4m-ac-012');
    const played = applyAction(s1, { type: 'playActionCard', seat: 0, instanceId: id });
    const verdict = validateAction(played, { type: 'playActionCard', seat: 0, instanceId: second });
    expect(verdict.ok).toBe(false);
  });
});

describe('Back For More - weapon damage effects', () => {
  test('WE-006 Wing Shooter: +10 while using more than one Pistol', () => {
    const shooter = {
      damage: 20, ammoReq: 30, tags: ['gun', 'pistol'] as const,
      weaponEffects: [{ kind: 'plusDamageIfMultiplePistols', amount: 10 } as const],
    };
    const pistol = { damage: 10, ammoReq: 20, tags: ['gun', 'pistol'] as const };
    const alone = computeDamage({ weapons: [shooter], ammo: 0, bonusDamage: 0 });
    const withSecond = computeDamage({ weapons: [shooter, pistol], ammo: 0, bonusDamage: 0 });
    expect(alone).toBe(20);
    expect(withSecond).toBe(30 + 10);
  });

  test('WE-009 / WE-010 buff other tagged weapons in the same batch', () => {
    const rn = {
      damage: 0, ammoReq: 0, tags: ['gun', 'machineGun'] as const,
      weaponEffects: [{ kind: 'buffOtherWeaponsByTagThisTurn', tag: 'knife', amount: 5 } as const],
    };
    const knife = { damage: 10, ammoReq: 0, tags: ['knife'] as const };
    expect(computeDamage({ weapons: [rn, knife], ammo: 0, bonusDamage: 0 })).toBe(15);

    const bear = {
      damage: 0, ammoReq: 0, tags: ['gun', 'machineGun'] as const,
      weaponEffects: [{ kind: 'buffOtherWeaponsByTagThisTurn', tag: 'explosive', amount: 10 } as const],
    };
    const grenade = { damage: 25, ammoReq: 0, tags: ['explosive'] as const };
    expect(computeDamage({ weapons: [bear, grenade], ammo: 0, bonusDamage: 0 })).toBe(35);
  });

  test('WE-009 persists the tag buff into a later Explore this turn', () => {
    const base = makeGame();
    const { state: withRifle, id: rifle } = addToHand(base, 0, 'b4m-we-009'); // no Ammo → 0 Damage
    const { state: withKnife, id: knife } = addToHand(withRifle, 0, 'b4m-we-002'); // 10 Damage knife
    const { state: prepared, ids } = setMansionTop(withKnife, ['b4m-ma-001', 'b4m-ma-001']); // 15 HP J'avo x2
    const ready: GameState = {
      ...prepared,
      seats: prepared.seats.map(s => (s.seat === 0
        ? { ...s, hp: 100, exploresLeft: 2, turnAmmo: 0 }
        : s)),
    };
    // First Explore: the Assault Rifle RN alone cannot Defeat the 15-HP J'avo.
    const first = applyAction(ready, { type: 'explore', seat: 0, weapons: [rifle], exploreCount: 1 });
    expect(first.seats[0]?.b4mWeaponTagBonusesThisTurn).toEqual([
      { tag: 'knife', amount: 5, sourceInstanceId: rifle },
    ]);
    // Second Explore: 10 printed + the persisted +5 Defeats the next J'avo.
    const second = applyAction(first, { type: 'explore', seat: 0, weapons: [knife], exploreCount: 1 });
    expect(second.seats[0]?.attached ?? []).toContain(ids[1]);
  });

  test('WE-011 / WE-013 grant the printed Explore count (not an extra +1)', () => {
    const shotgun = BACK_FOR_MORE_CARDS.find(c => c.id === 'b4m-we-011');
    const hydra = BACK_FOR_MORE_CARDS.find(c => c.id === 'b4m-we-013');
    expect(shotgun).toBeDefined();
    expect(hydra).toBeDefined();
    expect(grantedExploresFor([shotgun])).toBe(1);
    expect(grantedExploresFor([hydra])).toBe(2);
  });

  test('WE-011 / WE-013 suppress only 1 / 2 low-HP Infected (highest Attack first)', () => {
    const asWeapon = (id: string) => {
      const def = BACK_FOR_MORE_CARDS.find(c => c.id === id);
      return {
        damage: def?.damage ?? 0,
        ammoReq: def?.ammoReq ?? 0,
        weaponEffects: def?.weaponEffects,
        tags: def?.weaponTags,
      };
    };
    const revealed = [
      { cardId: 'low', hp: 20, attack: 10 },
      { cardId: 'mid', hp: 20, attack: 20 },
      { cardId: 'high', hp: 20, attack: 30 },
    ];
    // Shotgun: 1 suppressed → the 30-Attack Infected deals 0; 10 + 20 remain.
    const shotgun = resolveMultiExplore({ damage: 0, revealed, weapons: [asWeapon('b4m-we-011')] });
    expect(shotgun.combinedAttack).toBe(30);
    expect(shotgun.survivingAttack).toBe(30);
    // Hydra: 2 suppressed → only the 10-Attack Infected remains.
    const hydra = resolveMultiExplore({ damage: 0, revealed, weapons: [asWeapon('b4m-we-013')] });
    expect(hydra.combinedAttack).toBe(10);
    // Flashbang keeps its printed "all revealed" wording (no count).
    const flashbang = resolveMultiExplore({
      damage: 0,
      revealed,
      weapons: [{
        damage: 10,
        ammoReq: 0,
        weaponEffects: [{ kind: 'grantExploreAndSuppressLowHpInfected', hpThreshold: 30, trashAfterUse: true }],
      }],
    });
    expect(flashbang.combinedAttack).toBe(0);
    // Health above the threshold is never suppressed.
    const above = resolveMultiExplore({
      damage: 0,
      revealed: [{ cardId: 'tough', hp: 40, attack: 50 }],
      weapons: [asWeapon('b4m-we-013')],
    });
    expect(above.combinedAttack).toBe(50);
  });
});

describe('Back For More - WE-008 Assault Rifle FST', () => {
  test('+20 Gold the first time an Infected is Defeated this turn', () => {
    const base = makeGame();
    const { state, id: weapon } = addToHand(base, 0, 'b4m-we-008');
    const { state: s1, ids } = setMansionTop(state, ['b4m-ma-001']); // J'avo: 15 HP
    const prepared: GameState = {
      ...s1,
      seats: s1.seats.map((p, i) => (i === 0 ? { ...p, turnAmmo: 90, turnGold: 0 } : p)),
    };
    const out = applyAction(prepared, { type: 'explore', seat: 0, weapons: [weapon], exploreCount: 1 });
    expect(out.mansionDeck).not.toContain(ids[0]);
    expect(out.seats[0]?.turnGold).toBeGreaterThanOrEqual(20);
    expect(out.seats[0]?.b4mOnDefeatGoldTurn).toBe(out.turnNumber);
  });
});