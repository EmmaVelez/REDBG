import { describe, expect, it } from 'vitest';
import type { CardDef, GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { exploreDamage } from './explore';
import { enumerateLegalActions } from '../ai/enumerate';
import { MERCENARIES_CARDS } from '../data/mercenaries';
import { MERCENARIES_PILES, MERCENARIES_MANSION } from '../data/cards';

/**
 * Mercenaries expansion — engine behaviour for the 52 data-only cards
 * (8 characters, 8 weapons, 10 actions, 26 infected).
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let idCounter = 0;
function nextId(cardId: string): string {
  idCounter += 1;
  return `${cardId}#t${idCounter}`;
}

const MERC_CHARS = ['ch-044', 'ch-045', 'ch-046', 'ch-047', 'ch-048', 'ch-049', 'ch-050', 'ch-051'];

function mercGame(characterCardId: string, over: Partial<PlayerState> = {}): GameState {
  const seat1 = MERC_CHARS.find(c => c !== characterCardId) ?? 'ch-044';
  const s = setup(
    {
      seed: 5,
      players: [
        { name: 'Hero', controller: 'human', characterCardId },
        { name: 'Foe', controller: 'human', characterCardId: seat1 },
      ],
    },
    MERCENARIES_CARDS,
    MERCENARIES_PILES,
    MERCENARIES_MANSION,
  );
  return tune(s, { level: 1, decorations: 10, ...over });
}

function tune(s: GameState, over: Partial<PlayerState>): GameState {
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

/** Add a card instance to a seat's zone (registered in `cards`). */
function addCard(s: GameState, seat: number, cardId: string, zone: 'hand' | 'discard' | 'inventory' | 'playArea' = 'hand'): GameState {
  const id = nextId(cardId);
  const zoneValue = zone;
  return {
    ...s,
    cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: zoneValue, index: 0, seat } } },
    seats: s.seats.map((p, i) => {
      if (i !== seat) return p;
      if (zone === 'hand') return { ...p, hand: [...p.hand, id] };
      if (zone === 'discard') return { ...p, discard: [...p.discard, id] };
      if (zone === 'playArea') return { ...p, playArea: [...p.playArea, id] };
      return { ...p, inventory: [id, ...p.inventory] };
    }),
  };
}

/** Put a card on top of the Mansion deck. */
function mansionTop(s: GameState, cardId: string): GameState {
  const id = nextId(cardId);
  return {
    ...s,
    cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'mansionDeck', index: 0 } } },
    mansionDeck: [id, ...s.mansionDeck],
  };
}

/** Put a card on top of a market pile. */
function pileTop(s: GameState, pileId: string, cardId: string): GameState {
  const id = nextId(cardId);
  const pile = s.marketPiles[pileId];
  if (pile === undefined) return s;
  return {
    ...s,
    cards: { ...s.cards, [id]: { instanceId: id, cardId, location: { zone: 'marketPile', index: 0, pileId } } },
    marketPiles: { ...s.marketPiles, [pileId]: { ...pile, cards: [id, ...pile.cards] } },
  };
}

function findHand(s: GameState, cardId: string, seat = 0): string {
  const p = s.seats[seat];
  const id = (p?.hand ?? []).find(hid => s.cards[hid]?.cardId === cardId);
  if (id === undefined) throw new Error(`card ${cardId} not in hand of seat ${seat}`);
  return id;
}

function findPrompt(s: GameState, kind: string): string {
  const p = s.prompts.find(x => x.payload?.kind === kind);
  if (p === undefined) throw new Error(`prompt ${kind} not found (have: ${s.prompts.map(x => x.payload?.kind).join(',')})`);
  return p.id;
}

function choose(s: GameState, seat: number, promptId: string, option: number): GameState {
  return applyAction(s, { type: 'chooseOption', seat, promptId, option });
}

/** Explore with a single weapon from hand, ensuring enough ammo. */
function explore(s: GameState, seat: number, weaponId: string): GameState {
  return applyAction(tune(s, { turnAmmo: 200 }), { type: 'explore', seat, weapons: [weaponId], exploreCount: 1 });
}

// ---------------------------------------------------------------------------
// Characters
// ---------------------------------------------------------------------------

