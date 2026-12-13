import type { Action, PlayerView, ScenarioId, MercenaryTeamMode, MercenaryDifficulty } from '@re/game-core';
import { SCENARIOS } from '@re/game-core';

/**
 * The scenario ids the lobby may create: every scenario registered in
 * `SCENARIOS` (Premier, expansions, Premier Mercenary/Versus Mode, the
 * booklet Mercenary scenarios, and every Back For More Chapter / Classic
 * Mansion).
 */
function isKnownScenarioId(value: unknown): value is ScenarioId {
return typeof value === 'string' && SCENARIOS.some(s => s.id === value);
}

/** The three Mercenaries difficulty mansion ids the lobby may select. */
function isKnownMercenaryDifficulty(value: unknown): value is MercenaryDifficulty {
  return value === 'theCult' || value === 'tribalTechnology' || value === 'majiniRock';
}

/**
 * WebSocket wire protocol — the contract shared between the server and the
 * client. Every message is a discriminated union with a `kind` discriminant,
 * encoded as a single JSON string over the WebSocket.
 *
 * Two top-level families:
 * - ClientMessage — sent by a client to the server (rooms, seats, actions...)
 * - ServerMessage — sent by the server to a client (state, events, errors...)
 *
 * No shared state lives here: the server is authoritative and the protocol
 * only carries it. Room/host mechanics and per-player view sanitization are
 * implemented by later M3 tasks (rooms.ts, host.ts) against this contract.
 */

// ---------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------

/** A player seated in a room (or waiting to be seated). */
export interface PlayerInfo {
  readonly clientId: string;
  readonly name: string;
  /** -1 while unseated. */
  readonly seat: number;
  readonly isBot: boolean;
  readonly connected: boolean;
  readonly mainCharacterId?: string;
  readonly partnerCharacterId?: string;
}

export type RoomPhase = 'lobby' | 'playing';

/** Snapshot of a room sent whenever the room's visible state changes. */
export interface RoomSnapshot {
  readonly roomCode: string;
  readonly phase: RoomPhase;
  readonly maxSeats: number;
  readonly scenario: ScenarioId;
  readonly players: readonly PlayerInfo[];
  /** Enable Partner Modification rules (Alliance expansion feature). */
  readonly partnerMode: boolean;
  /** Enable the Mercenaries Skill System (Skill cards, XP, draft). */
  readonly skillSystem: boolean;
  /** Custom card ids (MX-001..) added to the Mansion deck. */
  readonly customCards: readonly string[];
  /** Mansion attachment mode: 1 = single (new replaces old), 2 = multiple allowed. */
  readonly mansionAttachmentMode: 1 | 2;
  /** Swap the scenario's basic resources for the Mercenaries set's (ammo/pistol/knife). */
  readonly mercenariesBasicResources: boolean;
  /** Fall of the House of Usher: 3 random fan Locations start face-up in play. */
  readonly usherMode: boolean;
  /** The House with a Clock in Its Walls: random Locations hide in the Mansion deck. */
  readonly clockMode: boolean;
  /** CE mode: floor(Mansion/10) random CE-001..CE-012 events hide in the Mansion deck. */
  readonly ceMode: boolean;
  /** INFECTION: Outbreak mansion/action cards + the Infection Deck join any scenario. */
  readonly infectionMode: boolean;
  /** Custom Starting Inventories: character-specific 10-card inventories from RESchar.pdf. */
  readonly customStartingInventories: boolean;
  /** Premier Mercenary Mode: teams, Combo Piles, 15-turn shared clock. */
  readonly mercenaryMode?: boolean;
  /** Mercenary team composition (4 players): free-for-all, 2v2 or 1v3. */
  readonly mercenaryTeamMode?: MercenaryTeamMode;
  /** Explicit team index per room seat (index = room seat). Empty = defaults. */
  readonly mercenarySeatTeams?: readonly number[];
  /** Mercenaries difficulty mansion preset (undefined = the scenario's own mansion). */
  readonly mercenaryDifficulty?: MercenaryDifficulty;
  /** Premier Versus Mode: no Mansion, attack other Characters, first to 3 Decorations. */
  readonly versusMode?: boolean;
  /** Back For More Easy Mode: 4 safe Rounds instead of 2. */
  readonly easyMode: boolean;
  /** Last Back For More campaign played (undefined for non-campaign scenarios). */
  readonly campaign?: string;
  /** B4M campaign: Skills bought per seat (CS-* ids). */
  readonly campaignSkills?: Readonly<Record<number, readonly string[]>>;
  /** B4M campaign: banked Skill Points per seat. */
  readonly campaignPoints?: Readonly<Record<number, number>>;
}

