import {
  setup,
  startTurnIfReady,
  checkWin,
  applyAction,
  validateAction,
  chooseBotAction,
  sanitize,
  pilesForScenario,
  SCENARIOS,
  cardsForScenario,
  seatAwaitingAction,
  isVersusScenario,
} from '@re/game-core';
import type { Action, GameState, PlayerView, BotDifficulty } from '@re/game-core';
import type { PlayerInfo } from './protocol';
import type { Room } from './rooms';

/**
 * Authoritative game host (M3-T03). Owns the engine state for one room and
 * exposes the only way to mutate it:
 * - humans act via apply(clientId, action) — identity-checked against the
 *   room's seat, then validated by the engine's validator;
 * - bot seats are driven through stepBot() (chooseBotAction, hard difficulty);
 * - every seat sees only its own sanitized view (other seats' HAND and
 *   INVENTORY contents are hidden as placeholder ids; the discard pile, play
 *   area and action log are public, exactly as across a real table).
 * The host itself is agnostic of WebSockets — the ws layer (T04) translates
 * protocol messages into these calls and broadcasts the per-seat views.
 */

export type HostResult =
  | { readonly ok: true; readonly state: GameState; readonly gameOver: boolean; readonly winners: readonly number[]; readonly endReason?: 'uroborosDefeated' | 'allPlayersDead' | 'allInfected' | 'scenarioInfectedDefeated' | 'allHumansDead' | 'sherryLastAlive' | 'coopBossDefeated' | 'coopPermanentDefeat' | 'mercenaryScore' | 'versusVictory' | 'speedMini' }
  | { readonly ok: false; readonly reason: string };

export interface GameHost {
  readonly room: Room;
  /** The current authoritative engine state, or undefined before start()/if the game ended. */
  readonly state: GameState | undefined;
  /** Builds the initial engine state from the room's seated players. */
  start(seed: number): GameState;
  /**
   * Validates and applies an action on behalf of a client. The client must be
   * a seated human player whose action's seat matches their room seat.
   */
  apply(clientId: string, action: Action): HostResult;
  /** Steps the bot sitting in the currently active seat (if any). */
  stepBot(seed: number, difficulty?: BotDifficulty): HostResult | undefined;
  /** Sanitized per-seat view: only hands/inventories are hidden. */
  viewFor(clientId: string): PlayerView | undefined;
}

