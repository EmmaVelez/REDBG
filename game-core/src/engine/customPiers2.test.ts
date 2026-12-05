import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardDef, CardInstance, GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { ammoReqForWeapon, characterAbilities, passiveDamageBonus } from './abilities';
import { CUSTOM_CARDS } from '../data/custom';
import { ALLIANCE_CARDS } from '../data/alliance';
import { FIRST_TIMER_PILES, PREMIER_CARDS, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * The two later Piers Nivans fan prints.
 *
 * b4mc-ch-021 (printed CH-011, JP 2025 "not for sale") — 70 Health, gates 4/8:
 *   L1: once per round, when an Infected is Revealed, discard a Weapon for
 *       the Exploring Character to do +10 Damage this turn.
 *   L2: during your turn, while your Inventory has 7+ cards, get +1 card.
 *
 * b4mc-ch-022 (printed CH-010) — 70 Health, gates 1/7:
 *   L1: at the end of your turn, look at the top 2 Mansion cards (top 1 when
 *       there are 3 or fewer Players).
 *   L2: all your "Rifle" weapons get -10 Ammo Requirement and +10 Damage.
 *
 * The printed codes collide with official ch-011 (Carlos Oliveira) and
 * ch-010 (Rebecca Chambers), hence the B4MC fan prefix.
 */

const CH011 = 'b4mc-ch-021';
const CH010 = 'b4mc-ch-022';

function allDefs(): readonly CardDef[] {
  return [...PREMIER_CARDS, ...CUSTOM_CARDS];
}

function def(id: string): CardDef {
  const d = CUSTOM_CARDS.find(c => c.id === id);
  if (d === undefined) throw new Error(`missing ${id}`);
  return d;
}

let counter = 0;

interface MakeOpts {
  readonly players?: number;
  readonly hand?: readonly string[];
  readonly inventory?: readonly string[];
  readonly mansion?: readonly string[];
  readonly over?: Partial<PlayerState>;
}

/** Seat 0 as the given Piers print at `level`, in its main phase. */
function make(charId: string, level: 0 | 1 | 2, opts: MakeOpts = {}): GameState {
  counter += 1;
  const pool = ['ch-002', 'ch-004', 'ch-005', 'ch-006'];
  const players = Array.from({ length: opts.players ?? 2 }, (_, i) => ({
    name: `P${i}`,
    controller: 'human' as const,
    characterCardId: pool[i] ?? 'ch-002',
  }));
  const s = startTurn(
    setup(
      { seed: 500 + counter, players },
      allDefs(),
      FIRST_TIMER_PILES,
      STANDARD_MANSION_DECK,
    ),
  );
  const charInst = s.seats[0]?.characterInstanceId as string;
  const cards: Record<string, CardInstance> = {
    ...s.cards,
    [charInst]: { instanceId: charInst, cardId: charId, location: { zone: 'hand', index: 0, seat: 0 } },
  };
  const register = (ids: readonly string[], zone: 'hand' | 'inventory' | 'mansionDeck'): string[] =>
    ids.map((cardId, i) => {
      const id = `${cardId}#${zone}${counter}-${i}`;
      cards[id] = { instanceId: id, cardId, location: { zone, index: i, seat: zone === 'hand' || zone === 'inventory' ? 0 : undefined } };
      return id;
    });
  const hand = register(opts.hand ?? [], 'hand');
  const inventory = register(opts.inventory ?? [], 'inventory');
  const mansion = register(opts.mansion ?? [], 'mansionDeck');

  const extraDefs: Record<string, CardDef> = {};
  for (const cardId of [...(opts.hand ?? []), ...(opts.inventory ?? []), ...(opts.mansion ?? []), charId]) {
    const d = allDefs().find(c => c.id === cardId) ?? def(cardId);
    if (d !== undefined) extraDefs[cardId] = d;
  }

  return {
    ...s,
    phase: 'main',
    activeSeat: 0,
    cardDefs: { ...s.cardDefs, ...extraDefs },
    cards,
    mansionDeck: mansion,
    seats: s.seats.map((p, i) => (i === 0
      ? {
          ...p,
          level,
          characterMaxHp: 70,
          hp: 70,
          hand,
          inventory,
          discard: [],
          turnGold: 100,
          turnAmmo: 100,
          actionsLeft: 1,
          buysLeft: 1,
          ...opts.over,
        }
      : p)),
  };
}

function kinds(s: GameState): string[] {
  return s.prompts.map(p => String(p.payload?.kind ?? ''));
}

function answer(s: GameState, kind: string, option: number | string): GameState {
  const p = s.prompts.find(x => x.payload?.kind === kind);
  if (p === undefined) throw new Error(`no prompt ${kind} in ${kinds(s).join(',')}`);
  const idx = typeof option === 'string' ? p.options.indexOf(option) : option;
  return applyAction(s, { type: 'chooseOption', seat: p.seat, promptId: p.id, option: idx });
}

describe('b4mc-ch-021 Piers Nivans (CH-011) — data', () => {
  it('matches the printed character card', () => {
    expect(def(CH011)).toEqual(expect.objectContaining({
      id: CH011,
      name: 'Piers Nivans',
      type: 'character',
      set: 'custom',
      copies: 1,
      maxHp: 70,
      level1At: 4,
      level2At: 8,
    }));
    expect(def(CH011).levels).toHaveLength(2);
    expect(def(CH011).abilities).toEqual([
      { kind: 'revealDiscardWeaponForDamage', amount: 10, level: 1 },
      { kind: 'drawOncePerTurnIfInventoryAtLeast', count: 7, level: 2 },
    ]);
  });

  it('avoids the official CH-011 code (Carlos Oliveira)', () => {
    expect(CUSTOM_CARDS.some(c => c.id === 'ch-011')).toBe(false);
    expect(ALLIANCE_CARDS.find(c => c.id === 'ch-011')?.name).toBe('Carlos Oliveira');
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${CH011.toUpperCase()}.png`)).toBe(true);
  });
});

describe('b4mc-ch-021 Piers Nivans — L1 reveal discard', () => {
  it('offers only Weapons from hand when an Infected is Revealed', () => {
    const s = make(CH011, 1, { hand: ['we-004', 'ac-001'], mansion: ['ma-010'] });
    const after = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(kinds(after)).toContain('piersRevealDiscardWeapon');
    const prompt = after.prompts.find(p => p.payload?.kind === 'piersRevealDiscardWeapon');
    expect(prompt?.options).toContain('Decline');
    expect(prompt?.options).toContain(s.seats[0]!.hand[0]);
    expect(prompt?.options).not.toContain(s.seats[0]!.hand[1]);
  });

  it('discarding the Weapon grants +10 Damage; declining does not', () => {
    const s = make(CH011, 1, { hand: ['we-004'], mansion: ['ma-010'] });
    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });

    const declined = answer(offered, 'piersRevealDiscardWeapon', 'Decline');
    expect(declined.seats[0]!.helenaRevealBonus ?? 0).toBe(0);

    const weapon = s.seats[0]!.hand[0]!;
    const paid = answer(offered, 'piersRevealDiscardWeapon', weapon);
    expect(paid.seats[0]!.hand).not.toContain(weapon);
    expect(paid.seats[0]!.discard).toContain(weapon);
    expect(paid.seats[0]!.helenaRevealBonus).toBe(10);
  });

  it('does not offer on a non-Infected reveal, without a Weapon, or below L1', () => {
    const nonInfected = make(CH011, 1, { hand: ['we-004'], mansion: ['it-001'] });
    expect(kinds(applyAction(nonInfected, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 })))
      .not.toContain('piersRevealDiscardWeapon');

    const noWeapon = make(CH011, 1, { hand: ['ac-001'], mansion: ['ma-010'] });
    expect(kinds(applyAction(noWeapon, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 })))
      .not.toContain('piersRevealDiscardWeapon');

    const locked = make(CH011, 0, { hand: ['we-004'], mansion: ['ma-010'] });
    expect(kinds(applyAction(locked, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 })))
      .not.toContain('piersRevealDiscardWeapon');
  });

  it('offers only once per round', () => {
    let s = make(CH011, 1, { hand: ['we-004'], mansion: ['ma-010'] });
    const offered = applyAction(s, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    const paid = answer(offered, 'piersRevealDiscardWeapon', s.seats[0]!.hand[0]!);
    const again = applyAction(paid, { type: 'explore', seat: 0, weapons: [], exploreCount: 1 });
    expect(kinds(again)).not.toContain('piersRevealDiscardWeapon');
  });
});

describe('b4mc-ch-021 Piers Nivans — L2 Inventory draw', () => {
  it('draws one card at 7+ Inventory, once per turn', () => {
    const inv = ['ac-001', 'ac-001', 'ac-001', 'ac-001', 'ac-001', 'ac-001', 'ac-001', 'ac-001'];
    const s = make(CH011, 2, { inventory: inv });
    const ability = { type: 'useCharacterAbility' as const, seat: 0, abilityIndex: 1 };

    expect(validateAction(s, ability)).toEqual({ ok: true });
    const after = applyAction(s, ability);
    expect(after.seats[0]!.inventory).toHaveLength(7);
    expect(after.seats[0]!.hand).toHaveLength(1);
    expect(validateAction(after, ability)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: already used this turn',
    });
  });

  it('is locked at Level 1 and needs 7 cards in the Inventory', () => {
    const six = ['ac-001', 'ac-001', 'ac-001', 'ac-001', 'ac-001', 'ac-001'];
    const s = make(CH011, 2, { inventory: six });
    expect(validateAction(s, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 })).toEqual({
      ok: false,
      reason: 'useCharacterAbility: too few cards in Inventory',
    });

    const locked = make(CH011, 1, { inventory: six });
    expect(validateAction(locked, { type: 'useCharacterAbility', seat: 0, abilityIndex: 1 })).toEqual({
      ok: false,
      reason: 'useCharacterAbility: ability not unlocked',
    });
  });
});

describe('b4mc-ch-022 Piers Nivans (CH-010) — data', () => {
  it('matches the printed character card', () => {
    expect(def(CH010)).toEqual(expect.objectContaining({
      id: CH010,
      name: 'Piers Nivans',
      type: 'character',
      set: 'custom',
      copies: 1,
      maxHp: 70,
      level1At: 1,
      level2At: 7,
    }));
    expect(def(CH010).levels).toHaveLength(2);
    expect(def(CH010).abilities).toEqual([
      { kind: 'endOfTurnLookAtMansionTop', count: 2, smallPlayerCount: 3, level: 1 },
      { kind: 'ammoReqReduction', tag: 'rifle', amount: 10, level: 2 },
      { kind: 'weaponTagPlusDamage', tag: 'rifle', amount: 10, level: 2 },
    ]);
  });

  it('avoids the official CH-010 code (Rebecca Chambers)', () => {
    expect(CUSTOM_CARDS.some(c => c.id === 'ch-010')).toBe(false);
    expect(PREMIER_CARDS.find(c => c.id === 'ch-010')?.name).toBe('Rebecca Chambers');
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${CH010.toUpperCase()}.png`)).toBe(true);
  });
});