// ---------------------------------------------------------------------------
// Client -> Server
// ---------------------------------------------------------------------------

export type ClientMessage =
  | { readonly kind: 'createRoom'; readonly playerName: string; readonly scenario: ScenarioId; readonly partnerMode: boolean; readonly mainCharacterId?: string; readonly partnerCharacterId?: string; readonly skillSystem?: boolean; readonly customCards?: readonly string[]; readonly mansionAttachmentMode?: 1 | 2; readonly mercenariesBasicResources?: boolean; readonly usherMode?: boolean; readonly clockMode?: boolean; readonly ceMode?: boolean; readonly infectionMode?: boolean; readonly customStartingInventories?: boolean; readonly mercenaryMode?: boolean; readonly mercenaryTeamMode?: MercenaryTeamMode; readonly mercenarySeatTeams?: readonly number[]; readonly mercenaryDifficulty?: MercenaryDifficulty; readonly versusMode?: boolean }
  | { readonly kind: 'joinRoom'; readonly roomCode: string; readonly playerName: string }
  | { readonly kind: 'reconnect'; readonly token: string }
  | { readonly kind: 'leaveRoom' }
  /** Watch a room without playing: receive roomState + all-hidden stateSync. */
  | { readonly kind: 'spectate'; readonly roomCode: string }
  | { readonly kind: 'selectSeat'; readonly seat: number }
  /** Host control: fill an empty seat (or a specific seat) with a bot. */
  | { readonly kind: 'addBot'; readonly seat?: number }
  /** Host control: remove the bot sitting on `seat`. */
  | { readonly kind: 'removeBot'; readonly seat: number }
  /** Host control: change the scenario while still in the lobby. */
  | { readonly kind: 'setScenario'; readonly scenario: ScenarioId }
  /** Host control: enable/disable partner mode (Alliance expansion). */
  | { readonly kind: 'setPartnerMode'; readonly partnerMode: boolean }
  /** Host control: enable/disable the Mercenaries Skill System. */
  | { readonly kind: 'setSkillSystem'; readonly skillSystem: boolean }
  /** Host control: choose which custom cards (MX-001..) join the Mansion. */
  | { readonly kind: 'setCustomCards'; readonly customCards: readonly string[] }
  /** Host control: set mansion attachment mode (1 = single, 2 = multiple). */
  | { readonly kind: 'setMansionAttachmentMode'; readonly mansionAttachmentMode: 1 | 2 }
  /** Host control: swap the scenario's basic resources for the Mercenaries set's. */
  | { readonly kind: 'setMercenariesBasicResources'; readonly mercenariesBasicResources: boolean }
  /** Host control: enable/disable Fall of the House of Usher (3 random Locations in play). */
  | { readonly kind: 'setUsherMode'; readonly usherMode: boolean }
  /** Host control: enable/disable The House with a Clock in Its Walls (Locations in the Mansion). */
  | { readonly kind: 'setClockMode'; readonly clockMode: boolean }
  | { readonly kind: 'setCeMode'; readonly ceMode: boolean }
  | { readonly kind: 'setInfectionMode'; readonly infectionMode: boolean }
  | { readonly kind: 'setCustomStartingInventories'; readonly customStartingInventories: boolean }
  /** Host control: enable/disable Premier Mercenary Mode. */
  | { readonly kind: 'setMercenaryMode'; readonly mercenaryMode: boolean }
  /** Host control: enable/disable Premier Versus Mode (no Mansion, PvP). */
  | { readonly kind: 'setVersusMode'; readonly versusMode: boolean }
  /** Host control: choose Mercenary team composition (ffa / 2v2 / 1v3). */
  | { readonly kind: 'setMercenaryTeamMode'; readonly mercenaryTeamMode: MercenaryTeamMode }
  /** Host control: assign each room seat a Mercenary team index. */
  | { readonly kind: 'setMercenarySeatTeams'; readonly mercenarySeatTeams: readonly number[] }
  /** Host control: choose a Mercenaries difficulty mansion (null = the scenario's own). */
  | { readonly kind: 'setMercenaryDifficulty'; readonly mercenaryDifficulty: MercenaryDifficulty | null }
  /** Host control: Back For More Easy Mode (4 safe Rounds instead of 2). */
  | { readonly kind: 'setEasyMode'; readonly easyMode: boolean }
  /** B4M campaign: buy a Campaign Skill with this seat's banked points. */
  | { readonly kind: 'buyCampaignSkill'; readonly cardId: string }
  /** B4M campaign (host): overwrite every seat's banked Skill Points. */
  | { readonly kind: 'setCampaignPoints'; readonly points: Readonly<Record<number, number>> }
  /** B4M campaign (host): reset the campaign's Skills + points. */
  | { readonly kind: 'resetCampaign' }
  /** B4M campaign (host): bank the Chapter's points and return to the lobby. */
  | { readonly kind: 'returnToLobby' }
  /** B4M campaign (host): bank the Chapter's points and open the next Chapter. */
  | { readonly kind: 'nextChapter' }
  | { readonly kind: 'setCharacterSelection'; readonly mainCharacterId?: string; readonly partnerCharacterId?: string }
  /** Host control: start the game from the lobby. */
  | { readonly kind: 'startGame' }
  /** Send a game action to the authoritative server engine. */
  | { readonly kind: 'sendAction'; readonly action: Action }
  | { readonly kind: 'sendChat'; readonly text: string }
  | { readonly kind: 'ping'; readonly ts: number };

