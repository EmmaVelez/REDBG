
import type { Action, GameState, GameSetup, CardDef, MercenaryDifficulty } from '../types';
import { setup, startTurnIfReady, checkWin } from '../engine/game';
import { applyAction } from '../engine/actions';
import { chooseBotAction, type BotDifficulty } from './bot';
import { cardsForScenario, pilesForScenario, SCENARIOS } from '../data/cards';
import type { ScenarioId } from '../data/cards';
import { makeRng, nextFloat } from '../util/rng';

export interface SimConfig {
  readonly seed: number;
  /** Difficulty per seat, in seat order. Length must equal the player count. */
  readonly difficulties: readonly BotDifficulty[];
  /** Hard cap on applied actions; the game stops there if no winner yet. */
  readonly maxActions: number;
  /** Scenario to play (default `firstTimer`). Selects piles + mansion. */
  readonly scenario?: ScenarioId;
  /** Card database override; defaults to `cardsForScenario(scenario)`. */
  readonly cards?: ReadonlyArray<CardDef>;
  /** Pile override; defaults to `pilesForScenario(scenario)`. */
  readonly piles?: ReadonlyArray<{ pileId: string; cardIds: readonly string[] }>;
  /** Mansion override; defaults to the scenario's own `mansionCards`. */
  readonly mansionCards?: ReadonlyArray<{ cardId: string; count: number }>;
  /** Outbreak mode (infection levels, Infection Deck). */
  readonly outbreakMode?: boolean;
  /** Partner Modification rules (Alliance). */
  readonly partnerMode?: boolean;
  /** Fan Locations: deal the location deck (opt-in). */
  readonly locationsMode?: boolean;
  /** Fall of the House of Usher: 3 random Locations start face-up in play. */
  readonly usherMode?: boolean;
  /** The House with a Clock in Its Walls: random Locations hide in the Mansion. */
  readonly clockMode?: boolean;
  /** CE mode: floor(Mansion/10) random CE-001..CE-012 events in the Mansion deck. */
  readonly ceMode?: boolean;
  /** INFECTION game mode: Outbreak cards + Infection Deck on any scenario. */
  readonly infectionMode?: boolean;
  /** Premier Versus Mode: no Mansion, attack other Characters, first to 3 Decorations. */
  readonly versusMode?: boolean;
  /** Mercenaries difficulty mansion: swap the Mercenaries mansion for a preset. */
  readonly mercenaryDifficulty?: MercenaryDifficulty;
  /** Called with each applied action; can be used for live telemetry or
   *  unit tests that assert action sequences. */
  readonly onAction?: (action: Action, stateBefore: GameState) => void;
}

export interface SimResult {
  readonly state: GameState;
  readonly actionsApplied: number;
  /** 'gameOver' when checkWin fired; 'cap' when maxActions was hit first. */
  readonly ended: 'gameOver' | 'cap';
}

/**
 * Creates a deterministic random number generator function based on a seed.
 */
function rngFromSeed(seed: number): () => number {
  let rng = makeRng(seed);
  return () => {
    const r = nextFloat(rng);
    rng = r.rng;
    return r.value;
  };
}

/**
 * Runs a single bot game simulation from the initial setup.
 */