describe('Mercenaries characters', () => {
  it('CH-044 Krauser: +10 damage at turn start when tied for lowest Decorations', () => {
    const s = mercGame('ch-044');
    const lowest = startTurn(tune(s, { decorations: 0 }));
    expect(lowest.seats[0]?.weaponDamageBonusThisTurn).toBe(10);
    const notLowest = startTurn(tune(s, { decorations: 5 }));
    expect(notLowest.seats[0]?.weaponDamageBonusThisTurn).toBe(0);
  });

  it('CH-045 HUNK: the -20 is a CHOICE; accepting lowers the hit and gains 1 Ammo x10', () => {
    const s = mercGame('ch-045');
    const withInfected = mansionTop(s, 'ma-078'); // attack 60
    const weapon = findHand(withInfected, 'we-050');
    const next = explore(withInfected, 0, weapon);
    // HUNK's max HP is 90; the hit is HELD at pre-damage Health while he decides.
    expect(next.seats[0]?.hp).toBe(90);
    const promptId = findPrompt(next, 'hunkDamageReduction');
    const accepted = choose(next, 0, promptId, 0);
    expect(accepted.seats[0]?.hp).toBe(90 - 40);
    expect(accepted.seats[0]?.discard.some(id => accepted.cards[id]?.cardId === 'am-005')).toBe(true);
    const declined = choose(next, 0, promptId, 1);
    expect(declined.seats[0]?.hp).toBe(90 - 60);
  });

  it('CH-046 Claire: -1 Buy for -10 Ammo Requirement this turn', () => {
    const s = mercGame('ch-046');
    const next = startTurn(s);
    const promptId = findPrompt(next, 'claireBuyForAmmo');
    const yes = choose(next, 0, promptId, 0);
    expect(yes.seats[0]?.buysLeft).toBe(0);
    expect(yes.seats[0]?.allWeaponsAmmoDiscountThisTurn).toBe(10);
    const no = choose(next, 0, promptId, 1);
    expect(no.seats[0]?.buysLeft).toBe(1);
    expect(no.seats[0]?.allWeaponsAmmoDiscountThisTurn).toBeUndefined();
  });

  it('CH-047 Chris: on defeat, may trash a card from discard or hand', () => {
    const s = mercGame('ch-047');
    const withInfected = mansionTop(s, 'ma-073'); // hp 10
    const weapon = findHand(withInfected, 'we-049');
    const next = explore(withInfected, 0, weapon);
    const promptId = findPrompt(next, 'chrisTrashDiscardOrHand');
    const trashed = choose(next, 0, promptId, 0);
    const removedId = next.prompts.find(p => p.id === promptId)?.options[0];
    expect(removedId).toBeDefined();
    expect(trashed.removed).not.toContain(removedId);
    expect(Object.values(trashed.marketPiles).some(p => p.cards.includes(removedId!))).toBe(true);
  });

  it('CH-048 Jill: choose a player; their weapons cost +10 Ammo next turn', () => {
    const s = mercGame('ch-048');
    const next = applyAction(tune(s, { level: 1 }), { type: 'useCharacterAbility', seat: 0, abilityIndex: 0 });
    const promptId = findPrompt(next, 'jillAmmoIncrease');
    const chosen = choose(next, 0, promptId, 0);
    expect(chosen.seats[1]?.ammoReqIncreaseNextTurn).toBe(10);
    const seat1Turn = startTurn({ ...chosen, activeSeat: 1 });
    expect(seat1Turn.seats[1]?.ammoReqIncreaseThisTurn).toBe(10);
    expect(seat1Turn.seats[1]?.ammoReqIncreaseNextTurn).toBeUndefined();
  });

  it('CH-049 Wesker: the -10-per-card reduction is a CHOICE', () => {
    const s = mercGame('ch-049');
    const withInfected = mansionTop(s, 'ma-078'); // attack 60
    const extra1 = addCard(withInfected, 0, 'am-005');
    const weapon = findHand(extra1, 'we-050');
    const next = explore(extra1, 0, weapon);
    // Held at his max HP (110) while he decides; hand after the weapon leaves
    // is 5 cards, so the offer is -50.
    expect(next.seats[0]?.hp).toBe(110);
    const promptId = findPrompt(next, 'weskerDamageReduction');
    const accepted = choose(next, 0, promptId, 0); // 60 - 50 = 10
    expect(accepted.seats[0]?.hp).toBe(100);
    const declined = choose(next, 0, promptId, 1);
    expect(declined.seats[0]?.hp).toBe(50);
  });

  it('CH-050 Rebecca: on buy, may move the bought card to another player\'s discard', () => {
    const s = mercGame('ch-050');
    const tuned = tune(s, { turnGold: 100 });
    const next = applyAction(tuned, { type: 'buy', seat: 0, pileId: 'am10' });
    const promptId = findPrompt(next, 'rebeccaBuyRedirect');
    const boughtId = (next.prompts.find(p => p.id === promptId)?.payload?.instanceId) as string;
    const redirected = choose(next, 0, promptId, 0);
    expect(redirected.seats[0]?.discard).not.toContain(boughtId);
    expect(redirected.seats[1]?.discard).toContain(boughtId);
  });

  it('CH-051 Barry: chain-defeats lower-HP infected from the Mansion top', () => {
    const s = mercGame('ch-051');
    // Top: ma-073 (hp 10), then ma-077 (hp 5) — the chain must defeat both.
    const withTop = mansionTop(mansionTop(s, 'ma-077'), 'ma-073');
    const weapon = findHand(withTop, 'we-049');
    const next = explore(withTop, 0, weapon);
    expect(next.seats[0]?.attached.length).toBe(2);
    expect(next.seats[0]?.decorations).toBe(10 + 1 + 3);
  });
});

// ---------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------