describe('b4mc-ch-022 Piers Nivans — L1 end-of-turn peek', () => {
  it('looks at only the top card with 3 or fewer Players', () => {
    const s = make(CH010, 1, { players: 2, mansion: ['ma-010', 'ma-011'] });
    const ended = applyAction(s, { type: 'endTurn', seat: 0 });
    expect(kinds(ended)).toContain('endOfTurnMansionPeek');
    const prompt = ended.prompts.find(p => p.payload?.kind === 'endOfTurnMansionPeek');
    expect(prompt?.text).toContain('Uroboros Aheri');
    expect(prompt?.text).not.toContain('Dr. Salvador');
    expect(ended.log[ended.log.length - 1]?.reveals).toHaveLength(1);

    const done = answer(ended, 'endOfTurnMansionPeek', 0);
    expect(done.prompts).toHaveLength(0);
    expect(done.activeSeat).toBe(1);
  });

  it('looks at the top 2 cards with 4 Players', () => {
    const s = make(CH010, 1, { players: 4, mansion: ['ma-010', 'ma-011'] });
    const ended = applyAction(s, { type: 'endTurn', seat: 0 });
    const prompt = ended.prompts.find(p => p.payload?.kind === 'endOfTurnMansionPeek');
    expect(prompt?.text).toContain('Uroboros Aheri');
    expect(prompt?.text).toContain('Dr. Salvador');
    expect(ended.log[ended.log.length - 1]?.reveals).toHaveLength(2);
  });

  it('does not peek below Level 1', () => {
    const s = make(CH010, 0, { mansion: ['ma-010'] });
    const ended = applyAction(s, { type: 'endTurn', seat: 0 });
    expect(kinds(ended)).not.toContain('endOfTurnMansionPeek');
    expect(ended.activeSeat).toBe(1);
  });
});

describe('b4mc-ch-022 Piers Nivans — L2 Rifle bonus', () => {
  it('gives Rifles -10 Ammo Requirement and +10 Damage at Level 2 only', () => {
    const rifle = allDefs().find(c => c.id === 'we-015');
    const knife = allDefs().find(c => c.id === 'we-004');
    expect(rifle?.weaponTags).toContain('rifle');

    const l1 = characterAbilities(make(CH010, 1), 0);
    expect(ammoReqForWeapon(l1, rifle)).toBe(rifle?.ammoReq);
    expect(passiveDamageBonus(l1, [rifle], 0)).toBe(0);

    const l2 = characterAbilities(make(CH010, 2), 0);
    expect(ammoReqForWeapon(l2, rifle)).toBe((rifle?.ammoReq ?? 0) - 10);
    expect(passiveDamageBonus(l2, [rifle], 0)).toBe(10);
    expect(ammoReqForWeapon(l2, knife)).toBe(knife?.ammoReq);
    expect(passiveDamageBonus(l2, [knife], 0)).toBe(0);
  });
});