// ---------------------------------------------------------------------------
// Server -> Client
// ---------------------------------------------------------------------------

export type ServerMessage =
  /** Sent once, immediately after the socket connects. */
  | { readonly kind: 'welcome'; readonly clientId: string; readonly reconnectToken: string }
  /** Room snapshot change (lobby updates, seat changes, bot adds/removes). */
  | { readonly kind: 'roomState'; readonly room: RoomSnapshot }
  /** Lobby overview: every active room plus the total connected human players.
   *  Sent to clients that are not currently sitting in a room. */
  | { readonly kind: 'lobbyState'; readonly roomList: readonly RoomSnapshot[]; readonly totalPlayers: number }
  /** The host started the game; stateSync messages follow. */
  | { readonly kind: 'gameStarted' }
  /** Per-player sanitized game view for THIS client's seat. */
  | { readonly kind: 'stateSync'; readonly view: PlayerView }
  /** A client-sent action was rejected (invalid for the current state). */
  | { readonly kind: 'actionRejected'; readonly reason: string }
  | { readonly kind: 'playerJoined'; readonly player: PlayerInfo }
  | { readonly kind: 'playerLeft'; readonly seat: number }
  | { readonly kind: 'seatChanged'; readonly clientId: string; readonly seat: number }
  | { readonly kind: 'hostChanged'; readonly seat: number }
  | { readonly kind: 'chat'; readonly seat: number; readonly text: string }
  | { readonly kind: 'gameOver'; readonly winners: readonly number[]; readonly endReason?: string }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'pong'; readonly ts: number };

export type WireMessage = ClientMessage | ServerMessage;

// ---------------------------------------------------------------------------
// Encode / decode
// ---------------------------------------------------------------------------

export interface DecodeSuccess {
  readonly ok: true;
  readonly msg: WireMessage;
}

export interface DecodeFailure {
  readonly ok: false;
  readonly error: string;
}

export type DecodeResult = DecodeSuccess | DecodeFailure;

/** Serializes a wire message to a single JSON string (safe to send over WS). */
export function encodeMessage(msg: WireMessage): string {
  return JSON.stringify(msg);
}

/**
 * Parses a raw WS payload back into a typed message. Unknown kinds, malformed
 * JSON, and structurally invalid messages are rejected.
 */
export function decodeMessage(raw: string): DecodeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid JSON' };
  }
  return validateMessage(parsed);
}

