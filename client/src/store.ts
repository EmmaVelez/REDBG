import { create } from 'zustand';
import type { ServerMessage, RoomSnapshot, ClientMessage } from '@re/server';
import type { PlayerView, GameState, Action, ScenarioId } from '@re/game-core';
import { seatAwaitingAction, b4mBuyCampaignSkill, b4mCampaignPointsEarned, b4mNextChapterScenario, b4mCampaignOfScenario, isBackForMoreScenario, BACK_FOR_MORE_CARDS } from '@re/game-core';
import type { ConnectionStatus, GameSocket } from './net/ws';
import { createHotseatGame, applyHotseatAction, hotseatView } from './hotseat';
import type { HotseatResult, HotseatOptions } from './hotseat';

/**
 * M4-T02: client store fed by server state.
 *
 * A single zustand store is the source of truth for the UI. The network
 * layer (net/ws.ts) decodes ServerMessages and funnels them through
 * `handleServerMessage`; component actions call `dispatch` which routes
 * through the injected socket. Everything here is derived state — the
 * server is authoritative.
 */

export interface ChatEntry {
  readonly seat: number;
  readonly text: string;
}

/** Pass-and-play hot-seat session (M4-T10): the engine runs in the browser. */
export interface HotseatSession {
  readonly names: readonly string[];
  readonly seed: number;
  readonly scenario: ScenarioId;
  /** The full authoritative engine state (never sanitized). */
  readonly game: GameState;
  /** Which seat currently holds the device and may see their own cards. */
  readonly viewerSeat: number;
  /** True when the turn moved off the viewer and the device must be passed. */
  readonly passPending: boolean;
  /** Launch options, so Next Chapter can restart with the same setup. */
  readonly opts: HotseatOptions;
}

/** App view mode — which major screen is active. */
export type ViewMode = 'lobby' | 'game' | 'cardReference';

/** Campaign progress that outlives a single pass-and-play Chapter: the
 *  Skills each seat has bought plus its banked Skill Points. Online rooms
 *  keep the same shape on the server (`RoomSnapshot.campaignSkills`). */
export interface CampaignProgress {
  readonly points: Readonly<Record<number, number>>;
  readonly skills: Readonly<Record<number, readonly string[]>>;
  /** Which B4M campaign these Skills belong to (used for per-campaign reset). */
  readonly campaign?: string;
  /** After a Chapter win, the next scenario the lobby should preselect. */
  readonly nextScenario?: string;
}

const EMPTY_CAMPAIGN: CampaignProgress = { points: {}, skills: {} };

/**
 * A finished Back For More Chapter banks Skill Points: each seat earns its
 * Decorations x the number of players in the game.
 */
function bankedCampaign(campaign: CampaignProgress, game: GameState): CampaignProgress {
  const players = game.seats.length;
  const points = { ...campaign.points };
  for (const seat of game.seats) {
    points[seat.seat] = (points[seat.seat] ?? 0) + b4mCampaignPointsEarned(seat.decorations ?? 0, players);
  }
  return { ...campaign, points };
}

interface GameStoreState {
  readonly status: ConnectionStatus;
  readonly clientId: string | null;
  readonly room: RoomSnapshot | null;
  /** Lobby overview: every active room (landing screen only). */
  readonly lobbyRooms: readonly RoomSnapshot[];
  /** Total connected human players across all rooms (landing screen only). */
  readonly totalPlayers: number;
  readonly view: PlayerView | null;
  readonly chat: readonly ChatEntry[];
  readonly lastError: string | null;
  readonly gameOver: { readonly winners: readonly number[]; readonly endReason?: string } | null;
  readonly mySeat: number;
  readonly hotseat: HotseatSession | null;
  /** Pass-and-play campaign shop + banked points (B4M Chapters). */
  readonly campaign: CampaignProgress;
  /** Last pass-and-play launch, so Next Chapter keeps the same players and options. */
  readonly lastHotseat: { readonly names: readonly string[]; readonly opts: HotseatOptions } | null;
  /** Current app view mode — lobby, in-game, or card reference. */
  readonly viewMode: ViewMode;
}