export function createHost(room: Room): GameHost {
  let state: GameState | undefined = undefined;

  const findHuman = (clientId: string): PlayerInfo | undefined =>
    room.players.find(p => p.clientId === clientId && !p.isBot);

  const seatOf = (clientId: string): number | undefined =>
    room.players.find(p => p.clientId === clientId)?.seat;

  const seededPlayers = () =>
    [...room.players]
      .sort((a, b) => a.seat - b.seat)
      .filter(p => p.seat >= 0)
      .map(p => ({
        name: p.name,
        controller: (p.isBot ? 'bot' : 'human') as 'bot' | 'human',
        characterCardId: p.mainCharacterId || undefined,
        ...(room.partnerMode ? { partnerCharacterId: p.partnerCharacterId } : {}),
      }));

  return {
    room,

    get state() {
      return state;
    },

    start(seed: number): GameState {
      if (state !== undefined) {
        throw new Error('game already started');
      }
      const players = seededPlayers();
      if (players.length === 0) {
        throw new Error('no seated players');
      }
      const scenarioDef = SCENARIOS.find(s => s.id === room.scenario);
      const isMercenaryScenarioDef = (scenarioDef as { mercenary?: boolean } | undefined)?.mercenary === true;
      // Mercenary team assignment is keyed by ROOM seat; setup seats are the
      // sorted, seated players (0-based, gaps compressed), so map across.
      const seated = [...room.players].sort((a, b) => a.seat - b.seat).filter(p => p.seat >= 0);
      const seatTeams = (room.mercenarySeatTeams?.length ?? 0) > 0
        ? seated.map(p => room.mercenarySeatTeams?.[p.seat] ?? p.seat)
        : undefined;
      state = setup({ scenario: room.scenario, seed, players, partnerMode: room.partnerMode, outbreakMode: room.scenario === 'outbreak', easyMode: room.easyMode, skillSystem: room.skillSystem, mansionAttachmentMode: room.mansionAttachmentMode, mercenariesBasicResources: room.mercenariesBasicResources, usherMode: room.usherMode, clockMode: room.clockMode, ceMode: room.ceMode, infectionMode: room.infectionMode, customStartingInventories: room.customStartingInventories, versusMode: room.versusMode === true || isVersusScenario(room.scenario), mercenaryMode: room.mercenaryMode === true || isMercenaryScenarioDef, mercenaryTeamMode: room.mercenaryTeamMode, ...(seatTeams !== undefined ? { mercenarySeatTeams: seatTeams } : {}), ...(room.mercenaryDifficulty !== undefined ? { mercenaryDifficulty: room.mercenaryDifficulty } : {}), ...(room.campaignSkills !== undefined ? { campaignSkills: room.campaignSkills } : {}), ...(room.campaignPoints !== undefined ? { campaignPoints: room.campaignPoints } : {}) }, cardsForScenario(room.scenario, { skillSystem: room.skillSystem, customCards: room.customCards, mercenariesBasicResources: room.mercenariesBasicResources, usherMode: room.usherMode, clockMode: room.clockMode, ceMode: room.ceMode, infectionMode: room.infectionMode }), pilesForScenario(room.scenario, { customCards: room.customCards, mercenariesBasicResources: room.mercenariesBasicResources, infectionMode: room.infectionMode, versusMode: room.versusMode === true }), (scenarioDef as any)?.mansionCards, (scenarioDef as any)?.winInfectedCardId, (scenarioDef as any)?.b4m);
      return state;
    },

    apply(clientId: string, action: Action): HostResult {
      if (state === undefined) {
        return { ok: false, reason: 'game not started' };
      }
      // Game over is final: further actions (including endTurn, which would
      // hand the turn to a bot that can never act) are rejected.
      if (checkWin(state).gameOver) {
        return { ok: false, reason: 'game over' };
      }
      const human = findHuman(clientId);
      if (human === undefined) {
        return { ok: false, reason: 'unknown or unseated player' };
      }
      if ('seat' in action && action.seat !== human.seat) {
        return { ok: false, reason: 'action seat does not match your seat' };
      }
      const ok = validateAction(state, action);
      if (!ok.ok) {
        return { ok: false, reason: ok.reason };
      }
      let next = applyAction(state, action);
      // An end-of-turn CHOICE (AM-007, CW-025, Jill's skip) finishes the turn
      // from a later prompt answer, so decide from the turn number rather than
      // the action type: startTurn only once a turn really ended and no prompt
      // or post-turn choice is still pending.
      next = startTurnIfReady(state, next);
      state = next;
      const win = checkWin(state);
      return { ok: true, state, gameOver: win.gameOver, winners: win.winners, endReason: win.endReason };
    },

    stepBot(seed: number, difficulty: BotDifficulty = 'hard'): HostResult | undefined {
      if (state === undefined) {
        return undefined;
      }
      // A finished game must never advance: stepping a bot here leaves the
      // active seat mid-turn with no gameOver broadcast (the freeze bug).
      if (checkWin(state).gameOver) {
        return undefined;
      }
      // During the opening Skill Draft the waiting seat is the draft's
      // pick/keep seat, not activeSeat (which stays 0 until the draft ends).
      const seat = seatAwaitingAction(state);
      const sitter = room.players.find(p => p.seat === seat);
      if (sitter === undefined || !sitter.isBot) {
        return undefined;
      }
      const action = chooseBotAction(state, seat, difficulty, () => 0.5);
      let next = applyAction(state, action);
      // An end-of-turn CHOICE (AM-007, CW-025, Jill's skip) finishes the turn
      // from a later prompt answer, so decide from the turn number rather than
      // the action type: startTurn only once a turn really ended and no prompt
      // or post-turn choice is still pending.
      next = startTurnIfReady(state, next);
      state = next;
      const win = checkWin(state);
      return { ok: true, state, gameOver: win.gameOver, winners: win.winners, endReason: win.endReason };
    },

    /**
     * Sanitized per-seat view: own hand/inventory visible, others hidden.
     * Implementation lives in game-core (engine/view.ts) so the in-browser
     * hot-seat driver (M4-T10) shows identical per-seat views.
     */
    viewFor(clientId: string): PlayerView | undefined {
      if (state === undefined) {
        return undefined;
      }
      const seat = seatOf(clientId);
      if (seat === undefined) {
        return undefined;
      }
      return { seat, state: sanitize(state, seat) };
    },
  };
}