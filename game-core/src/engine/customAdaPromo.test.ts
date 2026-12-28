import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import type { GameState, PlayerState } from '../types';
import { setup, startTurn } from './game';
import { levelForDecorations } from './characters';
import { CUSTOM_CARDS } from '../data/custom';
import {
  ALL_CARDS,
  FIRST_TIMER_PILES,
  PREMIER_CARDS,
  STANDARD_MANSION_DECK,
  cardsForScenario,
  pilesForScenario,
} from '../data/cards';

/**
 * Fan promo character (Lakkurakku print, coded CH-006 like the official Ada
 * Wong): 70 Health, L1 at 0 Decorations and L2 at 11.
 *   L1: at the beginning of the game, shuffle a "Crossbow" Weapon from the
 *       Resource Area or from outside the game into your Inventory.
 *   L2: at the beginning of your turn, all other players trash the top card
 *       of their Inventory.
 */

function def(id: string) {
  const d = CUSTOM_CARDS.find(c => c.id === id);
  if (d === undefined) throw new Error(`missing ${id}`);
  return d;
}

function game(
  charId: string,
  over: Partial<PlayerState> = {},
  seats = 3,
  overrides: { partnerCharacterId?: string; partnerMode?: boolean } = {},
): GameState {
  const others = ['ch-003', 'ch-004', 'ch-007', 'ch-009'];
  const players = Array.from({ length: seats }, (_, i) => ({
    name: `P${i}`,
    controller: 'human' as const,
    characterCardId: i === 0 ? charId : others[i - 1]!,
    ...(i === 0 ? overrides : {}),
  }));
  const s = setup(
    { seed: 11, players },
    [...PREMIER_CARDS, ...CUSTOM_CARDS],
    FIRST_TIMER_PILES,
    STANDARD_MANSION_DECK,
  );
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

function pin(s: GameState, over: Partial<PlayerState>): GameState {
  return { ...s, seats: s.seats.map((p, i) => (i === 0 ? { ...p, ...over } : p)) };
}

/** A seat's physical Crossbow copies (any zone). */
function crossbowInstances(s: GameState, cardId = 'cw-034'): string[] {
  return Object.values(s.cards)
    .filter(c => c.cardId === cardId)
    .map(c => c.instanceId);
}

describe('CH-006C Ada Wong (fan promo) — data', () => {
  it('matches the printed card', () => {
    expect(def('ch-006c')).toEqual(expect.objectContaining({
      id: 'ch-006c', name: 'Ada Wong', type: 'character', set: 'custom',
      copies: 1, maxHp: 70, level1At: 0, level2At: 11,
    }));
    expect(def('ch-006c')?.abilities).toEqual([
      { kind: 'setupShuffleNamedWeaponIntoInventory', name: 'Crossbow', level: 1 },
      { kind: 'turnStartOtherPlayersTrashInventoryTop', level: 2 },
    ]);
    expect(def('ch-006c')?.dependencies).toEqual(['cw-034']);
  });

  it('gates L1 at 0 and L2 at 11 Decorations', () => {
    const d = def('ch-006c');
    expect(levelForDecorations(d.level1At, d.level2At, 0)).toBe(1);
    expect(levelForDecorations(d.level1At, d.level2At, 10)).toBe(1);
    expect(levelForDecorations(d.level1At, d.level2At, 11)).toBe(2);
  });

  it('ships art under the internal id', () => {
    expect(existsSync('src/data/CARD-ART/CH-006C.webp')).toBe(true);
  });

  it('is custom-only and pulls the Crossbow def into the game', () => {
    expect(ALL_CARDS.some(c => c.id === 'ch-006c')).toBe(false);
    const on = cardsForScenario('firstTimer', { customCards: ['ch-006c'] });
    expect(on.some(c => c.id === 'ch-006c')).toBe(true);
    expect(on.some(c => c.id === 'cw-034')).toBe(true);
  });
});

describe('CH-006C L1 — starting Crossbow', () => {
  it('shuffles a Crossbow into the Inventory, from outside the game', () => {
    const s = game('ch-006c');
    const inInventory = s.seats[0]!.inventory.filter(id => s.cards[id]?.cardId === 'cw-034');
    expect(inInventory).toHaveLength(1);
    // It is NOT in the opening hand: the hand was drawn before the setup card
    // was shuffled in.
    expect(s.seats[0]!.hand.some(id => s.cards[id]?.cardId === 'cw-034')).toBe(false);
    // Exactly one physical copy exists (nothing was duplicated).
    expect(crossbowInstances(s)).toHaveLength(1);
    expect(s.cards[inInventory[0]!]?.location.zone).toBe('inventory');
  });

  it('also works when Ada is the Partner', () => {
    const s = game('ch-002', {}, 2, { partnerMode: true, partnerCharacterId: 'ch-006c' });
    // Seat 0's main is Leon; the Partner is the Ada print.
    expect(s.cards[s.seats[0]!.partnerInstanceId!]?.cardId).toBe('ch-006c');
    const inInventory = s.seats[0]!.inventory.filter(id => s.cards[id]?.cardId === 'cw-034');
    expect(inInventory).toHaveLength(1);
  });

  it('takes the Crossbow out of the Resource Area when one is there', () => {
    // Select both Ada and the fan Crossbow: pilesForScenario merges CW-034 into
    // the gun Resource pile, and setup must move that physical card instead of
    // creating a second one from outside the game.
    const s = setup(
      { seed: 11, players: [
        { name: 'P0', controller: 'human', characterCardId: 'ch-006c' },
        { name: 'P1', controller: 'human', characterCardId: 'ch-002' },
      ] },
      [...PREMIER_CARDS, ...CUSTOM_CARDS],
      pilesForScenario('firstTimer', { customCards: ['ch-006c', 'cw-034'] }),
      STANDARD_MANSION_DECK,
    );
    expect(crossbowInstances(s)).toHaveLength(1);
    const ids = crossbowInstances(s);
    expect(s.seats[0]!.inventory).toContain(ids[0]);
    // It is no longer face-up in any Resource pile.
    for (const pile of Object.values(s.marketPiles)) {
      expect(pile.cards).not.toContain(ids[0]);
    }
  });
});

describe('CH-006C L2 — other players trash their Inventory top', () => {
  it('trashes the top card of every other living player at turn start', () => {
    const base = pin(game('ch-006c'), { level: 2 });
    const others = [1, 2].map(i => ({
      top: base.seats[i]!.inventory[0]!,
      length: base.seats[i]!.inventory.length,
    }));
    const ownTop = base.seats[0]!.inventory[0]!;
    const next = startTurn(base);
    for (let i = 0; i < 2; i++) {
      const seat = next.seats[i + 1]!;
      expect(seat.inventory).not.toContain(others[i]!.top);
      expect(seat.inventory).toHaveLength(others[i]!.length - 1);
      // Trash ruling: the trashed card returns to its Resource pile.
      expect(next.removed).not.toContain(others[i]!.top);
      expect(Object.values(next.marketPiles).some(p => p.cards.includes(others[i]!.top))).toBe(true);
    }
    // Ada keeps her own top card.
    expect(next.seats[0]!.inventory[0]).toBe(ownTop);
  });

  it('does nothing at level 1', () => {
    const base = pin(game('ch-006c'), { level: 1 });
    const top = base.seats[1]!.inventory[0]!;
    const next = startTurn(base);
    expect(next.seats[1]!.inventory[0]).toBe(top);
    expect(next.removed).not.toContain(top);
  });

  it('skips dead/downed players and empty Inventories', () => {
    const base = pin(game('ch-006c'), { level: 2 });
    const empty = { ...base, seats: base.seats.map((p, i) => {
      if (i === 1) return { ...p, downed: true };
      if (i === 2) return { ...p, inventory: [] as string[] };
      return p;
    }) };
    const top1 = empty.seats[1]!.inventory[0]!;
    const next = startTurn(empty);
    expect(next.seats[1]!.inventory[0]).toBe(top1);
    expect(next.removed).not.toContain(top1);
    expect(next.seats[2]!.inventory).toHaveLength(0);
  });
});