describe('Mercenaries weapons', () => {
  it('WE-043 Ibex Standard: pay 20 Ammo for +10 Damage', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-043');
    const tuned = tune(withWeapon, { turnAmmo: 30 });
    const weapon = findHand(tuned, 'we-043');
    const next = applyAction(tuned, { type: 'useWeaponAbility', seat: 0, instanceId: weapon });
    expect(next.seats[0]?.turnAmmo).toBe(10);
    expect(next.seats[0]?.weaponDamageBonusById?.[weapon]).toBe(10);
    expect(validateAction(next, { type: 'useWeaponAbility', seat: 0, instanceId: weapon }).ok).toBe(false);
  });

  it('WE-045 Custom Full-Bore Machine Gun: +1 XP on defeat', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-045');
    const withInfected = mansionTop(withWeapon, 'ma-073'); // hp 10
    const weapon = findHand(withInfected, 'we-045');
    const next = explore(withInfected, 0, weapon);
    expect(next.seats[0]?.xp).toBe(2); // +1 explore, +1 weapon
  });

  it('WE-046 Custom Lightning Hawk: remove XP for +10 Damage per XP', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-046');
    const tuned = tune(withWeapon, { xp: 3 });
    const weapon = findHand(tuned, 'we-046');
    const next = applyAction(tuned, { type: 'useWeaponAbility', seat: 0, instanceId: weapon });
    const promptId = findPrompt(next, 'we046ChooseAmount');
    const resolved = choose(next, 0, promptId, 2); // remove 3 XP
    expect(resolved.seats[0]?.xp).toBe(0);
    expect(resolved.seats[0]?.weaponDamageBonusById?.[weapon]).toBe(30);
  });

  it('WE-047 Custom Bolt-Action Rifle: +10 Damage with 3+ XP', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-047');
    const tuned = tune(withWeapon, { xp: 3 });
    const weapon = findHand(tuned, 'we-047');
    expect(exploreDamage(tuned, 0, [weapon])).toBe(50);
    const lowXp = tune(withWeapon, { xp: 2 });
    expect(exploreDamage(lowXp, 0, [weapon])).toBe(40);
  });

  it('WE-048 Hunting Bow: +10 Damage with no Actions in the Play Area; blocks Actions', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-048');
    const tuned = tune(withWeapon, {});
    const weapon = findHand(tuned, 'we-048');
    expect(exploreDamage(tuned, 0, [weapon])).toBe(30);
    // With an Action in the play area, no bonus.
    const withAction = addCard(tuned, 0, 'ac-046', 'playArea');
    expect(exploreDamage(withAction, 0, [weapon])).toBe(20);
    // While the bow is in the play area, playing Actions is rejected.
    const bowInPlay = {
      ...tuned,
      seats: tuned.seats.map((p, i) => (i === 0
        ? { ...p, playArea: [weapon], hand: p.hand.filter(id => id !== weapon) }
        : p)),
    };
    const withActionCard = addCard(bowInPlay, 0, 'ac-046');
    const actionId = withActionCard.seats[0]?.hand.find(id => withActionCard.cards[id]?.cardId === 'ac-046');
    expect(actionId).toBeDefined();
    expect(validateAction(withActionCard, { type: 'playActionCard', seat: 0, instanceId: actionId as string }).ok).toBe(false);
  });

  it('WE-049 Custom Standard Sidearm: +10 Damage, Trashed at end of turn', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-049');
    const tuned = tune(withWeapon, {});
    const weapon = findHand(tuned, 'we-049');
    const next = applyAction(tuned, { type: 'useWeaponAbility', seat: 0, instanceId: weapon });
    expect(next.seats[0]?.weaponDamageBonusById?.[weapon]).toBe(10);
    expect(next.seats[0]?.trashAtEndOfTurn).toContain(weapon);
    const ended = applyAction(next, { type: 'endTurn', seat: 0 });
    expect(ended.removed).not.toContain(weapon);
    expect(Object.values(ended.marketPiles).some(p => p.cards.includes(weapon))).toBe(true);
  });

  it('WE-049 trashed at end of turn leaves the Inventory (and a downed seat) too', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-049', 'inventory');
    const weapon = withWeapon.seats[0]?.inventory.find(id => withWeapon.cards[id]?.cardId === 'we-049');
    expect(weapon).toBeDefined();
    const armed = tune(withWeapon, { trashAtEndOfTurn: [weapon as string] });
    const ended = applyAction(armed, { type: 'endTurn', seat: 0 });
    expect(ended.seats[0]?.inventory).not.toContain(weapon);
    expect(Object.values(ended.marketPiles).flatMap(p => p.cards).filter(id => id === weapon)).toHaveLength(1);

    // A downed seat skips the refill, but the "Trash at the end of the turn"
    // still removes the card from its Inventory exactly once.
    const downed = tune(withWeapon, { trashAtEndOfTurn: [weapon as string], downed: true, hp: 0 });
    const endedDowned = applyAction(downed, { type: 'endTurn', seat: 0 });
    expect(endedDowned.seats[0]?.inventory).not.toContain(weapon);
    expect(Object.values(endedDowned.marketPiles).flatMap(p => p.cards).filter(id => id === weapon)).toHaveLength(1);
  });

  it('WE-049 trashed at end of turn leaves an attachment (and the pile) exactly once', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-049', 'inventory');
    const weapon = withWeapon.seats[0]?.inventory.find(id => withWeapon.cards[id]?.cardId === 'we-049') as string;
    // The Weapon moved to the seat's attachments before the trashed turn ended.
    const attached = tune(withWeapon, {
      attached: [weapon],
      inventory: (withWeapon.seats[0]?.inventory ?? []).filter(id => id !== weapon),
      trashAtEndOfTurn: [weapon],
    });
    const ended = applyAction(attached, { type: 'endTurn', seat: 0 });
    expect(ended.seats[0]?.attached).not.toContain(weapon);
    const occurrences = [
      ...ended.seats.flatMap(p => [...p.hand, ...p.inventory, ...p.discard, ...p.playArea, ...p.attached]),
      ...Object.values(ended.marketPiles).flatMap(p => p.cards),
      ...ended.mansionDeck,
      ...ended.removed,
    ].filter(id => id === weapon);
    expect(occurrences).toHaveLength(1);
    expect(Object.values(ended.marketPiles).flatMap(p => p.cards)).toContain(weapon);
  });

  it('WE-050 Reliable Blade: on defeat, optional +10 Gold and Trash at end of turn', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-050');
    const withInfected = mansionTop(withWeapon, 'ma-073'); // hp 10
    const weapon = findHand(withInfected, 'we-050');
    const tuned = tune(withInfected, { turnGold: 0, weaponDamageBonusThisTurn: 5 }); // 5 + 5 = 10 damage
    const next = explore(tuned, 0, weapon);
    const promptId = findPrompt(next, 'we050Choose');
    const yes = choose(next, 0, promptId, 0);
    expect(yes.seats[0]?.turnGold).toBe(10);
    expect(yes.seats[0]?.trashAtEndOfTurn).toContain(weapon);
  });

  it('WE-050 choice that resolves after the Weapon changed hands grants Gold without a stale trash', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-050');
    const withInfected = mansionTop(withWeapon, 'ma-073');
    const weapon = findHand(withInfected, 'we-050');
    const tuned = tune(withInfected, { turnGold: 0, weaponDamageBonusThisTurn: 5 });
    const next = explore(tuned, 0, weapon);
    const promptId = findPrompt(next, 'we050Choose');
    // The Weapon left seat 0 before the "Yes/No" choice resolved.
    const moved: GameState = {
      ...next,
      seats: next.seats.map((p, i) => {
        if (i === 0) {
          return {
            ...p,
            hand: p.hand.filter(id => id !== weapon),
            inventory: p.inventory.filter(id => id !== weapon),
            discard: p.discard.filter(id => id !== weapon),
            playArea: p.playArea.filter(id => id !== weapon),
          };
        }
        return i === 1 ? { ...p, inventory: [...p.inventory, weapon] } : p;
      }),
    };
    const yes = choose(moved, 0, promptId, 0);
    expect(yes.seats[0]?.turnGold).toBe(10);
    expect(yes.seats[0]?.trashAtEndOfTurn ?? []).not.toContain(weapon);
  });

  it('a stale trash-at-end-of-turn id is ignored and cleared instead of duplicating the card', () => {
    // Simulate seat 0 still carrying a WE-050 id after the card moved to
    // seat 1 (the delayed-prompt case): only the owner may trash it.
    const withWeapon = addCard(mercGame('ch-044'), 1, 'we-050', 'inventory');
    const weapon = withWeapon.seats[1]?.inventory.find(id => withWeapon.cards[id]?.cardId === 'we-050') as string;
    const stale = tune(withWeapon, { trashAtEndOfTurn: [weapon] });
    const ended = applyAction(stale, { type: 'endTurn', seat: 0 });
    expect(ended.seats[1]?.inventory).toContain(weapon);
    expect(ended.removed).not.toContain(weapon);
    expect(Object.values(ended.marketPiles).flatMap(p => p.cards).filter(id => id === weapon)).toHaveLength(0);
    expect(ended.seats[0]?.trashAtEndOfTurn).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

describe('Mercenaries actions', () => {
  it('AC-042 Fight or Flight: reactive trash moves a stronger Infected to the bottom', () => {
    const s = mercGame('ch-044');
    const withCard0 = addCard(s, 1, 'ac-042'); // seat 1 holds it
    const withInfected = mansionTop(withCard0, 'ma-078'); // hp 80 > hero hp 50
    const weapon = findHand(withInfected, 'we-050');
    const tuned = tune(withInfected, { hp: 50 });
    const next = explore(tuned, 0, weapon);
    const promptId = findPrompt(next, 'fightOrFlight');
    const resolved = choose(next, 1, promptId, 0); // trash it
    // The explore is cancelled: no damage, the Infected goes to the bottom.
    expect(resolved.seats[0]?.hp).toBe(50);
    expect(resolved.mansionDeck.some(id => resolved.cards[id]?.cardId === 'ma-078')).toBe(true);
    expect(resolved.removed.some(id => resolved.cards[id]?.cardId === 'ac-042')).toBe(true);
  });

  it('AC-042: declining trashes nothing and resolves the Explore normally', () => {
    const s = mercGame('ch-044');
    const withCard0 = addCard(s, 1, 'ac-042');
    const withInfected = mansionTop(withCard0, 'ma-078'); // hp 80 > hero hp 50
    const weapon = findHand(withInfected, 'we-050');
    const tuned = tune(withInfected, { hp: 50 });
    const next = explore(tuned, 0, weapon);
    const promptId = findPrompt(next, 'fightOrFlight');
    const declineIndex = next.prompts.find(p => p.id === promptId)?.options.indexOf('Decline') ?? -1;
    const resolved = choose(next, 1, promptId, declineIndex);
    expect(resolved.removed).not.toContain('Decline');
    expect(resolved.seats[1]?.hand.some(id => resolved.cards[id]?.cardId === 'ac-042')).toBe(true);
    // Declining means the Explore is NOT cancelled: the stronger Infected
    // deals its Damage instead of being moved to the bottom.
    expect(resolved.seats[0]?.hp).toBeLessThan(50);
    // ...and no instance may vanish from every zone (the cancelled-explore
    // snapshot must not clobber the exploring seat's current cards).
    const inZones = new Set<string>([
      ...resolved.seats.flatMap(p => [...p.hand, ...p.inventory, ...p.discard, ...p.playArea, ...p.attached, ...(p.partnerAttached ?? [])]),
      ...Object.values(resolved.marketPiles).flatMap(p => p.cards),
      ...resolved.mansionDeck,
      ...resolved.removed,
    ]);
    const orphans = Object.keys(resolved.cards).filter(id =>
      resolved.cardDefs[resolved.cards[id]?.cardId ?? '']?.type !== 'character' && !inZones.has(id));
    expect(orphans).toEqual([]);
  });

  it('AC-018 Uroboros Injection: covered in uroborosInjection.test.ts (alliance card)', () => {
    // ac-018 lives in the Alliance set, so it needs a fixture that registers it.
  });

  it('AC-043 The Mercenaries: discard a weapon from another player\'s hand for +X damage', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-043');
    const withVictimWeapon = addCard(withAction, 1, 'we-044'); // damage 30
    const tuned = tune(withVictimWeapon, { actionsLeft: 1, weaponDamageBonusThisTurn: 0 });
    const action = findHand(tuned, 'ac-043');
    let next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    const p1 = findPrompt(next, 'ac043ChoosePlayer');
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ac043ChooseWeapon');
    const weaponPrompt = next.prompts.find(p => p.payload?.kind === 'ac043ChooseWeapon');
    const victimWeapon = weaponPrompt?.options.find(id => next.cards[id]?.cardId === 'we-044');
    const victimIndex = weaponPrompt?.options.indexOf(victimWeapon as string) ?? 0;
    next = choose(next, 0, p2, victimIndex);
    expect(next.seats[0]?.weaponDamageBonusThisTurn).toBe(30);
    expect(next.seats[1]?.hand).not.toContain(victimWeapon);
    expect(next.seats[1]?.discard).toContain(victimWeapon);
  });

  it('AC-044 Boundless Battlefield: discard 2 then trash 1', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-044');
    const withCards = addCard(addCard(withAction, 0, 'am-005'), 0, 'am-005');
    const tuned = tune(withCards, { actionsLeft: 1 });
    const action = findHand(tuned, 'ac-044');
    let next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    const p1 = findPrompt(next, 'ac044Discard');
    const first = next.prompts.find(p => p.payload?.kind === 'ac044Discard')?.options[0];
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ac044Discard');
    next = choose(next, 0, p2, 0);
    const p3 = findPrompt(next, 'ac044Trash');
    const third = next.prompts.find(p => p.payload?.kind === 'ac044Trash')?.options[0];
    next = choose(next, 0, p3, 0);
    expect(next.seats[0]?.hand).not.toContain(first);
    expect(next.seats[0]?.hand).not.toContain(third);
    expect(next.removed).not.toContain(third);
    expect(Object.values(next.marketPiles).some(p => p.cards.includes(third!))).toBe(true);
  });

  it('AC-045 Coup de Grâce: +10 per 5 XP, max +20', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-045');
    const withWeapon = addCard(withAction, 0, 'we-049');
    const tuned = tune(withWeapon, { actionsLeft: 1, xp: 12 });
    const action = findHand(tuned, 'ac-045');
    let next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    const p1 = findPrompt(next, 'ac045ChooseWeapon');
    const weapon = next.prompts.find(p => p.payload?.kind === 'ac045ChooseWeapon')?.options[0];
    next = choose(next, 0, p1, 0);
    expect(next.seats[0]?.pendingCoupDeGrace?.amount).toBe(20);
    expect(exploreDamage(next, 0, [weapon as string])).toBe(10 + 20);
  });

  it('AC-046 Melee: +10 Damage this turn', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-046');
    const tuned = tune(withAction, { actionsLeft: 1 });
    const action = findHand(tuned, 'ac-046');
    const next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    expect(next.seats[0]?.weaponDamageBonusThisTurn).toBe(10);
  });

  it('AC-047 Anticipation: trash 2 same-type cards for +20 Gold', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-047');
    const withCards = addCard(addCard(withAction, 0, 'am-005'), 0, 'am-005');
    const tuned = tune(withCards, { actionsLeft: 1, turnGold: 0 });
    const action = findHand(tuned, 'ac-047');
    let next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    const p1 = findPrompt(next, 'ac047ChooseFirst');
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ac047ChooseSecond');
    next = choose(next, 0, p2, 0);
    // +20 from Anticipation itself, plus 2 x +10 because both trashed cards
    // are AM-005 and each one's "When you Trash this card" ability also fires.
    expect(next.seats[0]?.turnGold).toBe(40);
  });

  it('AC-048 Backstab: on explore, the target moves 1 XP and discards', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-048');
    const tuned = tune(withAction, { actionsLeft: 1 });
    const action = findHand(tuned, 'ac-048');
    let next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    const p1 = findPrompt(next, 'ac048ChoosePlayer');
    next = choose(next, 0, p1, 0);
    expect(next.seats[0]?.pendingBackstab?.targetSeat).toBe(1);
    // Give seat 1 a Skill with XP.
    const skillId = 'sk-011#1';
    const withSkill: GameState = {
      ...next,
      cards: { ...next.cards, [skillId]: { instanceId: skillId, cardId: 'sk-011', xp: 2, location: { zone: 'skillArea', index: 0, seat: 1 } } },
      seats: next.seats.map((p, i) => (i === 1 ? { ...p, skills: [skillId] } : p)),
    };
    const weapon = findHand(withSkill, 'we-050');
    next = explore(withSkill, 0, weapon);
    const p2 = findPrompt(next, 'backstabChooseSkill');
    next = choose(next, 1, p2, 0);
    expect(next.seats[0]?.xp).toBe(2); // +1 explore, +1 from the target's Skill
    expect((next.cards[skillId]?.xp ?? 0)).toBe(1);
    const p3 = findPrompt(next, 'backstabDiscard');
    next = choose(next, 1, p3, 0);
    expect(next.seats[1]?.hand.length).toBe(4);
  });

  it('AC-049 Battle Hardened: hand to inventory bottom, draw same, optional XP for a card', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-049');
    const tuned = tune(withAction, { actionsLeft: 1, xp: 1 });
    const action = findHand(tuned, 'ac-049');
    let next = applyAction(tuned, { type: 'playActionCard', seat: 0, instanceId: action });
    const p1 = findPrompt(next, 'ac049Move');
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ac049Move');
    const doneIndex = next.prompts.find(p => p.payload?.kind === 'ac049Move')?.options.indexOf('DONE') ?? 0;
    next = choose(next, 0, p2, doneIndex); // DONE
    // The moved card went to the inventory bottom and was redrawn (hand size
    // is unchanged by the move+draw pair).
    expect(next.seats[0]?.hand.length).toBe(5);
    const p3 = findPrompt(next, 'ac049RemoveXp');
    next = choose(next, 0, p3, 0); // Yes
    expect(next.seats[0]?.xp).toBe(0);
    expect(next.seats[0]?.hand.length).toBe(6);
  });

  it('AC-050 Resuscitate: trash to set a lethal-hit Character to 10 HP', () => {
    const s = mercGame('ch-044');
    const withCard0 = addCard(s, 0, 'ac-050');
    const withInfected = mansionTop(withCard0, 'ma-078'); // attack 60
    const tuned = tune(withInfected, { hp: 50 });
    const weapon = findHand(tuned, 'we-050');
    const next = explore(tuned, 0, weapon);
    const promptId = findPrompt(next, 'resuscitate');
    const saved = choose(next, 0, promptId, 0); // trash the Resuscitate
    expect(saved.seats[0]?.hp).toBe(10);
    expect(saved.removed.some(id => saved.cards[id]?.cardId === 'ac-050')).toBe(true);
  });

  it('AC-051 Tear Gas: discard inventory until a Weapon, +10 Damage per card', () => {
    const s = mercGame('ch-044');
    const withAction = addCard(s, 0, 'ac-051');
    const ammo1 = nextId('am-005');
    const ammo2 = nextId('am-005');
    const knife = nextId('we-050');
    const tuned = tune(withAction, {
      actionsLeft: 1,
      inventory: [ammo1, ammo2, knife],
    });
    const withInv: GameState = {
      ...tuned,
      cards: {
        ...tuned.cards,
        [ammo1]: { instanceId: ammo1, cardId: 'am-005', location: { zone: 'inventory', index: 0, seat: 0 } },
        [ammo2]: { instanceId: ammo2, cardId: 'am-005', location: { zone: 'inventory', index: 1, seat: 0 } },
        [knife]: { instanceId: knife, cardId: 'we-050', location: { zone: 'inventory', index: 2, seat: 0 } },
      },
    };
    const action = findHand(withInv, 'ac-051');
    const next = applyAction(withInv, { type: 'playActionCard', seat: 0, instanceId: action });
    expect(next.seats[0]?.inventory).toEqual([]);
    expect(next.seats[0]?.discard).toEqual(expect.arrayContaining([ammo1, ammo2, knife]));
    expect(next.seats[0]?.weaponDamageBonusThisTurn).toBe(30);
  });
});

