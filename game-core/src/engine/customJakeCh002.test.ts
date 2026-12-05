import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardDef, CardInstance, GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { applyAction } from './actions';
import { validateAction } from './validate';
import { CUSTOM_CARDS } from '../data/custom';
import { FIRST_TIMER_PILES, PREMIER_CARDS, STANDARD_MANSION_DECK } from '../data/cards';

/**
 * b4mc-ch-023 Jake Muller (fan print CH-002, JP 2025 "not for sale").
 *
 * 80 Health, gates 2 / 6:
 *   L1: during your turn, you can get -1 Action. In that case, get +1 card
 *       and another Player gets +1 Action at the start of their next turn.
 *   L2: during your turn, you can move 1 "Melee" Weapon from your Discard
 *       Pile to your Hand.
 *
 * The printed code collides with official ch-002 (Leon S. Kennedy), hence the
 * B4MC fan prefix.
 */

const ID = 'b4mc-ch-023';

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
  readonly discard?: readonly string[];
  readonly over?: Partial<PlayerState>;
}

/** Seat 0 as Jake at `level`, in its main phase. */
function make(level: 0 | 1 | 2, opts: MakeOpts = {}): GameState {
  counter += 1;
  const pool = ['ch-002', 'ch-004', 'ch-005', 'ch-006'];
  const players = Array.from({ length: opts.players ?? 2 }, (_, i) => ({
    name: `P${i}`,
    controller: 'human' as const,
    characterCardId: pool[i] ?? 'ch-002',
  }));
  const s = startTurn(
    setup(
      { seed: 700 + counter, players },
      allDefs(),
      FIRST_TIMER_PILES,
      STANDARD_MANSION_DECK,
    ),
  );
  const charInst = s.seats[0]?.characterInstanceId as string;
  const cards: Record<string, CardInstance> = {
    ...s.cards,
    [charInst]: { instanceId: charInst, cardId: ID, location: { zone: 'hand', index: 0, seat: 0 } },
  };
  const register = (ids: readonly string[], zone: 'hand' | 'inventory' | 'discard'): string[] =>
    ids.map((cardId, i) => {
      const id = `${cardId}#${zone}${counter}-${i}`;
      cards[id] = { instanceId: id, cardId, location: { zone, index: i, seat: 0 } };
      return id;
    });
  const hand = register(opts.hand ?? [], 'hand');
  const inventory = register(opts.inventory ?? [], 'inventory');
  const discard = register(opts.discard ?? [], 'discard');

  const extraDefs: Record<string, CardDef> = {};
  for (const cardId of [...(opts.hand ?? []), ...(opts.inventory ?? []), ...(opts.discard ?? []), ID]) {
    const d = allDefs().find(c => c.id === cardId) ?? def(cardId);
    if (d !== undefined) extraDefs[cardId] = d;
  }

  return {
    ...s,
    phase: 'main',
    activeSeat: 0,
    cardDefs: { ...s.cardDefs, ...extraDefs },
    cards,
    seats: s.seats.map((p, i) => (i === 0
      ? {
          ...p,
          level,
          characterMaxHp: 80,
          hp: 80,
          hand,
          inventory,
          discard,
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

const L1 = { type: 'useCharacterAbility' as const, seat: 0, abilityIndex: 0 };
const L2 = { type: 'useCharacterAbility' as const, seat: 0, abilityIndex: 1 };

describe('b4mc-ch-023 Jake Muller (CH-002) — data', () => {
  it('matches the printed character card', () => {
    expect(def(ID)).toEqual(expect.objectContaining({
      id: ID,
      name: 'Jake Muller',
      type: 'character',
      set: 'custom',
      copies: 1,
      maxHp: 80,
      level1At: 2,
      level2At: 6,
    }));
    expect(def(ID).levels).toHaveLength(2);
    expect(def(ID).abilities).toEqual([
      { kind: 'spendActionDrawOneAndGrantActionNextTurn', level: 1 },
      { kind: 'meleeWeaponFromDiscardToHand', level: 2 },
    ]);
  });

  it('avoids the official CH-002 code (Leon S. Kennedy)', () => {
    expect(CUSTOM_CARDS.some(c => c.id === 'ch-002')).toBe(false);
    expect(PREMIER_CARDS.find(c => c.id === 'ch-002')?.name).toBe('Leon S. Kennedy');
  });

  it('ships CARD-ART art for the client', () => {
    expect(existsSync(`src/data/CARD-ART/${ID.toUpperCase()}.png`)).toBe(true);
  });
});

describe('b4mc-ch-023 Jake Muller — L1 Action for a card and a delayed Action', () => {
  it('spends 1 Action, draws 1 card, and gives the only opponent +1 Action', () => {
    const s = make(2, { inventory: ['ac-001', 'ac-001', 'ac-001'] });
    expect(validateAction(s, L1)).toEqual({ ok: true });

    const after = applyAction(s, L1);
    expect(after.seats[0]!.actionsLeft).toBe(0);
    expect(after.seats[0]!.hand).toHaveLength(1);
    expect(after.seats[0]!.inventory).toHaveLength(2);
    expect(after.seats[1]!.bonusActionsAtTurnStart).toBe(1);
    // 2-player game: no target prompt, the only opponent is implied.
    expect(kinds(after)).not.toContain('jakeGiveActionNextTurn');
  });

  it('offers a target choice with 3+ players and grants only the chosen seat', () => {
    const s = make(2, { players: 3, inventory: ['ac-001', 'ac-001'] });
    const after = applyAction(s, L1);
    const prompt = after.prompts.find(p => p.payload?.kind === 'jakeGiveActionNextTurn');
    expect(prompt?.options).toEqual(['1', '2']);
    expect(after.seats[1]!.bonusActionsAtTurnStart).toBeUndefined();
    expect(after.seats[2]!.bonusActionsAtTurnStart).toBeUndefined();

    const chosen = answer(after, 'jakeGiveActionNextTurn', '2');
    expect(chosen.seats[2]!.bonusActionsAtTurnStart).toBe(1);
    expect(chosen.seats[1]!.bonusActionsAtTurnStart).toBeUndefined();
  });

  it('needs an Action to spend and is once per turn', () => {
    const noAction = make(2, { inventory: ['ac-001'], over: { actionsLeft: 0 } });
    expect(validateAction(noAction, L1)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: no Action to spend',
    });

    const used = applyAction(make(2, { inventory: ['ac-001', 'ac-001'] }), L1);
    // The activation spent Jake's only Action; restore one so the once-per-turn
    // latch (not the Action cost) is what rejects the repeat.
    const again = { ...used, seats: used.seats.map(s => (s.seat === 0 ? { ...s, actionsLeft: 1 } : s)) };
    expect(validateAction(again, L1)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: already used this turn',
    });
  });

  it('banks the Action and consumes it when that player starts their turn', () => {
    let s = make(2, { inventory: ['ac-001', 'ac-001'] });
    s = applyAction(s, L1);
    expect(s.seats[1]!.bonusActionsAtTurnStart).toBe(1);

    // Jake ends his turn -> seat 1 is next; the host starts that turn.
    const ended = applyAction(s, { type: 'endTurn', seat: 0 });
    expect(ended.activeSeat).toBe(1);
    expect(ended.seats[1]!.bonusActionsAtTurnStart).toBe(1);
    const seat1 = startTurn(ended);
    expect(seat1.seats[1]!.actionsLeft).toBe(2);
    expect(seat1.seats[1]!.bonusActionsAtTurnStart).toBeUndefined();
  });

  it('is locked below Level 1', () => {
    const s = make(0, { inventory: ['ac-001'], over: { actionsLeft: 1 } });
    expect(validateAction(s, L1)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: ability not unlocked',
    });
  });
});

describe('b4mc-ch-023 Jake Muller — L2 Melee Weapon from the Discard Pile', () => {
  it('offers only Melee Weapons and moves the chosen one to hand', () => {
    const s = make(2, { discard: ['we-003', 'we-015', 'we-004', 'ac-001'] });
    const melee = s.seats[0]!.discard.filter(id => {
      const d = s.cardDefs[s.cards[id]!.cardId];
      return d?.type === 'weapon' && (d.weaponTags ?? []).includes('melee');
    });
    expect(melee).toHaveLength(2);

    const after = applyAction(s, L2);
    const prompt = after.prompts.find(p => p.payload?.kind === 'jakeMeleeFromDiscard');
    expect(prompt?.options).toEqual(melee);

    const chosenId = melee[0]!;
    const moved = answer(after, 'jakeMeleeFromDiscard', chosenId);
    expect(moved.seats[0]!.hand).toContain(chosenId);
    expect(moved.seats[0]!.discard).not.toContain(chosenId);
    expect(moved.cards[chosenId]?.location.zone).toBe('hand');
  });

  it('needs a Melee Weapon in the Discard Pile and is once per turn', () => {
    const none = make(2, { discard: ['we-015', 'ac-001'] });
    expect(validateAction(none, L2)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: no "Melee" Weapon in discard',
    });

    const used = applyAction(make(2, { discard: ['we-003', 'we-004', 'ac-001'] }), L2);
    // Resolve the move prompt, then the once-per-turn latch rejects a repeat
    // (another Melee Weapon remains, so the availability gate is satisfied).
    const melee = used.seats[0]!.discard.find(id => used.cardDefs[used.cards[id]!.cardId]?.type === 'weapon')!;
    const resolved = answer(used, 'jakeMeleeFromDiscard', melee);
    expect(validateAction(resolved, L2)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: already used this turn',
    });
  });

  it('is locked below Level 2', () => {
    const s = make(1, { discard: ['we-003'] });
    expect(validateAction(s, L2)).toEqual({
      ok: false,
      reason: 'useCharacterAbility: ability not unlocked',
    });
  });
});