import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CUSTOM_CARDS } from '../data/custom';
import { ALL_CARDS, PREMIER_CARDS, FIRST_TIMER_PILES, STANDARD_MANSION_DECK, cardsForScenario } from '../data/cards';
import { setup, startTurn } from './game';
import { levelForDecorations } from './characters';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { characterAbilities } from './abilities';
import type { CardDef, CardInstance, GameState, MarketPile } from '../types';

/**
 * ch-006d Sherry Birkin (fan CHARACTER, CH-006 family print, 40 Health).
 *
 * L1 (0 Decorations): Sherry can't explore or use weapons; at the start of
 *   the game one random character named "Claire Redfield" becomes her
 *   partner; damage done to Claire is split with Sherry.
 * L2 (4 Decorations): once per turn, gain 1 ammo or item card of her choice
 *   from the Resource Area.
 */

let counter = 0;

function base(): GameState {
  counter += 1;
  return setup(
    {
      seed: 700 + counter,
      players: [
        { name: 'Sherry', controller: 'human', characterCardId: 'ch-006d' },
        { name: 'Foe', controller: 'human', characterCardId: 'ch-004' },
      ],
    },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
}

function addInstance(
  s: GameState,
  cardId: string,
  zone: 'hand' | 'mansionDeck',
): { state: GameState; id: string } {
  const def = [...PREMIER_CARDS, ...CUSTOM_CARDS].find(c => c.id === cardId);
  if (def === undefined) throw new Error(`unknown card ${cardId}`);
  counter += 1;
  const id = `${cardId}#z${counter}`;
  const cards: Record<string, CardInstance> = {
    ...s.cards,
    [id]: { instanceId: id, cardId, location: { zone, index: 0, seat: 0 } },
  };
  const cardDefs: Record<string, CardDef> = { ...s.cardDefs, [cardId]: def };
  return {
    state: {
      ...s,
      cards,
      cardDefs,
      ...(zone === 'mansionDeck' ? { mansionDeck: [id, ...s.mansionDeck] } : {}),
    },
    id,
  };
}

function seat0(s: GameState, patch: Partial<GameState['seats'][number]>): GameState {
  return {
    ...s,
    phase: 'main',
    activeSeat: 0,
    seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...patch } : p)),
  };
}

function findPrompt(s: GameState, kind: string) {
  return s.prompts.find(p => p.payload?.kind === kind);
}

function answer(s: GameState, kind: string, option: number | string): GameState {
  const p = findPrompt(s, kind);
  if (p === undefined) throw new Error(`no prompt ${kind} (have: ${s.prompts.map(x => x.payload?.kind).join(',')})`);
  const opt = typeof option === 'string' ? p.options.indexOf(option) : option;
  return applyAction(s, { type: 'chooseOption', seat: p.seat, promptId: p.id, option: opt });
}