export interface GameStore extends GameStoreState {
  readonly setStatus: (s: ConnectionStatus) => void;
  readonly handleServerMessage: (msg: ServerMessage) => void;
  readonly dispatch: (msg: ClientMessage, opts?: { readonly silent?: boolean }) => boolean;
  readonly bindSocket: (socket: GameSocket) => void;
  readonly startHotseat: (names: readonly string[], seed: number, scenario?: ScenarioId, opts?: HotseatOptions) => void;
  readonly hotseatAction: (action: Action) => void;
  /** The new holder taps the pass screen: reveal their hand, unpause. */
  readonly continuePass: () => void;
  readonly quitHotseat: () => void;
  /** Server room: leave to the lobby after game over (clears room/view/gameOver). */
  readonly leaveToLobby: () => void;
  /** Server room (B4M): bank the Chapter points and return the room to its lobby. */
  readonly returnToLobby: () => void;
  /** Server room (B4M): bank the Chapter points and open the next Chapter in the lobby. */
  readonly nextChapter: () => void;
  /** Pass-and-play (B4M): bank the Chapter points and start the next Chapter. */
  readonly advanceHotseatChapter: () => void;
  /** Pass-and-play campaign: buy a Campaign Skill with the seat's banked points. */
  readonly buyCampaignSkill: (seat: number, cardId: string) => void;
  /** Pass-and-play campaign (local): overwrite the banked Skill Points. */
  readonly setCampaignPoints: (points: Readonly<Record<number, number>>) => void;
  /** Pass-and-play campaign: clear Skills + points. */
  readonly resetCampaign: () => void;
  /** Switch to a different app view mode. */
  readonly setViewMode: (mode: ViewMode) => void;
}

const initial = (): GameStoreState => ({
  status: 'disconnected',
  clientId: null,
  room: null,
  lobbyRooms: [],
  totalPlayers: 0,
  view: null,
  chat: [],
  lastError: null,
  gameOver: null,
  mySeat: -1,
  hotseat: null,
  campaign: EMPTY_CAMPAIGN,
  lastHotseat: null,
  viewMode: 'lobby',
});

/** Injected by bindSocket; lives outside store state because it's not UI data. */
let socketForDispatch: GameSocket | null = null;