export function playBotGame(config: SimConfig): SimResult {
  const scenario = config.scenario ?? 'firstTimer';
  const cards = config.cards ?? cardsForScenario(scenario, { usherMode: config.usherMode, clockMode: config.clockMode, ceMode: config.ceMode, infectionMode: config.infectionMode });
  const piles = config.piles ?? pilesForScenario(scenario, { infectionMode: config.infectionMode, versusMode: config.versusMode });
  const scenarioDef = SCENARIOS.find(s => s.id === scenario);
  const mansionCards =
    config.mansionCards ??
    (scenarioDef as { mansionCards?: ReadonlyArray<{ cardId: string; count: number }> } | undefined)
      ?.mansionCards;
  const winInfectedCardId =
    (scenarioDef as { winInfectedCardId?: string } | undefined)?.winInfectedCardId;
  const b4mDef = (scenarioDef as { b4m?: unknown } | undefined)?.b4m;

  // Build players array
  const players = config.difficulties.map((d, i) => ({
    name: 'Bot' + i,
    controller: 'bot' as const,
    botLevel: (d === 'hard' ? 3 : d === 'normal' ? 2 : 1),
  }));

  const setupConfig: GameSetup = {
    scenario,
    seed: config.seed,
    players,
    outbreakMode: config.outbreakMode ?? scenario === 'outbreak',
    partnerMode: config.partnerMode,
    locationsMode: config.locationsMode,
    usherMode: config.usherMode,
    clockMode: config.clockMode,
    ceMode: config.ceMode,
    infectionMode: config.infectionMode,
    versusMode: config.versusMode,
    mercenaryDifficulty: config.mercenaryDifficulty,
  };

  const initialState = setup(setupConfig, cards, piles, mansionCards, winInfectedCardId, b4mDef as never);
  const rand = rngFromSeed(config.seed);

  return playBotGameFrom(initialState, config.difficulties, rand, config.maxActions, config.onAction);
}

/**
 * Runs the game loop simulation from a given GameState.
 *
 * @param state The starting GameState.
 * @param difficulties The difficulty array corresponding to seat indices.
 * @param rand The deterministic random number generator function.
 * @param maxActions The hard cap on actions.
 * @returns The final simulation result.
 */
export function playBotGameFrom(
  state: GameState,
  difficulties: readonly BotDifficulty[],
  rand: () => number,
  maxActions: number,
  onAction?: (action: Action, stateBefore: GameState) => void
): SimResult {
  let current = state;
  let actions = 0;

  // Engineering comment: The loop is deterministic for a fixed seed.
  // Engineering comment: applyAction throws on illegal actions by design.
  while (actions < maxActions) {
    // 2a. Check for win condition before action
    const win = checkWin(current);
    if (win.gameOver) {
      return { state: current, actionsApplied: actions, ended: 'gameOver' };
    }

    // 2b. Determine active seat and difficulty
    const seat = current.activeSeat;
    // Defensive lookup: fallback to 'easy' if seat index is out of bounds
        const difficultyRaw = seat < difficulties.length ? difficulties[seat] : undefined;
        const difficulty: BotDifficulty = difficultyRaw ?? 'easy';

    // 2b-bis. Resolve any open prompt first. A prompt can belong to a seat that
    // is not the active one (Back For More Assist: another Player reacts during
    // the active seat's Explore), and the active seat cannot end its turn while
    // that window is open.
    const openPrompt = current.prompts[0];
    if (openPrompt !== undefined) {
      const promptSeat = openPrompt.seat;
      const promptDifficulty = promptSeat < difficulties.length ? (difficulties[promptSeat] ?? 'easy') : 'easy';
      const promptAction = chooseBotAction(current, promptSeat, promptDifficulty, rand);
      if (onAction) {
        onAction(promptAction, current);
      }
      const beforePrompt = current;
      current = applyAction(current, promptAction);
      current = startTurnIfReady(beforePrompt, current);
      actions += 1;
      continue;
    }

    // 2c. Choose action
    const action = chooseBotAction(current, seat, difficulty, rand);

    if (onAction) {
      onAction(action, current);
    }

    // 2d. Apply action (throws if illegal, which should not happen)
    // 2e. A resolving end-of-turn choice (recall prompt, Jill skip) advances the
    // seat from here, exactly like an endTurn does - start the next seat only
    // when a turn really ended and no prompt/post-turn choice is pending.
    const beforeAction = current;
    current = applyAction(current, action);
    current = startTurnIfReady(beforeAction, current);

    // 2f. Increment actions
    actions += 1;
  }

  // 3. After the loop: Check final win state
  const final = checkWin(current);
  const ended: 'gameOver' | 'cap' = final.gameOver ? 'gameOver' : 'cap';

  // 4. Return result
  return { state: current, actionsApplied: actions, ended };
}