describe('ch-006d Sherry Birkin data', () => {
  it('matches the print: 40 Health, gates 0 / 4, L1 partner+split, L2 resource-area gain', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'ch-006d');
    expect(def).toBeDefined();
    expect(def!.name).toBe('Sherry Birkin');
    expect(def!.type).toBe('character');
    expect(def!.set).toBe('custom');
    expect(def!.copies).toBe(1);
    expect(def!.maxHp).toBe(40);
    expect(def!.level1At).toBe(0);
    expect(def!.level2At).toBe(4);
    expect(def!.abilities).toEqual([
      { kind: 'cannotUseWeapons', level: 1 },
      { kind: 'setupNamedPartner', name: 'Claire Redfield', level: 1 },
      { kind: 'splitPartnerDamageWithMain', level: 1 },
      { kind: 'gainAmmoOrItemFromResourceArea', level: 2 },
    ]);
    expect(existsSync('src/data/CARD-ART/CH-006D.webp')).toBe(true);
  });

  it('gates L1 at 0 and L2 at 4 Decorations', () => {
    const def = CUSTOM_CARDS.find(c => c.id === 'ch-006d')!;
    expect(levelForDecorations(def.level1At, def.level2At, 0)).toBe(1);
    expect(levelForDecorations(def.level1At, def.level2At, 3)).toBe(1);
    expect(levelForDecorations(def.level1At, def.level2At, 4)).toBe(2);
  });

  it('is custom-only — the room toggle is the only way in', () => {
    expect(ALL_CARDS.some(c => c.id === 'ch-006d')).toBe(false);
    const on = cardsForScenario('firstTimer', { customCards: ['ch-006d'] });
    expect(on.some(c => c.id === 'ch-006d')).toBe(true);
    const ids = CUSTOM_CARDS.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('ch-006d setup', () => {
  it('assigns a random "Claire Redfield" Partner even without Partner Mode', () => {
    const s = base();
    const seat = s.seats[0]!;
    expect(seat.partnerInstanceId).toBeDefined();
    const partnerDef = s.cardDefs[s.cards[seat.partnerInstanceId!]!.cardId]!;
    expect(partnerDef.name).toBe('Claire Redfield');
    expect(seat.partnerHp).toBe(partnerDef.maxHp);
    expect(seat.partnerMaxHp).toBe(partnerDef.maxHp);
    // Sherry starts at L1 (0 Decorations) with 40 Health.
    expect(seat.level).toBe(1);
    expect(seat.hp).toBe(40);
  });

  it('does not let Sherry lead an Explore but lets Claire lead one', () => {
    let s = base();
    const knife = addInstance(s, 'we-004', 'hand');
    s = knife.state;
    s = seat0(s, { partnerAttached: [knife.id], exploresLeft: 1, turnAmmo: 100, actionsLeft: 1 });
    expect(characterAbilities(s, 0).some(a => a.kind === 'cannotUseWeapons')).toBe(true);

    const mainLed = validateAction(s, { type: 'explore', seat: 0, weapons: [knife.id], exploreCount: 1 });
    expect(mainLed.ok).toBe(false);

    const partnerLed = validateAction(s, { type: 'explore', seat: 0, weapons: [knife.id], exploreCount: 1, leader: 'partner' });
    expect(partnerLed.ok).toBe(true);
  });
});

describe('ch-006d split damage', () => {
  it('splits an Infected hit on Claire evenly: Claire rounds up, Sherry rounds down', () => {
    let s = base();
    const knife = addInstance(s, 'we-004', 'hand');
    s = knife.state;
    const licker = addInstance(s, 'ma-006', 'mansionDeck');
    s = licker.state;
    const partnerHpBefore = s.seats[0]!.partnerHp!;
    const mainHpBefore = s.seats[0]!.hp;
    s = seat0(s, { partnerAttached: [knife.id], exploresLeft: 1, turnAmmo: 100, actionsLeft: 1 });

    s = applyAction(s, { type: 'explore', seat: 0, weapons: [knife.id], exploreCount: 1, leader: 'partner' });

    // Licker: 30 Damage -> 15 to Claire, 15 to Sherry.
    expect(s.seats[0]!.partnerHp).toBe(partnerHpBefore - 15);
    expect(s.seats[0]!.hp).toBe(mainHpBefore - 15);
  });
});

describe('ch-006d L2 — gain 1 ammo or item card from the Resource Area', () => {
  const ABILITY_INDEX = 3;

  function leveled(): GameState {
    return seat0(base(), { level: 2, decorations: 4 });
  }

  it('offers only ammo/item pile tops and gains the chosen card to the Discard Pile', () => {
    let s = leveled();
    const before = { ...s.marketPiles };
    s = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX });
    const p = findPrompt(s, 'gainAmmoOrItemFromResourceArea');
    expect(p).toBeDefined();
    const options = p!.options.filter(o => o !== 'Decline');
    expect(options.length).toBeGreaterThan(0);
    for (const opt of options) {
      const d = s.cardDefs[s.cards[opt]?.cardId ?? ''];
      expect(['ammunition', 'item']).toContain(d?.type);
      // Every option is the TOP card of its pile.
      expect(Object.values(s.marketPiles).some(pile => pile.cards[0] === opt)).toBe(true);
    }

    const gained = options[0]!;
    const pileId = Object.entries(before).find(([, pile]) => pile.cards[0] === gained)![0];
    s = answer(s, 'gainAmmoOrItemFromResourceArea', gained);
    expect(s.seats[0]!.discard).toContain(gained);
    expect(s.marketPiles[pileId]!.cards[0]).not.toBe(gained);
    expect(s.marketPiles[pileId]!.cards).toHaveLength(before[pileId]!.cards.length - 1);
  });

  it('declining gains nothing and leaves every pile untouched', () => {
    let s = leveled();
    const pilesBefore = JSON.stringify(s.marketPiles);
    s = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX });
    expect(findPrompt(s, 'gainAmmoOrItemFromResourceArea')).toBeDefined();
    s = answer(s, 'gainAmmoOrItemFromResourceArea', 'Decline');
    expect(JSON.stringify(s.marketPiles)).toBe(pilesBefore);
    expect(findPrompt(s, 'gainAmmoOrItemFromResourceArea')).toBeUndefined();
  });

  it('is once per turn and locked before L2', () => {
    const l1 = seat0(base(), { level: 1, decorations: 0 });
    expect(validateAction(l1, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX }).ok).toBe(false);

    let s = leveled();
    expect(validateAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX }).ok).toBe(true);
    s = applyAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX });
    const p = findPrompt(s, 'gainAmmoOrItemFromResourceArea')!;
    s = answer(s, 'gainAmmoOrItemFromResourceArea', p.options[0]!);
    // Used this turn -> the log scan rejects a second activation.
    expect(validateAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX }).ok).toBe(false);
  });

  it('is illegal when no ammo or item card tops a pile', () => {
    const s0 = leveled();
    // Keep only piles whose top is a Weapon; drop the rest.
    const weaponPiles: Record<string, MarketPile> = {};
    for (const [pileId, pile] of Object.entries(s0.marketPiles)) {
      const top = pile.cards[0];
      if (top === undefined) continue;
      if (s0.cardDefs[s0.cards[top]?.cardId ?? '']?.type === 'weapon') {
        weaponPiles[pileId] = pile;
      }
    }
    expect(Object.keys(weaponPiles).length).toBeGreaterThan(0);
    const s = { ...s0, marketPiles: weaponPiles };
    expect(validateAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: ABILITY_INDEX }).ok).toBe(false);
  });
});

