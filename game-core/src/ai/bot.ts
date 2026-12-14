
import type { Action, GameState } from '../types';
import { enumerateLegalActions, type EnumerateOptions, type ExplorePruning } from './enumerate';
import { chooseGreedyAction, choosePlayoutAction } from './policy';
import { chooseSpeedBotAction } from './speedPolicy';
import { storageDrawAction, storageMoveAction } from './storagePolicy';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

/**
 * FLAGGED CHANGE (2026-12-05) — BOT EXPLORE PRUNING. MAY BE UNDONE.
 *
 * Bots used to enumerate every subset of usable Weapons (2^n Explore actions).
 * `frontier` replaces that with a bounded damage/cost spread: unarmed, every
 * single Weapon, the all-affordable line, damage/efficiency prefixes (<= 6
 * Weapons), and special-effect pairs. Benchmark on a 10-Weapon hand:
 * 2,070 -> 72 legal actions, hard decision 1,152 ms -> 60 ms.
 *
 * Measured on normal bot games, hands rarely exceed 4 usable Weapons, so this
 * does not change current play; it is a guard for developed/human-style hands
 * (and fixes the old silent drop of Weapons past the 10th).
 *
 * TO REVERT: set this to 'none' (the exhaustive list returns and the bot code
 * is otherwise unchanged), or pass `{ explorePruning: 'none' }` to
 * chooseBotAction. Keep the human UI exhaustive — `enumerateLegalActions`
 * defaults to 'none' for the Explore picker.
 */
export const BOT_EXPLORE_PRUNING: ExplorePruning = 'frontier';

/** Options the bot policies use when the caller does not override them. */
export const BOT_ENUMERATE_OPTIONS: EnumerateOptions = {
  explorePruning: BOT_EXPLORE_PRUNING,
  maxExploreWeapons: 6,
  maxExploreCombos: 40,
};

/**
 * Chooses an action for the bot based on difficulty.
 * Hard bots play a greedy playout (whole-turn lines). Easy/Normal bots
 * add noise on top of the 1-ply greedy policy.
 *
 * @param state The current game state.
 * @param seat The seat of the bot.
 * @param difficulty The difficulty level ('easy', 'normal', 'hard').
 * @param rand A deterministic random number generator (0..1).
 * @returns The chosen Action.
 */
export function chooseBotAction(state: GameState, seat: number, difficulty: BotDifficulty, rand: () => number = Math.random, options?: EnumerateOptions): Action {
  // Speed Mini-Game: no turns/effects, so the generic playout does not apply —
  // use the dedicated greedy Speed policy (attack > reload > mulligan).
  if (state.speedMini !== undefined) return chooseSpeedBotAction(state.speedMini, seat);
  // FLAGGED: bots prune Explore combinations by default; see BOT_EXPLORE_PRUNING.
  const enumerateOptions = options ?? BOT_ENUMERATE_OPTIONS;
  // 1. Get all legal actions. With an open prompt for this seat only the
  // prompt's chooseOption is legal (see validateAction), so keep the noisy
  // easy/normal branch from returning an action applyAction would reject.
  const enumerated = enumerateLegalActions(state, seat, enumerateOptions);
  const legal = state.prompts.some((p) => p.seat === seat)
    ? enumerated.filter((a) => a.type === 'chooseOption')
    : enumerated;

  // 2. Safe fallback if no actions are legal
  if (legal.length === 0) {
    return { type: 'endTurn', seat };
  }

  // 2b. Storage Box prompts get a dedicated policy: the >30% draw rule and
  // the stash-what-you'd-trash move policy. These beat the generic playout,
  // which scores storage as trash and would otherwise click "Done" every time.
  const openPrompt = state.prompts.find(p => p.seat === seat);
  if (openPrompt?.payload?.kind === 'storageDrawAllocation') {
    return storageDrawAction(state, seat, openPrompt);
  }
  if (openPrompt?.payload?.kind === 'storageBoxMoveCards') {
    return storageMoveAction(state, seat, openPrompt);
  }

  // 3. Hard mode: greedy playout - compare whole turns, not single moves
  if (difficulty === 'hard') {
    return choosePlayoutAction(state, seat, enumerateOptions);
  }

  // 4. Compute noise probability (Normal defaults to 0.2)
  const noiseProbability = difficulty === 'easy' ? 0.5 : 0.2;

  // 5. Single rand() call decides noisy vs greedy AND selects random index
  const r = rand();

  if (r < noiseProbability) {
    // Noisy branch: pick a random legal action
    const idx = Math.floor((r / noiseProbability) * legal.length);

    // Guard against undefined access (required by noUncheckedIndexedAccess)
    const chosen = legal[idx];
    if (chosen === undefined) {
      // Defensive fallback, should not happen if calculation is correct
      return { type: 'endTurn', seat };
    }
    return chosen;
  } else {
    // Greedy branch
    return chooseGreedyAction(state, seat, enumerateOptions);
  }
}