// ---------------------------------------------------------------------------
// Infected
// ---------------------------------------------------------------------------

describe('Mercenaries infected', () => {
  it('MA-073 Town Majini: on defeat, another player gains 1 Ammo x10', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-073');
    const weapon = findHand(withInfected, 'we-049');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma073ChoosePlayer');
    next = choose(next, 0, p1, 0);
    expect(next.seats[1]?.discard.some(id => next.cards[id]?.cardId === 'am-005')).toBe(true);
  });

  it('MA-074 Town Majini (Shovel): on defeat, a player trashes a hand card for Ammo x10', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-047'); // damage 40
    const withInfected = mansionTop(withWeapon, 'ma-074'); // hp 20
    const weapon = findHand(withInfected, 'we-047');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma074ChoosePlayer');
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ma074ChooseHandCard');
    const card = next.prompts.find(p => p.payload?.kind === 'ma074ChooseHandCard')?.options[0];
    next = choose(next, 0, p2, 0);
    expect(next.removed).not.toContain(card);
    expect(Object.values(next.marketPiles).some(p => p.cards.includes(card!))).toBe(true);
    expect(next.seats[1]?.hand.some(id => next.cards[id]?.cardId === 'am-005')).toBe(true);
  });

  it('MA-075 Giant Majini: not defeated with < 18 piles reduces all max HP', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-075'); // hp 50, attack 30
    const weapon = findHand(withInfected, 'we-050'); // damage 5
    // Empty most piles so the "18 piles" condition fails.
    const empties = Object.fromEntries(
      Object.entries(withInfected.marketPiles).filter(([id]) => id !== 'am10').map(([id]) => [id, { ...withInfected.marketPiles[id]!, cards: [] }]),
    );
    const thinned = { ...withInfected, marketPiles: { ...withInfected.marketPiles, ...empties } };
    const next = explore(thinned, 0, weapon);
    expect(next.seats[0]?.maxHp).toBe(80);
    expect(next.seats[1]?.maxHp).toBe(70);
  });

  it('MA-076 Base Majini (Gun): on reveal, each player removes 1 XP on a Skill', () => {
    const s = mercGame('ch-044');
    const skillId = 'sk-011#1';
    const withSkill: GameState = {
      ...s,
      cards: { ...s.cards, [skillId]: { instanceId: skillId, cardId: 'sk-011', xp: 2, location: { zone: 'skillArea', index: 0, seat: 0 } } },
      seats: s.seats.map((p, i) => (i === 0 ? { ...p, skills: [skillId] } : p)),
    };
    const withInfected = mansionTop(withSkill, 'ma-076');
    const weapon = findHand(withInfected, 'we-050');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma076RemoveSkillXp');
    next = choose(next, 0, p1, 0);
    expect(next.cards[skillId]?.xp).toBe(1);
  });

  it('MA-077 Chicken: worth 0 Decorations while in a Combo Pile by itself', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-077'); // hp 5
    const weapon = findHand(withInfected, 'we-050'); // damage 5
    const next = explore(withInfected, 0, weapon);
    // The starting Reliable Blade triggers its on-defeat prompt; decline it.
    const bladePrompt = findPrompt(next, 'we050Choose');
    const afterBlade = choose(next, 0, bladePrompt, 1);
    expect(afterBlade.seats[0]?.attached.length).toBe(1);
    expect(afterBlade.seats[0]?.decorations).toBe(10); // lone MA-077 adds 0
    // Attaching a second Infected restores MA-077's 3 Decorations.
    const withSecond = mansionTop(tune(afterBlade, { exploresLeft: 2 }), 'ma-073'); // hp 10
    const weapon2 = findHand(withSecond, 'we-049'); // damage 10
    const after = explore(withSecond, 0, weapon2);
    expect(after.seats[0]?.decorations).toBe(10 + 3 + 1);
  });

  it('MA-078 Red Executioner: not defeated moves the highest-decoration attached to the bottom and shuffles back', () => {
    const s = mercGame('ch-044');
    const trophyId = nextId('ma-073');
    const withTrophy: GameState = {
      ...s,
      cards: { ...s.cards, [trophyId]: { instanceId: trophyId, cardId: 'ma-073', location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: s.seats.map((p, i) => (i === 0 ? { ...p, attached: [trophyId] } : p)),
    };
    const withInfected = mansionTop(withTrophy, 'ma-078'); // hp 80
    const weapon = findHand(withInfected, 'we-050');
    const next = explore(withInfected, 0, weapon);
    expect(next.seats[0]?.attached).not.toContain(trophyId);
    expect(next.mansionDeck).toContain(trophyId);
    expect(next.seats[0]?.decorations).toBe(10 - 1); // the moved Infected's reward is lost
    expect(next.mansionDeck.some(id => next.cards[id]?.cardId === 'ma-078')).toBe(true);
  });

  it('MA-078 Red Executioner: a MULTI-explore shuffles it back once and still drops the trophy', () => {
    // Regression (soak alliance/2): the multi-explore caller used to shuffle
    // MA-078 back a SECOND time — the effect already did it — leaving two copies
    // of the same instance in the deck; and newPlayer was built from the
    // pre-explore seat, so the bottomed trophy was still attached as well as in
    // the Mansion.
    const s = mercGame('ch-044');
    const trophyId = nextId('ma-073');
    const withTrophy: GameState = {
      ...s,
      cards: { ...s.cards, [trophyId]: { instanceId: trophyId, cardId: 'ma-073', location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: s.seats.map((p, i) => (i === 0 ? { ...p, attached: [trophyId] } : p)),
    };
    // MA-078 on top with another infected under it, so exploreCount 2 reveals
    // both. Neither is defeated (combined 120 HP vs we-050's damage), so MA-078's
    // not-defeated effect fires.
    const withInfected = mansionTop(mansionTop(withTrophy, 'ma-079'), 'ma-078');
    const before = withInfected.mansionDeck.filter(id => withInfected.cards[id]?.cardId === 'ma-078').length;
    const weapon = findHand(withInfected, 'we-050');
    const next = applyAction(tune(withInfected, { turnAmmo: 200, exploresLeft: 2 }), {
      type: 'explore', seat: 0, weapons: [weapon], exploreCount: 2,
    });
    // MA-078 was revealed once and shuffled back ONCE, so the deck holds exactly
    // as many copies as before the explore. The bug added a second copy (the
    // disposition pass bottomed it AND the effect shuffled it back).
    expect(next.mansionDeck.filter(id => next.cards[id]?.cardId === 'ma-078')).toHaveLength(before);
    // The trophy left the Combo Pile (and its Decoration Reward with it).
    expect(next.mansionDeck).toContain(trophyId);
    expect(next.seats[0]?.attached).not.toContain(trophyId);
    expect(next.seats[0]?.decorations).toBe(10 - 1);
  });

  it('MA-079 Big Man Majini: not defeated, the exploring player gains 2 Ammo x10', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-079'); // hp 40
    const weapon = findHand(withInfected, 'we-050');
    const next = explore(withInfected, 0, weapon);
    const ammo = next.seats[0]?.discard.filter(id => next.cards[id]?.cardId === 'am-005') ?? [];
    expect(ammo.length).toBeGreaterThanOrEqual(2);
  });

  it('MA-080 Chainsaw Majini: lowest-decoration players may move discard to the highest', () => {
    const s = mercGame('ch-044');
    const discardCard = nextId('am-005');
    const tuned = tune(s, { decorations: 0, discard: [discardCard] });
    const withDiscard: GameState = {
      ...tuned,
      cards: { ...tuned.cards, [discardCard]: { instanceId: discardCard, cardId: 'am-005', location: { zone: 'discard', index: 0, seat: 0 } } },
      seats: tuned.seats.map((p, i) => (i === 1 ? { ...p, decorations: 10 } : p)),
    };
    const withInfected = mansionTop(withDiscard, 'ma-080');
    const weapon = findHand(withInfected, 'we-050');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma080ChooseCard');
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ma080ChooseTarget');
    next = choose(next, 0, p2, 0);
    expect(next.seats[0]?.discard).not.toContain(discardCard);
    expect(next.seats[1]?.discard).toContain(discardCard);
  });

  it('MA-081 Los Illuminados (Shield): zeroes the lowest-Ammo-Req weapon used', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-081'); // hp 30
    const weapon = findHand(withInfected, 'we-049'); // ammoReq 20
    const knife = findHand(withInfected, 'we-050'); // ammoReq 0
    const next = applyAction(tune(withInfected, { turnAmmo: 200 }), { type: 'explore', seat: 0, weapons: [weapon, knife], exploreCount: 1 });
    // The knife (lowest ammo req) deals 0; the sidearm deals 10 -> not defeated.
    expect(next.seats[0]?.hp).toBe(100 - 10);
  });

  it('MA-082 J.J.: not defeated trashes the top 2 inventory cards', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-082'); // hp 50
    const weapon = findHand(withInfected, 'we-050');
    const next = explore(withInfected, 0, weapon);
    expect(next.seats[0]?.inventory.length).toBe(3);
  });

  it('MA-083 Los Ganados (Male): +10 Health per same-name attached', () => {
    const s = mercGame('ch-044');
    const attachedId = nextId('ma-083');
    const withAttached: GameState = {
      ...s,
      cards: { ...s.cards, [attachedId]: { instanceId: attachedId, cardId: 'ma-083', location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: s.seats.map((p, i) => (i === 0 ? { ...p, attached: [attachedId] } : p)),
    };
    const withInfected = mansionTop(withAttached, 'ma-083'); // hp 10 + 10 = 20
    const weapon = findHand(withInfected, 'we-049'); // damage 10
    const next = explore(withInfected, 0, weapon);
    // 10 damage < 20 hp -> not defeated, takes 15 attack
    expect(next.seats[0]?.hp).toBe(85);
  });

  it('MA-084 Los Ganados (Female): +5 Health per Infected attached to the explorer', () => {
    const s = mercGame('ch-044');
    const attachedId = nextId('ma-073');
    const withAttached: GameState = {
      ...s,
      cards: { ...s.cards, [attachedId]: { instanceId: attachedId, cardId: 'ma-073', location: { zone: 'attached', index: 0, seat: 0 } } },
      seats: s.seats.map((p, i) => (i === 0 ? { ...p, attached: [attachedId] } : p)),
    };
    const withInfected = mansionTop(withAttached, 'ma-084'); // hp 10 + 5 = 15
    const weapon = findHand(withInfected, 'we-049'); // damage 10
    const next = explore(withInfected, 0, weapon);
    expect(next.seats[0]?.hp).toBe(90);
  });

  it('MA-085 Adjule: -10 Damage when the explorer has 3+ XP', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-085'); // hp 25, attack 20
    const weapon = findHand(withInfected, 'we-050'); // damage 5
    const tuned = tune(withInfected, { xp: 3 });
    const next = explore(tuned, 0, weapon);
    expect(next.seats[0]?.hp).toBe(100 - 10);
  });

  it('MA-086 Los Illuminados (Scythe): each player passes a hand card left', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-086');
    const weapon = findHand(withInfected, 'we-050');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma086PassCard');
    const passed = next.prompts.find(p => p.payload?.kind === 'ma086PassCard')?.options[0];
    next = choose(next, 0, p1, 0);
    expect(next.seats[0]?.hand).not.toContain(passed);
    expect(next.seats[1]?.hand).toContain(passed);
  });

  it('MA-088 Tribal Majini (Bow): on defeat, move a resource card to an opponent\'s discard', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-047'); // damage 40
    const withInfected = mansionTop(withWeapon, 'ma-088'); // hp 15
    const weapon = findHand(withInfected, 'we-047');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma088ChooseCard');
    const card = next.prompts.find(p => p.payload?.kind === 'ma088ChooseCard')?.options[0];
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ma088ChooseTarget');
    next = choose(next, 0, p2, 0);
    expect(next.seats[1]?.discard).toContain(card);
  });

  it('MA-089 Tribal Majini (Oil Pot): on reveal, each player removes a resource pile top', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-089');
    const weapon = findHand(withInfected, 'we-050');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma089RemovePileTop');
    next = choose(next, 0, p1, 0);
    expect(next.removed.length).toBeGreaterThan(0);
  });

  it('MA-090 Tribal Majini (Shield): not defeated trashes a used weapon costing 40 or less', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-049'); // cost 20
    const withInfected = mansionTop(withWeapon, 'ma-090'); // hp 25
    const weapon = findHand(withInfected, 'we-049');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma090ChooseWeapon');
    next = choose(next, 0, p1, 0);
    expect(next.removed).not.toContain(weapon);
    expect(Object.values(next.marketPiles).some(p => p.cards.includes(weapon))).toBe(true);
  });

  it('MA-092 Town Majini (Motorcycle): all players gain the lowest-cost resource', () => {
    const s = mercGame('ch-044');
    const withInfected = mansionTop(s, 'ma-092');
    const weapon = findHand(withInfected, 'we-050');
    let next = explore(withInfected, 0, weapon);
    // Two piles share the lowest cost (0), so each player is prompted to choose.
    const p1 = findPrompt(next, 'ma092ChooseCard');
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ma092ChooseCard');
    next = choose(next, 1, p2, 0);
    expect(next.seats[0]?.discard.length).toBeGreaterThan(0);
    expect(next.seats[1]?.discard.length).toBeGreaterThan(0);
  });

  it('MA-093 Los Ganados (Handscythe): on defeat, draw 1 additional card at end of turn', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-047'); // damage 40
    const withInfected = mansionTop(withWeapon, 'ma-093'); // hp 20
    const weapon = findHand(withInfected, 'we-047');
    let next = explore(withInfected, 0, weapon);
    expect(next.seats[0]?.pendingEndOfTurnDraws).toBe(1);
    next = applyAction(next, { type: 'endTurn', seat: 0 });
    expect(next.seats[0]?.hand.length).toBe(6); // 5 + 1 extra draw
  });

  it('MA-094 Los Ganados (Pitchfork): on defeat, trash a card from any discard', () => {
    const s = mercGame('ch-044');
    const discardCard = nextId('am-005');
    const tuned = tune(s, { discard: [discardCard] });
    const withDiscard: GameState = {
      ...tuned,
      cards: { ...tuned.cards, [discardCard]: { instanceId: discardCard, cardId: 'am-005', location: { zone: 'discard', index: 0, seat: 0 } } },
    };
    const withInfected = mansionTop(addCard(withDiscard, 0, 'we-047'), 'ma-094'); // hp 25
    const weapon = findHand(withInfected, 'we-047');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma094ChooseCard');
    next = choose(next, 0, p1, 0);
    expect(next.removed).not.toContain(discardCard);
    expect(Object.values(next.marketPiles).some(p => p.cards.includes(discardCard))).toBe(true);
  });

  it('MA-096 Los Illuminados (Bow): on defeat, give 20 Damage to any Character', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-047'); // damage 40
    const withInfected = mansionTop(withWeapon, 'ma-096'); // hp 30
    const weapon = findHand(withInfected, 'we-047');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma096ChooseSeat');
    next = choose(next, 0, p1, 1); // seat 1
    expect(next.seats[1]?.hp).toBe(70);
  });

  it('MA-098 Base Majini (Shield): on defeat, move a hand/discard card to another player\'s discard', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-047'); // damage 40
    const withInfected = mansionTop(withWeapon, 'ma-098'); // hp 30
    const weapon = findHand(withInfected, 'we-047');
    let next = explore(withInfected, 0, weapon);
    const p1 = findPrompt(next, 'ma098ChooseCard');
    const card = next.prompts.find(p => p.payload?.kind === 'ma098ChooseCard')?.options[0];
    next = choose(next, 0, p1, 0);
    const p2 = findPrompt(next, 'ma098ChooseTarget');
    next = choose(next, 0, p2, 0);
    expect(next.seats[1]?.discard).toContain(card);
  });
});