describe('ch-006d poison (EX-009)', () => {
  it('lethal poison downs Sherry and returns the counter to the supply', () => {
    const s0 = seat0(base(), { hp: 5, counters: ['ex-009#1'] });
    const s: GameState = {
      ...s0,
      supply: (s0.supply ?? []).filter(id => id !== 'ex-009#1'),
    };
    const next = startTurn(s);
    expect(next.seats[0]?.hp).toBe(0);
    expect(next.seats[0]?.downed).toBe(true);
    // "If the Character dies, return this card": the counter leaves Sherry
    // when she flips face-down — it must not ride through the revive.
    expect(next.seats[0]?.counters ?? []).not.toContain('ex-009#1');
    expect(next.supply).toContain('ex-009#1');
    // Her turn was consumed by the flip: play has passed to the other seat.
    expect(next.activeSeat).toBe(1);
  });

  it('non-lethal poison just deals its 5 Damage and keeps the counter', () => {
    const s0 = seat0(base(), { hp: 40, counters: ['ex-009#1'] });
    const s: GameState = {
      ...s0,
      supply: (s0.supply ?? []).filter(id => id !== 'ex-009#1'),
    };
    const next = startTurn(s);
    expect(next.seats[0]?.hp).toBe(35);
    expect(next.seats[0]?.downed).toBe(false);
    expect(next.seats[0]?.counters).toContain('ex-009#1');
    expect(next.supply).not.toContain('ex-009#1');
  });
});