export const useGameStore = create<GameStore>((set, get) => ({
  ...initial(),
  setStatus: s => set({ status: s }),
  handleServerMessage: msg => {
    const s = get();
    switch (msg.kind) {
      case 'welcome':
        set({ clientId: msg.clientId });
        return;
      case 'roomState':
        set({
          room: msg.room,
          lastError: null,
          // Returning to the lobby (host finished / advanced a Chapter) drops
          // everyone back to the lobby, not a stale end-of-game board.
          ...(msg.room.phase === 'lobby' ? { view: null, gameOver: null, mySeat: -1 } : {}),
        });
        return;
      case 'lobbyState':
        set({ lobbyRooms: msg.roomList, totalPlayers: msg.totalPlayers });
        return;
      case 'stateSync':
        set({ view: msg.view, mySeat: msg.view.seat });
        return;
      case 'gameStarted':
        set({ gameOver: null });
        return;
      case 'actionRejected':
        set({ lastError: msg.reason });
        return;
      case 'chat':
        set({ chat: [...s.chat.slice(-99), { seat: msg.seat, text: msg.text }] });
        return;
      case 'gameOver':
        set({ gameOver: { winners: msg.winners, endReason: msg.endReason } });
        return;
      case 'error':
        set({ lastError: msg.message });
        return;
      default:
        return;
    }
  },
  dispatch: (msg, opts) => {
    const s = get();
    // Hot-seat mode: the engine runs in-browser; game actions apply locally
    // and never touch the socket. Other message kinds are not meaningful here.
    if (s.hotseat !== null) {
      if (msg.kind === 'sendAction') {
        s.hotseatAction(msg.action);
        return true;
      }
      set({ lastError: 'offline pass-and-play game — no network actions' });
      return false;
    }
    const socket = socketForDispatch;
    if (socket === null) {
      if (opts?.silent !== true) set({ lastError: 'not connected' });
      return false;
    }
    const sent = socket.send(msg);
    if (!sent) set({ lastError: 'send queue full' });
    return sent;
  },
  bindSocket: socket => {
    socketForDispatch = socket;
    socket.connect();
  },
  startHotseat: (names, seed, scenario = 'firstTimer', opts = {}) => {
    const existing = get().campaign;
    const campaignId = b4mCampaignOfScenario(scenario);
    // Starting a Chapter consumes the Next Chapter hint (the pass-and-play
    // picker preselects it, then it is cleared here).
    const campaign: CampaignProgress = {
      points: existing.points,
      skills: existing.skills,
      ...(campaignId !== undefined
        ? { campaign: campaignId }
        : existing.campaign !== undefined
          ? { campaign: existing.campaign }
          : {}),
    };
    const game = createHotseatGame(names, seed, scenario, {
      ...opts,
      ...(isBackForMoreScenario(scenario) ? { campaignSkills: campaign.skills, campaignPoints: campaign.points } : {}),
    });
    const viewerSeat = game.activeSeat;
    set({
      hotseat: { names, seed, scenario, game, viewerSeat, passPending: false, opts },
      view: hotseatView(game, viewerSeat),
      mySeat: viewerSeat,
      gameOver: null,
      room: null,
      lastError: null,
      campaign,
      lastHotseat: { names, opts },
    });
  },
  hotseatAction: action => {
    const s = get();
    const hs = s.hotseat;
    if (hs === null) {
      set({ lastError: 'no hot-seat game running' });
      return;
    }
    if (s.gameOver !== null) {
      set({ lastError: 'game over' });
      return;
    }
    const result: HotseatResult = applyHotseatAction(hs.game, action);
    if (!result.ok) {
      set({ lastError: result.reason ?? 'action rejected' });
      return;
    }
    const game = result.state;
    // After endTurn the active seat advanced: the device must be passed
    // before the next player may reveal their hand. Everything else (plays,
    // buys, explores) keeps the same viewer.
    // During the opening Skill Draft the device passes to the draft's
    // pick/keep seat, not the active seat (which stays 0 until the draft ends).
    const holderSeat = seatAwaitingAction(game);
    const passPending = holderSeat !== hs.viewerSeat && !result.gameOver;
    set({
      hotseat: { ...hs, game, passPending },
      view: passPending ? s.view : hotseatView(game, hs.viewerSeat),
      lastError: null,
      gameOver: result.gameOver ? { winners: result.winners, endReason: result.endReason } : null,
    });
  },
  continuePass: () => {
    const s = get();
    const hs = s.hotseat;
    if (hs === null) return;
    const viewerSeat = seatAwaitingAction(hs.game);
    set({
      hotseat: { ...hs, viewerSeat, passPending: false },
      view: hotseatView(hs.game, viewerSeat),
      mySeat: viewerSeat,
    });
  },
  quitHotseat: () => {
    const s = get();
    const hs = s.hotseat;
    let campaign = s.campaign;
    // A completed Back For More Chapter banks Skill Points for the next one.
    if (hs !== null && s.gameOver !== null && isBackForMoreScenario(hs.scenario)) {
      campaign = bankedCampaign(campaign, hs.game);
    }
    set({ hotseat: null, view: null, mySeat: -1, gameOver: null, lastError: null, campaign });
  },
  leaveToLobby: () => {
    get().dispatch({ kind: 'leaveRoom' }, { silent: true });
    set({ room: null, view: null, mySeat: -1, gameOver: null, lastError: null, chat: [] });
  },
  returnToLobby: () => {
    get().dispatch({ kind: 'returnToLobby' });
    set({ view: null, mySeat: -1, gameOver: null });
  },
  nextChapter: () => {
    get().dispatch({ kind: 'nextChapter' });
    set({ view: null, mySeat: -1, gameOver: null });
  },
  advanceHotseatChapter: () => {
    const s = get();
    const hs = s.hotseat;
    if (hs === null) return;
    const next = b4mNextChapterScenario(hs.scenario);
    if (next === undefined) return;
    const banked = isBackForMoreScenario(hs.scenario) ? bankedCampaign(s.campaign, hs.game) : s.campaign;
    // Back to the lobby (the campaign shop lives there) with the next Chapter
    // preselected, so points can be spent between Chapters.
    set({
      hotseat: null,
      view: null,
      mySeat: -1,
      gameOver: null,
      lastError: null,
      campaign: { ...banked, nextScenario: next },
    });
  },
  buyCampaignSkill: (seat, cardId) => {
    const def = BACK_FOR_MORE_CARDS.find(c => c.id === cardId);
    if (def === undefined) return;
    const campaign = get().campaign;
    const result = b4mBuyCampaignSkill(campaign.points[seat] ?? 0, campaign.skills[seat] ?? [], def);
    if (result === undefined) {
      set({ lastError: 'Campaign Skill cannot be bought (already owned or not enough points)' });
      return;
    }
    set({
      campaign: {
        ...campaign,
        points: { ...campaign.points, [seat]: result.points },
        skills: { ...campaign.skills, [seat]: result.owned },
      },
      lastError: null,
    });
  },
  setCampaignPoints: points => set({ campaign: { ...get().campaign, points } }),
  resetCampaign: () => set({ campaign: EMPTY_CAMPAIGN }),
  setViewMode: (mode: ViewMode) => set({ viewMode: mode }),
}));