// ---------------------------------------------------------------------------
// Integration: enumeration + legality
// ---------------------------------------------------------------------------

describe('Mercenaries enumeration', () => {
  it('manual weapon effects are enumerated for legal use', () => {
    const s = mercGame('ch-044');
    const withWeapon = addCard(s, 0, 'we-043');
    const tuned = tune(withWeapon, { turnAmmo: 30 });
    const legal = enumerateLegalActions(tuned, 0);
    expect(legal.some(a => a.type === 'useWeaponAbility')).toBe(true);
  });

  it('Jill\'s manual ability is enumerated', () => {
    const s = mercGame('ch-048');
    const tuned = tune(s, { level: 1 });
    const legal = enumerateLegalActions(tuned, 0);
    expect(legal.some(a => a.type === 'useCharacterAbility' && a.abilityIndex === 0)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Ammunition (AM-005..AM-007) — the bonus icons PLUS each card's printed ability
// ---------------------------------------------------------------------------

describe('Mercenaries ammunition', () => {
  it('the printed text matches the card art', () => {
    const byId = new Map(MERCENARIES_CARDS.map(c => [c.id, c]));
    expect(byId.get('am-005')?.text).toBe('When you Trash this card, you get +10 Gold during this turn.');
    expect(byId.get('am-006')?.text).toBe('When you Defeat an Infected, if this Ammunition is in your Play Area, you can Trash it and gain 1 "Ammo x30". This type of effect can only be applied once during your turn.');
    expect(byId.get('am-007')?.text).toBe('At the end of your turn, if this card is in your Play Area and you did not Explore during this turn, you can move this Ammunition to the top of your Inventory.');
  });

  it('AM-005: the +10 Ammo / +10 Gold bonus icons still fire on PLAY', () => {
    const s = addCard(mercGame('ch-044'), 0, 'am-005');
    const ammo = findHand(s, 'am-005');
    const next = applyAction(tune(s, { turnAmmo: 0, turnGold: 0 }), { type: 'playAmmo', seat: 0, instanceId: ammo });
    expect(next.seats[0]?.turnAmmo).toBe(10);
    expect(next.seats[0]?.turnGold).toBe(10);
  });

  it('AM-005: trashing it pays +10 Gold to the owner', () => {
    const s = addCard(mercGame('ch-044'), 0, 'am-005');
    const ammo = findHand(s, 'am-005');
    const withPrompt: GameState = {
      ...s,
      prompts: [{ id: 'probe-trash', seat: 0, text: 'Trash a card.', options: [ammo], payload: { kind: 'trashHandCard' } }],
    };
    const next = choose(withPrompt, 0, 'probe-trash', 0);
    expect(next.removed).not.toContain(ammo);
    expect(Object.values(next.marketPiles).some(p => p.cards.includes(ammo))).toBe(true);
    expect(next.seats[0]?.turnGold).toBe(10);
  });

  it('AM-005: a card without the effect pays nothing when trashed', () => {
    const s = addCard(mercGame('ch-044'), 0, 'we-050');
    const blade = findHand(s, 'we-050');
    const withPrompt: GameState = {
      ...s,
      prompts: [{ id: 'probe-trash', seat: 0, text: 'Trash a card.', options: [blade], payload: { kind: 'trashHandCard' } }],
    };
    const next = choose(withPrompt, 0, 'probe-trash', 0);
    expect(next.removed).not.toContain(blade);
    expect(Object.values(next.marketPiles).some(p => p.cards.includes(blade))).toBe(true);
    expect(next.seats[0]?.turnGold).toBe(0);
  });
  it('AM-006: on defeating an Infected, may trash it to gain 1 Ammo x30', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-006', 'playArea');
    const withInfected = mansionTop(s, 'ma-077'); // hp 5
    const weapon = findHand(withInfected, 'we-050'); // damage 5
    let next = explore(withInfected, 0, weapon);
    next = choose(next, 0, findPrompt(next, 'we050Choose'), 1); // decline the blade
    const p = findPrompt(next, 'am006Choose');
    next = choose(next, 0, p, 0); // Yes
    expect(next.seats[0]?.playArea.some(id => next.cards[id]?.cardId === 'am-006')).toBe(false);
    expect(next.removed.some(id => next.cards[id]?.cardId === 'am-006')).toBe(false);
    expect(Object.values(next.marketPiles).some(p => p.cards.some(id => next.cards[id]?.cardId === 'am-006'))).toBe(true);
    expect(next.seats[0]?.discard.some(id => next.cards[id]?.cardId === 'am-007')).toBe(true);
    expect(next.seats[0]?.ammoX10UpgradeUsedThisTurn).toBe(true);
  });

  it('AM-006: no prompt when the Ammunition is not in the Play Area', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-006'); // hand, not play area
    const withInfected = mansionTop(s, 'ma-077');
    const weapon = findHand(withInfected, 'we-050');
    const next = explore(withInfected, 0, weapon);
    expect(next.prompts.some(x => x.payload?.kind === 'am006Choose')).toBe(false);
  });

  it('AM-006: the effect is once per turn', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-006', 'playArea');
    let st = mansionTop(s, 'ma-077');
    const weapon = findHand(st, 'we-050');
    let next = explore(st, 0, weapon);
    next = choose(next, 0, findPrompt(next, 'we050Choose'), 1);
    next = choose(next, 0, findPrompt(next, 'am006Choose'), 0);
    // A second defeat in the SAME turn must not re-offer the effect.
    next = tune(mansionTop(next, 'ma-077'), { exploresLeft: 2 });
    const weapon2 = findHand(next, 'we-049'); // damage 10
    const after = explore(next, 0, weapon2);
    expect(after.prompts.some(x => x.payload?.kind === 'am006Choose')).toBe(false);
  });

  it('AM-007: unused at end of turn, the player is ASKED before it is recycled', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-007', 'playArea');
    const ammo = s.seats[0]?.playArea.find(id => s.cards[id]?.cardId === 'am-007');
    expect(ammo).toBeDefined();
    // endTurn HOLDS: the "you can move it" choice is a prompt, not automatic.
    const held = applyAction(tune(s, { exploredOrAttackedThisTurn: false }), { type: 'endTurn', seat: 0 });
    const p = findPrompt(held, 'am007Choose');
    expect(p).toBeDefined();
    expect(held.seats[0]?.playArea).toContain(ammo);
    // Yes → top of the Inventory, which the end-of-turn draw then takes into
    // the new Hand.
    const moved = choose(held, 0, p, 0);
    expect(moved.seats[0]?.discard).not.toContain(ammo);
    expect(moved.seats[0]?.playArea).not.toContain(ammo);
    expect(moved.seats[0]?.hand).toContain(ammo);
  });

  it('AM-007: declining the prompt discards it like any unused card', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-007', 'playArea');
    const ammo = s.seats[0]?.playArea.find(id => s.cards[id]?.cardId === 'am-007');
    const held = applyAction(tune(s, { exploredOrAttackedThisTurn: false }), { type: 'endTurn', seat: 0 });
    const declined = choose(held, 0, findPrompt(held, 'am007Choose'), 1); // Leave in Play Area
    expect(declined.seats[0]?.discard).toContain(ammo);
    expect(declined.seats[0]?.playArea).not.toContain(ammo);
    expect(declined.seats[0]?.hand).not.toContain(ammo);
  });

  it('AM-007: two copies in the Play Area are asked one at a time', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-007', 'playArea');
    s = addCard(s, 0, 'am-007', 'playArea');
    const held = applyAction(tune(s, { exploredOrAttackedThisTurn: false }), { type: 'endTurn', seat: 0 });
    const first = choose(held, 0, findPrompt(held, 'am007Choose'), 0);
    // The second copy still gets its own choice rather than being moved silently.
    expect(first.prompts.some(x => x.payload?.kind === 'am007Choose')).toBe(true);
    const second = choose(first, 0, findPrompt(first, 'am007Choose'), 1);
    expect(second.prompts.some(x => x.payload?.kind === 'am007Choose')).toBe(false);
  });

  it('AM-007: after an Explore it is discarded instead', () => {
    let s = mercGame('ch-044');
    s = addCard(s, 0, 'am-007', 'playArea');
    const ammo = s.seats[0]?.playArea.find(id => s.cards[id]?.cardId === 'am-007');
    const next = applyAction(tune(s, { exploredOrAttackedThisTurn: true }), { type: 'endTurn', seat: 0 });
    expect(next.seats[0]?.discard).toContain(ammo);
    expect(next.seats[0]?.inventory[0]).not.toBe(ammo);
  });
});
