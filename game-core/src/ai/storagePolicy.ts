import type { Action, GameState, Prompt } from '../types';
import { cardValueForAi } from './evaluate';

/**
 * Bot policies for CIT-001 Storage Box prompts.
 *
 * DRAW (storageDrawAllocation): the bot may take k of its N end-of-turn cards
 * from the shared storage deck. It only draws from storage when a random
 * storage card is more likely than not to be strictly better than the
 * inventory card it would replace — benchmarked against the inventory top
 * card — i.e. P(storage > inventory top) > 15%. Otherwise it takes all N
 * from inventory. When the rule passes it takes as many as it can
 * (min(N, storage.length)).
 *
 * MOVE (storageBoxMoveCards): the bot stashes what it would otherwise trash —
 * Ammo x10 (valued as trashed, per ruling) and anything below the junk floor
 * — keeping MIN_HAND_KEPT cards in hand so it never empties itself. A stored
 * card counts as trashed in the eval, so stashing is the only thing that
 * fills storage, and the draw policy is the only thing that refills hand.
 */

const STORAGE_BETTER_CHANCE = 0.15;
const JUNK_FLOOR = 8;
/** Never empty the hand: at least one card stays in hand while stashing. */
const MIN_HAND_KEPT = 1;

export function storageDrawAction(state: GameState, seat: number, prompt: Prompt): Action {
  const drawCount = Number(prompt.payload?.drawCount ?? 0);
  const storage = state.storage ?? [];
  const inventory = state.seats[seat]?.inventory ?? [];
  const benchmark = inventory[0];
  if (drawCount <= 0 || storage.length === 0 || benchmark === undefined) {
    return choose(prompt, 0);
  }
  const benchValue = cardValueForAi(state, seat, benchmark);
  let better = 0;
  for (const id of storage) {
    if (cardValueForAi(state, seat, id) > benchValue) better += 1;
  }
  const k = better / storage.length > STORAGE_BETTER_CHANCE
    ? Math.min(drawCount, storage.length)
    : 0;
  return choose(prompt, k);
}

export function storageMoveAction(state: GameState, seat: number, prompt: Prompt): Action {
  const player = state.seats[seat];
  if (player === undefined) return done(prompt);
  // Never stash the last cards: keep a working hand.
  if (player.hand.length <= MIN_HAND_KEPT) return done(prompt);

  const candidates = player.hand
    .map(id => ({ id, owned: cardValueForAi(state, seat, id) }))
    .filter(c => isStorageCandidate(state, c.id, c.owned))
    .sort((a, b) => a.owned - b.owned);
  if (candidates.length === 0) return done(prompt);

  const top = candidates[0];
  if (top === undefined) return done(prompt);
  const option = prompt.options.indexOf(top.id);
  return option < 0 ? done(prompt) : choose(prompt, option);
}

function isStorageCandidate(
  state: GameState,
  instanceId: string,
  owned: number,
): boolean {
  const inst = state.cards[instanceId];
  const def = inst === undefined ? undefined : state.cardDefs[inst.cardId];
  // Ammo x10 is treated as trimmable: storing it scores exactly like
  // trashing it (both zero in the eval), per the bot ruling.
  if (def?.type === 'ammunition' && (def.bonuses?.ammo ?? 0) >= 10) return true;
  // Tokens and near-useless cards are what the bot would trash; use owned
  // value so a real Action with a small hold discount doesn't get mistaken
  // for junk.
  return owned < JUNK_FLOOR;
}

function choose(prompt: Prompt, option: number): Action {
  return { type: 'chooseOption', seat: prompt.seat, promptId: prompt.id, option };
}

/** 'Done' is the terminal option the engine appends to the move prompt. */
function done(prompt: Prompt): Action {
  const option = prompt.options.indexOf('Done');
  return choose(prompt, option < 0 ? prompt.options.length - 1 : option);
}