/** Structural validation of an unknown value into a WireMessage. */
export function validateMessage(value: unknown): DecodeResult {
  if (typeof value !== 'object' || value === null) {
    return { ok: false, error: 'message must be an object' };
  }
  const kind = (value as { kind?: unknown }).kind;
  if (typeof kind !== 'string') {
    return { ok: false, error: 'message is missing a string kind' };
  }

  const k = kind as string;

  // Client kinds
  if (k === 'createRoom') {
    const m = value as { kind: string; playerName?: unknown; scenario?: unknown; partnerMode?: unknown; skillSystem?: unknown; customCards?: unknown; mansionAttachmentMode?: unknown; mercenariesBasicResources?: unknown; usherMode?: unknown; clockMode?: unknown; ceMode?: unknown; infectionMode?: unknown; customStartingInventories?: unknown; mercenaryMode?: unknown; mercenaryTeamMode?: unknown; mercenarySeatTeams?: unknown; mercenaryDifficulty?: unknown; versusMode?: unknown };
    if (typeof m.playerName !== 'string') {
      return { ok: false, error: 'createRoom requires a playerName string' };
    }
    if (!isKnownScenarioId(m.scenario)) {
      return { ok: false, error: 'createRoom requires a valid scenario' };
    }
    if (typeof m.partnerMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires a partnerMode boolean' };
    }
    if (m.skillSystem !== undefined && typeof m.skillSystem !== 'boolean') {
      return { ok: false, error: 'createRoom requires a skillSystem boolean when present' };
    }
    if (m.customCards !== undefined && (!Array.isArray(m.customCards) || m.customCards.some(c => typeof c !== 'string'))) {
      return { ok: false, error: 'createRoom requires a customCards string array when present' };
    }
    if (m.mansionAttachmentMode !== undefined && m.mansionAttachmentMode !== 1 && m.mansionAttachmentMode !== 2) {
      return { ok: false, error: 'createRoom requires mansionAttachmentMode to be 1 or 2 when present' };
    }
    if (m.mercenariesBasicResources !== undefined && typeof m.mercenariesBasicResources !== 'boolean') {
      return { ok: false, error: 'createRoom requires a mercenariesBasicResources boolean when present' };
    }
    if (m.usherMode !== undefined && typeof m.usherMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires an usherMode boolean when present' };
    }
    if (m.clockMode !== undefined && typeof m.clockMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires a clockMode boolean when present' };
    }
    if (m.ceMode !== undefined && typeof m.ceMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires a ceMode boolean when present' };
    }
    if (m.infectionMode !== undefined && typeof m.infectionMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires an infectionMode boolean when present' };
    }
    if (m.customStartingInventories !== undefined && typeof m.customStartingInventories !== 'boolean') {
      return { ok: false, error: 'createRoom requires a customStartingInventories boolean when present' };
    }
    if (m.mercenaryMode !== undefined && typeof m.mercenaryMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires a mercenaryMode boolean when present' };
    }
    if (m.mercenaryTeamMode !== undefined && m.mercenaryTeamMode !== 'ffa' && m.mercenaryTeamMode !== '2v2' && m.mercenaryTeamMode !== '1v3') {
      return { ok: false, error: 'createRoom requires mercenaryTeamMode ffa, 2v2 or 1v3 when present' };
    }
    if (m.mercenarySeatTeams !== undefined && (!Array.isArray(m.mercenarySeatTeams) || m.mercenarySeatTeams.some(n => typeof n !== 'number' || !Number.isInteger(n) || n < 0))) {
      return { ok: false, error: 'createRoom requires a mercenarySeatTeams non-negative integer array when present' };
    }
    if (m.mercenaryDifficulty !== undefined && !isKnownMercenaryDifficulty(m.mercenaryDifficulty)) {
      return { ok: false, error: 'createRoom requires mercenaryDifficulty theCult, tribalTechnology or majiniRock when present' };
    }
    if (m.versusMode !== undefined && typeof m.versusMode !== 'boolean') {
      return { ok: false, error: 'createRoom requires a versusMode boolean when present' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setVersusMode') {
    const m = value as { kind: string; versusMode?: unknown };
    if (typeof m.versusMode !== 'boolean') {
      return { ok: false, error: 'setVersusMode requires a versusMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setScenario') {
    const m = value as { kind: string; scenario?: unknown };
    if (!isKnownScenarioId(m.scenario)) {
      return { ok: false, error: 'setScenario requires a valid scenario' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setPartnerMode') {
    const m = value as { kind: string; partnerMode?: unknown };
    if (typeof m.partnerMode !== 'boolean') {
      return { ok: false, error: 'setPartnerMode requires a partnerMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setSkillSystem') {
    const m = value as { kind: string; skillSystem?: unknown };
    if (typeof m.skillSystem !== 'boolean') {
      return { ok: false, error: 'setSkillSystem requires a skillSystem boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setCustomCards') {
    const m = value as { kind: string; customCards?: unknown };
    if (!Array.isArray(m.customCards) || m.customCards.some(c => typeof c !== 'string')) {
      return { ok: false, error: 'setCustomCards requires a customCards string array' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setMansionAttachmentMode') {
    const m = value as { kind: string; mansionAttachmentMode?: unknown };
    if (m.mansionAttachmentMode !== 1 && m.mansionAttachmentMode !== 2) {
      return { ok: false, error: 'setMansionAttachmentMode requires mansionAttachmentMode to be 1 or 2' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setMercenariesBasicResources') {
    const m = value as { kind: string; mercenariesBasicResources?: unknown };
    if (typeof m.mercenariesBasicResources !== 'boolean') {
      return { ok: false, error: 'setMercenariesBasicResources requires a mercenariesBasicResources boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setUsherMode') {
    const m = value as { kind: string; usherMode?: unknown };
    if (typeof m.usherMode !== 'boolean') {
      return { ok: false, error: 'setUsherMode requires an usherMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setClockMode') {
    const m = value as { kind: string; clockMode?: unknown };
    if (typeof m.clockMode !== 'boolean') {
      return { ok: false, error: 'setClockMode requires a clockMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setCeMode') {
    const m = value as { kind: string; ceMode?: unknown };
    if (typeof m.ceMode !== 'boolean') {
      return { ok: false, error: 'setCeMode requires a ceMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setInfectionMode') {
    const m = value as { kind: string; infectionMode?: unknown };
    if (typeof m.infectionMode !== 'boolean') {
      return { ok: false, error: 'setInfectionMode requires an infectionMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setCustomStartingInventories') {
    const m = value as { kind: string; customStartingInventories?: unknown };
    if (typeof m.customStartingInventories !== 'boolean') {
      return { ok: false, error: 'setCustomStartingInventories requires a customStartingInventories boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setMercenaryMode') {
    const m = value as { kind: string; mercenaryMode?: unknown };
    if (typeof m.mercenaryMode !== 'boolean') {
      return { ok: false, error: 'setMercenaryMode requires a mercenaryMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setMercenaryTeamMode') {
    const m = value as { kind: string; mercenaryTeamMode?: unknown };
    if (m.mercenaryTeamMode !== 'ffa' && m.mercenaryTeamMode !== '2v2' && m.mercenaryTeamMode !== '1v3') {
      return { ok: false, error: 'setMercenaryTeamMode requires ffa, 2v2 or 1v3' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setMercenarySeatTeams') {
    const m = value as { kind: string; mercenarySeatTeams?: unknown };
    if (!Array.isArray(m.mercenarySeatTeams) || m.mercenarySeatTeams.some(n => typeof n !== 'number' || !Number.isInteger(n) || n < 0)) {
      return { ok: false, error: 'setMercenarySeatTeams requires a non-negative integer array' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setMercenaryDifficulty') {
    const m = value as { kind: string; mercenaryDifficulty?: unknown };
    if (m.mercenaryDifficulty !== null && !isKnownMercenaryDifficulty(m.mercenaryDifficulty)) {
      return { ok: false, error: 'setMercenaryDifficulty requires theCult, tribalTechnology, majiniRock or null' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setEasyMode') {
    const m = value as { kind: string; easyMode?: unknown };
    if (typeof m.easyMode !== 'boolean') {
      return { ok: false, error: 'setEasyMode requires an easyMode boolean' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'buyCampaignSkill') {
    const m = value as { kind: string; cardId?: unknown };
    if (typeof m.cardId !== 'string') {
      return { ok: false, error: 'buyCampaignSkill requires a cardId string' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setCampaignPoints') {
    const m = value as { kind: string; points?: unknown };
    if (typeof m.points !== 'object' || m.points === null || Array.isArray(m.points)) {
      return { ok: false, error: 'setCampaignPoints requires a points object' };
    }
    for (const [seat, points] of Object.entries(m.points as Record<string, unknown>)) {
      if (!/^\d+$/.test(seat) || typeof points !== 'number' || !Number.isFinite(points)) {
        return { ok: false, error: 'setCampaignPoints requires numeric points keyed by seat' };
      }
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'resetCampaign') {
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'returnToLobby') {
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'nextChapter') {
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'setCharacterSelection') {
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'leaveRoom' || k === 'startGame') {
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'joinRoom') {
    const m = value as { kind: string; roomCode?: unknown; playerName?: unknown };
    if (typeof m.roomCode !== 'string' || typeof m.playerName !== 'string') {
      return { ok: false, error: 'joinRoom requires roomCode and playerName strings' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'reconnect') {
    const m = value as { kind: string; token?: unknown };
    if (typeof m.token !== 'string') return { ok: false, error: 'reconnect requires a token string' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'spectate') {
    const m = value as { kind: string; roomCode?: unknown };
    if (typeof m.roomCode !== 'string') return { ok: false, error: 'spectate requires a roomCode string' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'selectSeat' || k === 'removeBot') {
    const m = value as { kind: string; seat?: unknown };
    if (typeof m.seat !== 'number' || !Number.isInteger(m.seat) || m.seat < 0) {
      return { ok: false, error: `${k} requires a non-negative integer seat` };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'addBot') {
    const m = value as { kind: string; seat?: unknown };
    if (m.seat !== undefined && (typeof m.seat !== 'number' || !Number.isInteger(m.seat) || m.seat < 0)) {
      return { ok: false, error: 'addBot seat must be a non-negative integer when present' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'sendAction') {
    const m = value as { kind: string; action?: unknown };
    if (typeof m.action !== 'object' || m.action === null) {
      return { ok: false, error: 'sendAction requires an action object' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'sendChat') {
    const m = value as { kind: string; text?: unknown };
    if (typeof m.text !== 'string') return { ok: false, error: 'sendChat requires a text string' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'ping') {
    const m = value as { kind: string; ts?: unknown };
    if (typeof m.ts !== 'number') return { ok: false, error: 'ping requires a numeric ts' };
    return { ok: true, msg: value as WireMessage };
  }

  // Server kinds
  if (k === 'welcome') {
    const m = value as { kind: string; clientId?: unknown; reconnectToken?: unknown };
    if (typeof m.clientId !== 'string' || typeof m.reconnectToken !== 'string') {
      return { ok: false, error: 'welcome requires clientId and reconnectToken strings' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'roomState') {
    const m = value as { kind: string; room?: unknown };
    if (typeof m.room !== 'object' || m.room === null) return { ok: false, error: 'roomState requires a room object' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'lobbyState') {
    const m = value as { kind: string; roomList?: unknown; totalPlayers?: unknown };
    if (!Array.isArray(m.roomList)) return { ok: false, error: 'lobbyState requires a roomList array' };
    if (typeof m.totalPlayers !== 'number') return { ok: false, error: 'lobbyState requires a numeric totalPlayers' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'stateSync') {
    const m = value as { kind: string; view?: unknown };
    if (typeof m.view !== 'object' || m.view === null) return { ok: false, error: 'stateSync requires a view object' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'gameStarted' || k === 'playerLeft') {
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'actionRejected' || k === 'error') {
    const m = value as { kind: string; reason?: unknown; message?: unknown };
    const field: unknown = k === 'actionRejected' ? m.reason : m.message;
    if (typeof field !== 'string') return { ok: false, error: `${k} requires a string payload` };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'playerJoined') {
    const m = value as { kind: string; player?: unknown };
    if (typeof m.player !== 'object' || m.player === null) return { ok: false, error: 'playerJoined requires a player object' };
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'seatChanged' || k === 'hostChanged') {
    const m = value as { kind: string; seat?: unknown };
    if (typeof m.seat !== 'number' || !Number.isInteger(m.seat) || m.seat < 0) {
      return { ok: false, error: `${k} requires a non-negative integer seat` };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'chat') {
    const m = value as { kind: string; seat?: unknown; text?: unknown };
    if (typeof m.seat !== 'number' || typeof m.text !== 'string') {
      return { ok: false, error: 'chat requires a numeric seat and string text' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'gameOver') {
    const m = value as { kind: string; winners?: unknown };
    if (!Array.isArray(m.winners) || m.winners.some(w => typeof w !== 'number')) {
      return { ok: false, error: 'gameOver requires a numeric winners array' };
    }
    return { ok: true, msg: value as WireMessage };
  }
  if (k === 'pong') {
    const m = value as { kind: string; ts?: unknown };
    if (typeof m.ts !== 'number') return { ok: false, error: 'pong requires a numeric ts' };
    return { ok: true, msg: value as WireMessage };
  }

  return { ok: false, error: `unknown message kind: ${k}` };
}