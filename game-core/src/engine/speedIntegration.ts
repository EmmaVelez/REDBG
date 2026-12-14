import type { Action, GameSetup, GameState, PlayerState } from '../types';
import {
  setupSpeed, applySpeedAction, speedScore,
  type SpeedGameState, type SpeedAction,
} from './speedMiniGame';

/**
 * Speed Mini-Game ↔ main-engine integration (Option A).
 *
 * The mini-game keeps its OWN self-contained state machine (speedMiniGame.ts,
 * rules R1–R9). To reuse the entire server/client/bot pipeline — which is
 * hard-wired to GameState/applyAction — we embed that machine as `state.speedMini`
 * and wrap it in a minimal GameState whose seats/cards/mansion are unused stubs.
 *
 * The wrapper is triggered by the `speedMini` SCENARIO (registered in cards.ts),
 * so it flows through createRoom/setScenario/host.start/hotseat with no new mode
 * flag, setter or protocol message.
 *
 * Simultaneous turns (R2) are reconciled with the sequential turn machinery by
 * ALTERNATING `activeSeat` after every applied action. That single trick makes:
 *  - the server's existing `advanceBots` loop step a bot exactly once after each
 *    human action (activeSeat flips to the bot, then back to the human);
 *  - the hot-seat driver pass the device after each action (seatAwaitingAction
 *    returns the new activeSeat);
 *  - bot-vs-bot games play to completion (activeSeat keeps alternating).
 * Legality is NOT gated on activeSeat (either seat may act at any time); the
 * alternation is purely a device-passing / bot-stepping convenience.
 */

/** True when an action belongs to the Speed Mini-Game. */
export function isSpeedAction(action: Action): action is Extract<Action, { type: 'speedAttack' | 'speedMulligan' | 'speedReload' }> {
  return action.type === 'speedAttack' || action.type === 'speedMulligan' || action.type === 'speedReload';
}

/** Map a main-engine Speed action onto the mini-game's own SpeedAction. */
export function toSpeedAction(action: Action): SpeedAction | undefined {
  switch (action.type) {
    case 'speedAttack':
      return { type: 'attack', seat: action.seat, targetStack: action.targetStack, weapons: action.weapons, ammo: action.ammo };
    case 'speedMulligan':
      return { type: 'mulligan', seat: action.seat };
    case 'speedReload':
      return { type: 'reload', seat: action.seat };
    default:
      return undefined;
  }
}

/** Build the wrapper GameState for a fresh Speed Mini-Game (exactly 2 players). */
export function buildSpeedGameState(setup: GameSetup): GameState {
  if (setup.players.length !== 2) {
    throw new Error(`Speed Mini-Game requires exactly 2 players, got ${setup.players.length}`);
  }
  const speed = setupSpeed(setup.seed);
  const seats: PlayerState[] = setup.players.map((p, i) => ({
    seat: i,
    name: p.name,
    controller: p.controller,
    ...(p.botLevel !== undefined ? { botLevel: p.botLevel } : {}),
    // No Characters in the mini-game: a neutral 100-HP stub. Decorations mirror
    // the running Speed score so any generic standings UI stays sensible.
    characterInstanceId: '',
    hp: 100,
    maxHp: 100,
    decorations: speedScore(speed, i),
    level: 0,
    turnAmmo: 0,
    turnGold: 0,
    actionsLeft: 0,
    buysLeft: 0,
    exploresLeft: 0,
    weaponDamageBonusThisTurn: 0,
    attached: [],
    inventory: [],
    hand: [],
    discard: [],
    playArea: [],
    downed: false,
    dead: false,
  }));
  return {
    version: 0,
    seed: setup.seed,
    rngState: speed.rngState,
    phase: 'main',
    activeSeat: 0,
    turnNumber: 0,
    seats,
    marketPiles: {},
    mansionDeck: [],
    removed: [],
    // The mini-game's cards live in speedMini.cards (instanceId -> cardId). The
    // main cards map stays EMPTY so sanitize cannot leak hidden hands through it;
    // SpeedMiniBoard reads speedMini directly.
    cards: {},
    cardDefs: speed.cardDefs,
    prompts: [],
    winners: [],
    log: [],
    speedMini: speed,
  };
}

/** Re-sync the wrapper after the mini-game state changed (version bump, seat
 *  alternation, score mirror, win detection, action log). */
export function syncSpeedWrapper(prev: GameState, speed: SpeedGameState, actingSeat: number, action: Action): GameState {
  const ended = speed.phase === 'ended';
  const winners: readonly number[] = ended
    ? (speed.winner === null ? [0, 1] : [speed.winner])
    : [];
  const activeSeat = ended ? prev.activeSeat : (actingSeat === 0 ? 1 : 0);
  const seats = prev.seats.map((s, i) => ({ ...s, decorations: speedScore(speed, i) }));
  return {
    ...prev,
    version: prev.version + 1,
    rngState: speed.rngState,
    phase: ended ? 'gameOver' : 'main',
    activeSeat,
    seats,
    winners,
    ...(ended ? { endReason: 'speedMini' as const } : {}),
    speedMini: speed,
    log: [...prev.log, { seq: prev.log.length, action }],
  };
}

/** applyAction branch: delegate a Speed action to the mini-game reducer. Illegal
 *  actions (and non-Speed actions) leave the state unchanged. */
export function applySpeedToWrapper(state: GameState, action: Action): GameState {
  const speed = state.speedMini;
  if (speed === undefined) return state;
  const sa = toSpeedAction(action);
  if (sa === undefined) return state;
  const next = applySpeedAction(speed, sa);
  if (next === speed) return state; // illegal -> unchanged
  return syncSpeedWrapper(state, next, sa.seat, action);
}

/** checkWin branch for the Speed Mini-Game. */
export function speedWin(state: GameState): { gameOver: boolean; winners: readonly number[]; endReason?: 'speedMini' } {
  const speed = state.speedMini;
  if (speed === undefined || speed.phase !== 'ended') return { gameOver: false, winners: [] };
  return {
    gameOver: true,
    winners: speed.winner === null ? [0, 1] : [speed.winner],
    endReason: 'speedMini',
  };
}
