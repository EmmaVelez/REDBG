import { describe, expect, test } from 'vitest';
import { storageDrawAction, storageMoveAction } from './storagePolicy';
import type { Action, CardDef, GameState, PlayerState, Prompt } from '../types';

function def(id: string, over: Partial<CardDef> = {}): CardDef {
  return { id, name: id, type: 'weapon', set: 'premier', text: '', copies: 1, ...over } as CardDef;
}

const DEFS: Record<string, CardDef> = {
  'ch-1': def('ch-1', { type: 'character', maxHp: 100, level2At: 4 }),
  // Ammo x10 (bonuses.ammo is what the evaluator reads for yield).
  'am-10': def('am-10', { type: 'ammunition', copies: 28, bonuses: { ammo: 10 } }),
  'tk-1': def('tk-1', { type: 'token', copies: 10 }),
  'heal': def('heal', { type: 'item', itemEffects: [{ kind: 'healFixed20OrTrashWithSecondFor60' }] }),
  'ac-1': def('ac-1', { type: 'action', cost: 20, bonuses: { gold: 10 } }),
  'we-1': def('we-1', { type: 'weapon', cost: 20, ammoReq: 20, damage: 10 }),
};

function player(seat: number, over: Partial<PlayerState> = {}): PlayerState {
  return {
    seat, name: 'P' + seat, controller: 'human',
    characterInstanceId: 'ch-1#' + seat, hp: 100, maxHp: 100,
    decorations: 0, level: 1 as const,
    turnAmmo: 0, turnGold: 0, actionsLeft: 1, buysLeft: 1, exploresLeft: 1,
    weaponDamageBonusThisTurn: 0, attached: [],
    inventory: [], hand: [], discard: [], playArea: [], downed: false, dead: false,
    ...over,
  };
}

type Zone = 'inventory' | 'storage' | 'hand';

/**
 * Builds a state whose cards exist only in the zones the test names, so the
 * policies see exactly the deck contents they should.
 */
function fixture(opts: { inventory: string[]; storage?: string[]; hand?: string[] }) {
  const cards: Record<string, { instanceId: string; cardId: string; location: { zone: Zone; index: number } }> = {};
  const ids: Record<Zone, string[]> = { inventory: [], storage: [], hand: [] };
  let n = 0;
  const put = (zone: Zone, cardIds: readonly string[]): void => {
    for (const cardId of cardIds) {
      const id = `${cardId}#${++n}`;
      cards[id] = { instanceId: id, cardId, location: { zone, index: 0 } };
      ids[zone].push(id);
    }
  };
  put('inventory', opts.inventory);
  put('storage', opts.storage ?? []);
  put('hand', opts.hand ?? []);

  const state: GameState = {
    version: 1, seed: 1, rngState: 1, phase: 'main', activeSeat: 0, turnNumber: 1,
    seats: [player(0, { inventory: ids.inventory, hand: ids.hand }), player(1)],
    marketPiles: {},
    mansionDeck: [],
    removed: [],
    cards,
    cardDefs: DEFS,
    storage: ids.storage,
    prompts: [],
    winners: [],
    endReason: undefined,
    log: [],
  };
  return { state, ids };
}

function drawPrompt(storageCount: number, drawCount = 5, seat = 0): Prompt {
  const max = Math.min(storageCount, drawCount);
  return {
    id: 'storageDraw-0-v1',
    seat,
    text: 'Storage Box: choose how many of your cards to draw from storage.',
    options: Array.from({ length: max + 1 }, (_, k) => `Storage ${k} / Inventory ${drawCount - k}`),
    payload: { kind: 'storageDrawAllocation', drawCount: String(drawCount) },
  };
}

function movePrompt(hand: readonly string[]): Prompt {
  return {
    id: 'storageBox-0-v1',
    seat: 0,
    text: 'Storage Box: move any number of cards from your hand into storage.',
    options: [...hand, 'Done'],
    payload: { kind: 'storageBoxMoveCards' },
  };
}

function chosenOption(action: Action, prompt: Prompt): string | null {
  if (action.type !== 'chooseOption') return null;
  return prompt.options[action.option] ?? null;
}

