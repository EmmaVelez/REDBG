import type { Action, GameState, Prompt } from '../types';
import { cardValueForAi } from './evaluate';

/**
 * Bot policies for CIT-001 Storage Box prompts.
 *
 * DRAW (storageDrawAllocation): the bot may take k of its N end-of-turn cards
 * from the shared storage deck, but only when a random storage card is the
 * Rocket Launcher (we-008) with probability > 5% — i.e. the deck holds more
 * than one launcher per twenty cards. Otherwise it takes all N from inventory.
 * When the rule passes it takes as many as it can (min(N, storage.length)).
 *
 * MOVE (storageBoxMoveCards): the bot stashes what it would otherwise trash —
 * Ammo x10 (valued as trashed, per ruling) and anything below the junk floor,
 * and keeps stashing until the shared deck hits the 15-card Rocket Launcher
 * threshold. If a hand has no trimmable cards it stashes the lowest-value card
 * as filler so the box can still fill toward the trigger; once storage is at
 * 15+ it stops, so completing the box spawns the launcher, which the 5% draw
 * rule can then pull. No filler once the trigger is reached.
 */

const ROCKET_LAUNCHER = 'we-008';
const ROCKET_LAUNCHER_CHANCE = 0.05;
const JUNK_FLOOR = 8;
/** Storage size that makes the next box completion spawn a Rocket Launcher. */
const STORAGE_TRIGGER = 15;

export function storageDrawAction(state: GameState, seat: number, prompt: Prompt): Action {
  const drawCount = Number(prompt.payload?.drawCount ?? 0);
  const storage = state.storage ?? [];
  if (drawCount <= 0 || storage.length === 0) return choose(prompt, 0);

  let launchers = 0;
  for (const id of storage) {
    if (state.cards[id]?.cardId === ROCKET_LAUNCHER) launchers += 1;
  }
  const k = launchers / storage.length > ROCKET_LAUNCHER_CHANCE
    ? Math.min(drawCount, storage.length)
    : 0;
  return choose(prompt, k);
}

export function storageMoveAction(state: GameState, seat: number, prompt: Prompt): Action {
  const player = state.seats[seat];
  if (player === undefined) return done(prompt);

  // Stop at the trigger: the next box completion spawns the Rocket Launcher.
  if ((state.storage?.length ?? 0) >= STORAGE_TRIGGER) return done(prompt);

  // Nudge: stash trimmable cards; when a hand has none, stash the
  // lowest-value card so the box can still fill toward the trigger.
  // Once storage is at 15+ the bot stops and lets the box spawn the launcher.
  const candidates = player.hand
    .map(id => ({ id, owned: cardValueForAi(state, seat, id) }))
    .filter(c => isStorageCandidate(state, c.id, c.owned));
  const pool = candidates.length > 0
    ? candidates
    : player.hand.map(id => ({ id, owned: cardValueForAi(state, seat, id) }));
  if (pool.length === 0) return done(prompt);

  const top = pool.sort((a, b) => a.owned - b.owned)[0];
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
