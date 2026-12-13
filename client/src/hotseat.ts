import {
  setup,
  startTurnIfReady,
  checkWin,
  applyAction,
  validateAction,
  viewForSeat,
  pilesForScenario,
  SCENARIOS,
  cardsForScenario,
  isVersusScenario,
} from '@re/game-core';
import type { Action, GameState, PlayerView, ScenarioId, MercenaryTeamMode, MercenaryDifficulty } from '@re/game-core';

/**
 * M4-T10 pass-and-play hot-seat driver. The full engine runs IN THE BROWSER
 * (no server): this module owns the authoritative state and applies actions
 * exactly like server/src/host.ts does — validate, apply, startTurn after
 * endTurn, then checkWin. Per-seat views come from game-core's `viewForSeat`
 * (the same sanitize implementation the server broadcasts), so the hot-seat
 * game hides every hand except the device holder's.
 */

export type HotseatResult =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly gameOver: boolean;
      readonly winners: readonly number[];
      readonly endReason?: string;
    }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly state: GameState;
      readonly gameOver: false;
      readonly winners: readonly [];
    };

export interface HotseatOptions {
  /** Mercenaries Skill System (a Game Modification, available on any scenario). */
  readonly skillSystem?: boolean;
  /** Custom card ids (MX-001..) shuffled into the Mansion deck. */
  readonly customCards?: readonly string[];
  /** Mansion attachment mode: 1 = single (new replaces old), 2 = multiple allowed. */
  readonly mansionAttachmentMode?: 1 | 2;
  /** Swap the scenario's basic resources for the Mercenaries set's (ammo/pistol/knife). */
  readonly mercenariesBasicResources?: boolean;
  /** Fan Locations: deal the location cards on top of the Mansion (opt-in). */
  readonly locationsMode?: boolean;
  /** Fall of the House of Usher: 3 random Locations start face-up in play. */
  readonly usherMode?: boolean;
  /** The House with a Clock in Its Walls: random Locations hide in the Mansion. */
  readonly clockMode?: boolean;
  /** CE mode: floor(Mansion/10) random CE-001..CE-012 events hide in the Mansion. */
  readonly ceMode?: boolean;
  /** INFECTION game mode: Outbreak mansion/action cards + the Infection Deck. */
  readonly infectionMode?: boolean;
  /** Custom Starting Inventories: character-specific 10-card inventories from RESchar.pdf. */
  readonly customStartingInventories?: boolean;
  /** Premier Mercenary Mode: teams, Combo Piles, 15-turn shared clock. */
  readonly mercenaryMode?: boolean;
  /** Premier Versus Mode: no Mansion, attack other Characters, first to 3 Decorations. */
  readonly versusMode?: boolean;
  /** Mercenary team composition (4 players): free-for-all, 2v2 or 1v3. */
  readonly mercenaryTeamMode?: MercenaryTeamMode;
  /** Explicit team index per seat (index = setup seat). */
  readonly mercenarySeatTeams?: ReadonlyArray<number>;
  /** Mercenaries difficulty mansion: swap the Mercenaries mansion for a preset. */
  readonly mercenaryDifficulty?: MercenaryDifficulty;
  /** Back For More Easy Mode: 4 safe Rounds instead of 2. */
  readonly easyMode?: boolean;
  /** B4M campaign: Skills already bought, keyed by seat. */
  readonly campaignSkills?: Readonly<Record<number, readonly string[]>>;
  /** B4M campaign: banked Skill Points, keyed by seat. */
  readonly campaignPoints?: Readonly<Record<number, number>>;
}

export function createHotseatGame(names: readonly string[], seed: number, scenario: ScenarioId = 'firstTimer', opts: HotseatOptions = {}): GameState {
  if (names.length < 2 || names.length > 4) {
    throw new Error(`pass-and-play needs 2-4 players, got ${names.length}`);
  }
  const players = names.map(name => ({
    name,
    controller: 'human' as const,
    characterCardId: undefined,
  }));
  const scenarioDef = SCENARIOS.find((s: any) => s.id === scenario);
  return setup({ scenario, seed: seed, players, outbreakMode: scenario === 'outbreak', easyMode: opts.easyMode, skillSystem: opts.skillSystem, mansionAttachmentMode: opts.mansionAttachmentMode, mercenariesBasicResources: opts.mercenariesBasicResources, locationsMode: opts.locationsMode, usherMode: opts.usherMode, clockMode: opts.clockMode, ceMode: opts.ceMode, infectionMode: opts.infectionMode, customStartingInventories: opts.customStartingInventories, versusMode: opts.versusMode === true || isVersusScenario(scenario), mercenaryMode: opts.mercenaryMode, mercenaryTeamMode: opts.mercenaryTeamMode, ...(opts.mercenarySeatTeams !== undefined ? { mercenarySeatTeams: opts.mercenarySeatTeams } : {}), ...(opts.mercenaryDifficulty !== undefined ? { mercenaryDifficulty: opts.mercenaryDifficulty } : {}), ...(opts.campaignSkills !== undefined ? { campaignSkills: opts.campaignSkills } : {}), ...(opts.campaignPoints !== undefined ? { campaignPoints: opts.campaignPoints } : {}) }, cardsForScenario(scenario, { skillSystem: opts.skillSystem, customCards: opts.customCards, mercenariesBasicResources: opts.mercenariesBasicResources, usherMode: opts.usherMode, clockMode: opts.clockMode, ceMode: opts.ceMode, infectionMode: opts.infectionMode }), pilesForScenario(scenario, { customCards: opts.customCards, mercenariesBasicResources: opts.mercenariesBasicResources, infectionMode: opts.infectionMode, versusMode: opts.versusMode === true }), (scenarioDef as any)?.mansionCards, (scenarioDef as any)?.winInfectedCardId, (scenarioDef as any)?.b4m);
}

/** The view the device holder is entitled to: their seats cards, everyone elses hidden. */
export function hotseatView(state: GameState, viewerSeat: number): PlayerView {
  return viewForSeat(state, viewerSeat);
}

/**
 * Applies one action to the authoritative state, mirroring the server host:
 * validate -> apply -> startTurn (after endTurn) -> checkWin.
 */
export function applyHotseatAction(state: GameState, action: Action): HotseatResult {
  const checked = validateAction(state, action);
  if (!checked.ok) {
    return { ok: false, reason: checked.reason, state, gameOver: false, winners: [] };
  }
  let next = applyAction(state, action);
  // An end-of-turn CHOICE (AM-007, CW-025, Jill's skip) finishes the turn from a
  // later prompt answer, so decide from the turn number rather than the action
  // type: startTurn only once a turn really ended and no prompt or post-turn
  // choice is still pending.
  next = startTurnIfReady(state, next);
  const win = checkWin(next);
  return { ok: true, state: next, gameOver: win.gameOver, winners: win.winners, endReason: win.endReason };
}