describe('storage draw policy', () => {
  test('draws from storage when more than 15% of storage beats the inventory top', () => {
    // Inventory top is a Green Herb (20). Storage: 2 junk tokens (5) and
    // 2 Ammo x10 (38) -> 2/4 = 50% > 15%, so take everything (min(5, 4)).
    const { state } = fixture({
      inventory: ['heal', 'tk-1', 'tk-1', 'tk-1', 'tk-1'],
      storage: ['tk-1', 'tk-1', 'am-10', 'am-10'],
    });
    const action = storageDrawAction(state, 0, drawPrompt(4));
    expect(action).toEqual({ type: 'chooseOption', seat: 0, promptId: 'storageDraw-0-v1', option: 4 });
  });

  test('draws nothing from storage when no card beats the inventory top', () => {
    const { state } = fixture({
      inventory: ['heal', 'tk-1', 'tk-1', 'tk-1', 'tk-1'],
      storage: ['tk-1', 'tk-1', 'tk-1'],
    });
    const action = storageDrawAction(state, 0, drawPrompt(3));
    expect(action).toEqual({ type: 'chooseOption', seat: 0, promptId: 'storageDraw-0-v1', option: 0 });
  });

  test('treats exactly 15% as a no-draw (strictly greater than 15%)', () => {
    // 3 of 20 storage cards beat the Herb -> exactly 0.15, not > 0.15.
    const { state } = fixture({
      inventory: ['heal', 'tk-1', 'tk-1', 'tk-1', 'tk-1'],
      storage: ['am-10', 'am-10', 'am-10', ...Array.from({ length: 17 }, () => 'tk-1')],
    });
    const action = storageDrawAction(state, 0, drawPrompt(20));
    expect(action).toEqual({ type: 'chooseOption', seat: 0, promptId: 'storageDraw-0-v1', option: 0 });
  });

  test('draws just above 15% (4 of 20 = 0.20)', () => {
    const { state } = fixture({
      inventory: ['heal', 'tk-1', 'tk-1', 'tk-1', 'tk-1'],
      storage: ['am-10', 'am-10', 'am-10', 'am-10', ...Array.from({ length: 16 }, () => 'tk-1')],
    });
    const action = storageDrawAction(state, 0, drawPrompt(20));
    expect(action).toEqual({ type: 'chooseOption', seat: 0, promptId: 'storageDraw-0-v1', option: 5 });
  });

  test('caps the storage draw at the number of cards being drawn', () => {
    const { state } = fixture({
      inventory: ['heal', 'tk-1', 'tk-1', 'tk-1', 'tk-1'],
      storage: ['am-10', 'am-10', 'am-10', 'am-10', 'am-10', 'am-10'],
    });
    const action = storageDrawAction(state, 0, drawPrompt(6, 5));
    expect(action).toEqual({ type: 'chooseOption', seat: 0, promptId: 'storageDraw-0-v1', option: 5 });
  });

  test('draws nothing when storage is empty', () => {
    const { state } = fixture({ inventory: ['heal', 'tk-1', 'tk-1', 'tk-1', 'tk-1'] });
    const action = storageDrawAction(state, 0, drawPrompt(0));
    expect(action).toEqual({ type: 'chooseOption', seat: 0, promptId: 'storageDraw-0-v1', option: 0 });
  });
});

describe('storage move policy', () => {
  test('stashes the lowest-value trimmable card (junk before Ammo x10)', () => {
    const { state, ids } = fixture({
      inventory: ['ac-1', 'we-1', 'ac-1', 'we-1'],
      hand: ['tk-1', 'am-10', 'ac-1', 'we-1', 'heal'],
    });
    const prompt = movePrompt(ids.hand);
    const action = storageMoveAction(state, 0, prompt);
    expect(chosenOption(action, prompt)).toBe(ids.hand[0]); // tk-1, held value 5
  });

  test('stashes Ammo x10 when there is no junk', () => {
    const { state, ids } = fixture({
      inventory: ['ac-1', 'we-1', 'ac-1', 'we-1', 'ac-1'],
      hand: ['am-10', 'ac-1', 'we-1', 'heal', 'ac-1'],
    });
    const prompt = movePrompt(ids.hand);
    const action = storageMoveAction(state, 0, prompt);
    expect(chosenOption(action, prompt)).toBe(ids.hand[0]); // am-10
  });

  test('stashes from a two-card hand but leaves one behind', () => {
    const { state, ids } = fixture({
      inventory: ['ac-1', 'we-1', 'ac-1', 'we-1'],
      hand: ['tk-1', 'we-1'],
    });
    const prompt = movePrompt(ids.hand);
    expect(chosenOption(storageMoveAction(state, 0, prompt), prompt)).toBe(ids.hand[0]);
  });

  test('keeps one card in hand and stashes nothing when the hand is a single card', () => {
    const { state, ids } = fixture({
      inventory: ['ac-1', 'we-1', 'ac-1', 'we-1'],
      hand: ['tk-1'],
    });
    const prompt = movePrompt(ids.hand);
    expect(chosenOption(storageMoveAction(state, 0, prompt), prompt)).toBe('Done');
  });

  test('stashes nothing when the hand has no trimmable cards', () => {
    const { state, ids } = fixture({
      inventory: ['ac-1', 'we-1', 'ac-1', 'we-1', 'ac-1', 'we-1'],
      hand: ['ac-1', 'we-1', 'heal', 'ac-1', 'we-1', 'heal'],
    });
    const prompt = movePrompt(ids.hand);
    expect(chosenOption(storageMoveAction(state, 0, prompt), prompt)).toBe('Done');
  });
});
