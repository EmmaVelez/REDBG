import type { PlayerInfo, RoomPhase, RoomSnapshot } from './protocol';
import { ALL_CARDS, CUSTOM_CARDS, canBePartner, BACK_FOR_MORE_CAMPAIGN_SKILLS, b4mCampaignOfScenario, supportsVersusMode, supportsMercenaryDifficulty } from '@re/game-core';
import type { ScenarioId, MercenaryTeamMode, MercenaryDifficulty } from '@re/game-core';

/**
 * In-memory room store (M3-T02). Rooms hold players (humans + bots) in seats,
 * with a 6-char invite code and a host (the creator) who controls bots and
 * game start. Pure factory: createRoomStore() returns a fresh store whose
 * internal Map/bot-counter are closed over — two stores never share state.
 */

export interface Room {
  readonly roomCode: string;
  /** 'lobby' until the host starts the game, then 'playing'. */
  readonly phase: RoomPhase;
  readonly maxSeats: number;
  /** Which scenario's resource piles the game will use (host-set, lobby only). */
  readonly scenario: ScenarioId;
  /** All players, in join order (bots are players with isBot: true). */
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
  /** Last Back For More campaign this room played (used to reset on a switch). */
  readonly campaign?: string;
  /** B4M campaign: Skills bought per seat (CS-* ids). */
  readonly campaignSkills?: Readonly<Record<number, readonly string[]>>;
  /** B4M campaign: banked Skill Points per seat. */
  readonly campaignPoints?: Readonly<Record<number, number>>;
}

export interface RoomStore {
  readonly rooms: ReadonlyMap<string, Room>;
  /** Create a room; the creator becomes host seated at 0. Returns the new room. */
  createRoom(clientId: string, name: string, scenario?: ScenarioId, partnerMode?: boolean, mainCharacterId?: string, partnerCharacterId?: string, skillSystem?: boolean, customCards?: readonly string[], mansionAttachmentMode?: 1 | 2, mercenariesBasicResources?: boolean, usherMode?: boolean, clockMode?: boolean, ceMode?: boolean, infectionMode?: boolean, customStartingInventories?: boolean, mercenaryMode?: boolean, mercenaryTeamMode?: MercenaryTeamMode, mercenarySeatTeams?: readonly number[], versusMode?: boolean, mercenaryDifficulty?: MercenaryDifficulty): Room;
  /** Add an unseated player (seat -1) to a lobby room. */
  joinRoom(roomCode: string, clientId: string, name: string): Room;
  /** Remove a player; host leaves -> lowest-seat remaining becomes host;
   *  room empty -> deleted. Returns undefined when the room was removed. */
  leaveRoom(roomCode: string, clientId: string): Room | undefined;
  /** Assign the player to a free seat. */
  selectSeat(roomCode: string, clientId: string, seat: number): Room;
  /** Host only, lobby only: add a bot to a seat (default: first free). */
  addBot(roomCode: string, hostClientId: string, seat?: number): Room;
  /** Host only, lobby only: remove the bot at a seat (only actual bots). */
  removeBot(roomCode: string, hostClientId: string, seat: number): Room;
  /** Host only, lobby only: change the scenario. */
  setScenario(roomCode: string, hostClientId: string, scenario: ScenarioId): Room;
  /** Host only, lobby only: set partner mode. */
  setPartnerMode(roomCode: string, hostClientId: string, partnerMode: boolean): Room;
  /** Host only, lobby only: enable/disable the Mercenaries Skill System. */
  setSkillSystem(roomCode: string, hostClientId: string, skillSystem: boolean): Room;
  /** Host only, lobby only: choose which custom cards join the Mansion. */
  setCustomCards(roomCode: string, hostClientId: string, customCards: readonly string[]): Room;
  /** Host only, lobby only: set mansion attachment mode (1 = single, 2 = multiple). */
  setMansionAttachmentMode(roomCode: string, hostClientId: string, mansionAttachmentMode: 1 | 2): Room;
  /** Host only, lobby only: swap the scenario's basic resources for the Mercenaries set's. */
  setMercenariesBasicResources(roomCode: string, hostClientId: string, mercenariesBasicResources: boolean): Room;
  /** Host only, lobby only: enable/disable Fall of the House of Usher. */
  setUsherMode(roomCode: string, hostClientId: string, usherMode: boolean): Room;
  /** Host only, lobby only: enable/disable The House with a Clock in Its Walls. */
  setClockMode(roomCode: string, hostClientId: string, clockMode: boolean): Room;
  /** Host only, lobby only: enable/disable CE mode (random CE-001..CE-012 events). */
  setCeMode(roomCode: string, hostClientId: string, ceMode: boolean): Room;
  /** Host only, lobby only: enable/disable the INFECTION game mode. */
  setInfectionMode(roomCode: string, hostClientId: string, infectionMode: boolean): Room;
  /** Host only, lobby only: enable/disable Custom Starting Inventories. */
  setCustomStartingInventories(roomCode: string, hostClientId: string, customStartingInventories: boolean): Room;
  /** Host only, lobby only: enable/disable Premier Mercenary Mode. */
  setMercenaryMode(roomCode: string, hostClientId: string, mercenaryMode: boolean): Room;
  /** Host only, lobby only: enable/disable Premier Versus Mode. */
  setVersusMode(roomCode: string, hostClientId: string, versusMode: boolean): Room;
  /** Host only, lobby only: choose the Mercenary team composition. */
  setMercenaryTeamMode(roomCode: string, hostClientId: string, mercenaryTeamMode: MercenaryTeamMode): Room;
  /** Host only, lobby only: assign each room seat a Mercenary team index. */
  setMercenarySeatTeams(roomCode: string, hostClientId: string, mercenarySeatTeams: readonly number[]): Room;
  /** Host only, lobby only: choose a Mercenaries difficulty mansion (null clears). */
  setMercenaryDifficulty(roomCode: string, hostClientId: string, mercenaryDifficulty: MercenaryDifficulty | null): Room;
  /** Host only, lobby only: Back For More Easy Mode (4 safe Rounds). */
  setEasyMode(roomCode: string, hostClientId: string, easyMode: boolean): Room;
  /** B4M campaign: a seated player buys a Campaign Skill with their points. */
  buyCampaignSkill(roomCode: string, clientId: string, cardId: string): Room;
  /** B4M campaign (host): overwrite every seat's banked Skill Points. */
  setCampaignPoints(roomCode: string, hostClientId: string, points: Readonly<Record<number, number>>): Room;
  /** B4M campaign (host): clear Skills + points for a new campaign. */
  resetCampaign(roomCode: string, hostClientId: string): Room;
  /** B4M campaign (host): end the Chapter and return the room to its lobby. */
  returnToLobby(roomCode: string, hostClientId: string): Room;
  /** B4M campaign (host): banked points already applied - open the next Chapter in the lobby. */
  advanceChapter(roomCode: string, hostClientId: string, scenario: ScenarioId): Room;
  /** Host only, lobby only: set host character selection. */
  setCharacterSelection(roomCode: string, hostClientId: string, mainCharacterId?: string, partnerCharacterId?: string): Room;
  /** Host only, lobby only: flip phase to 'playing'. */
  startGame(roomCode: string, hostClientId: string): Room;
  /** Mark a player's connection state (used on ws open/close + reconnect). */
  setConnected(roomCode: string, clientId: string, connected: boolean): Room;
  getRoom(roomCode: string): Room | undefined;
  /** Converts a Room into the protocol snapshot shape. */
  toSnapshot(room: Room): RoomSnapshot;
}

/** 32-char confusion-free alphabet: no I, O, 0, 1. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_SEATS = 4;
const MAX_CODE_TRIES = 10;

/**
 * Characters that can only ever be a Main character (Chris L1: cannot receive
 * attachments) — never a legal Partner pick. Mirrors the engine's setup rule
 * so an illegal selection is rejected in the lobby instead of at game start.
 */
const MAIN_ONLY_CHARACTERS: ReadonlySet<string> = new Set(
  [...ALL_CARDS, ...CUSTOM_CARDS]
    .filter(c => c.type === 'character' && !canBePartner(c))
    .map(c => c.id),
);

const requireLegalPartner = (partnerCharacterId: string | undefined): void => {
  if (partnerCharacterId !== undefined && MAIN_ONLY_CHARACTERS.has(partnerCharacterId)) {
    throw new Error(`character ${partnerCharacterId} cannot be a partner`);
  }
};

export function createRoomStore(rand: () => number = Math.random): RoomStore {
  const rooms = new Map<string, Room>();
  /** roomCode -> clientId of the current host (default = creator). */
  const hosts = new Map<string, string>();
  let botCounter = 0;

  const generateCode = (): string => {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      const index = Math.floor(rand() * ALPHABET.length);
      code += ALPHABET[index] ?? 'A';
    }
    return code;
  };

  const allocateCode = (): string => {
    for (let attempt = 0; attempt < MAX_CODE_TRIES; attempt++) {
      const code = generateCode();
      if (!rooms.has(code)) {
        return code;
      }
    }
    throw new Error('could not allocate room code');
  };

  const requireRoom = (roomCode: string): Room => {
    const room = rooms.get(roomCode);
    if (room === undefined) {
      throw new Error('not found');
    }
    return room;
  };

  const requireLobby = (room: Room): void => {
    if (room.phase !== 'lobby') {
      throw new Error('game already started');
    }
  };

  const requireHost = (roomCode: string, hostClientId: string): void => {
    if (hosts.get(roomCode) !== hostClientId) {
      throw new Error('not the host');
    }
  };

  const findPlayer = (room: Room, clientId: string): PlayerInfo | undefined =>
    room.players.find(p => p.clientId === clientId);

  const seatOccupied = (room: Room, seat: number): boolean =>
    room.players.some(p => p.seat === seat);

  const save = (roomCode: string, room: Room): Room => {
    rooms.set(roomCode, room);
    return room;
  };

  return {
    rooms,

    createRoom(clientId: string, name: string, scenario: ScenarioId = 'firstTimer', partnerMode: boolean = false, mainCharacterId?: string, partnerCharacterId?: string, skillSystem: boolean = false, customCards: readonly string[] = [], mansionAttachmentMode: 1 | 2 = 1, mercenariesBasicResources: boolean = false, usherMode: boolean = false, clockMode: boolean = false, ceMode: boolean = false, infectionMode: boolean = false, customStartingInventories: boolean = false, mercenaryMode: boolean = false, mercenaryTeamMode: MercenaryTeamMode = 'ffa', mercenarySeatTeams: readonly number[] = [], versusMode: boolean = false, mercenaryDifficulty?: MercenaryDifficulty): Room {
      requireLegalPartner(partnerCharacterId);
      if (versusMode && !supportsVersusMode(scenario)) {
        throw new Error('scenario does not support Versus Mode');
      }
      if (mercenaryDifficulty !== undefined && !supportsMercenaryDifficulty(scenario)) {
        throw new Error('scenario does not support a Mercenaries difficulty mansion');
      }
      const roomCode = allocateCode();
      const room: Room = {
        roomCode,
        phase: 'lobby',
        maxSeats: MAX_SEATS,
        scenario,
        players: [{ clientId, name, seat: 0, isBot: false, connected: true, mainCharacterId, partnerCharacterId }],
        partnerMode,
        skillSystem,
        customCards,
        mansionAttachmentMode,
        mercenariesBasicResources,
        usherMode,
        clockMode,
        ceMode,
        infectionMode,
        customStartingInventories,
        mercenaryMode: versusMode ? false : mercenaryMode,
        mercenaryTeamMode,
        mercenarySeatTeams,
        mercenaryDifficulty: versusMode ? undefined : mercenaryDifficulty,
        versusMode,
        easyMode: false,
        campaign: b4mCampaignOfScenario(scenario),
        campaignSkills: {},
        campaignPoints: {},
      };
      save(roomCode, room);
      hosts.set(roomCode, clientId);
      return room;
    },

    joinRoom(roomCode: string, clientId: string, name: string): Room {
      const room = requireRoom(roomCode);
      if (findPlayer(room, clientId) !== undefined) {
        throw new Error('already in room');
      }
      if (room.players.length >= room.maxSeats) {
        throw new Error('room is full');
      }
      const next: Room = {
        ...room,
        players: [
          ...room.players,
          { clientId, name, seat: -1, isBot: false, connected: true },
        ],
      };
      return save(roomCode, next);
    },

    leaveRoom(roomCode: string, clientId: string): Room | undefined {
      const room = rooms.get(roomCode);
      if (room === undefined) {
        return undefined;
      }
      const players = room.players.filter(p => p.clientId !== clientId);
      if (players.length === 0) {
        rooms.delete(roomCode);
        hosts.delete(roomCode);
        return undefined;
      }
      if (hosts.get(roomCode) === clientId) {
        // Host left: promote the remaining player with the lowest seat
        // value (including -1 for unseated players).
        let newHost: PlayerInfo | undefined;
        for (const p of players) {
          if (newHost === undefined || p.seat < newHost.seat) {
            newHost = p;
          }
        }
        if (newHost !== undefined) {
          hosts.set(roomCode, newHost.clientId);
        }
      }
      return save(roomCode, {
        ...room,
        players,
        ...(room.campaignSkills !== undefined || room.campaignPoints !== undefined
          ? {
              campaignSkills: Object.fromEntries(
                Object.entries(room.campaignSkills ?? {}).filter(([seat]) => Number(seat) !== room.players.find(p => p.clientId === clientId)?.seat),
              ),
              campaignPoints: Object.fromEntries(
                Object.entries(room.campaignPoints ?? {}).filter(([seat]) => Number(seat) !== room.players.find(p => p.clientId === clientId)?.seat),
              ),
            }
          : {}),
      });
    },

    selectSeat(roomCode: string, clientId: string, seat: number): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      const player = findPlayer(room, clientId);
      if (player === undefined) {
        throw new Error('not in room');
      }
      if (seat < 0 || seat >= room.maxSeats) {
        throw new Error('invalid seat');
      }
      if (seatOccupied(room, seat)) {
        throw new Error('seat taken');
      }
      const next: Room = {
        ...room,
        players: room.players.map(p => (p.clientId === clientId ? { ...p, seat } : p)),
      };
      return save(roomCode, next);
    },

    addBot(roomCode: string, hostClientId: string, seat?: number): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      let targetSeat = seat;
      if (targetSeat === undefined) {
        targetSeat = -1;
        for (let s = 0; s < room.maxSeats; s++) {
          if (!seatOccupied(room, s)) {
            targetSeat = s;
            break;
          }
        }
        if (targetSeat === -1) {
          throw new Error('no free seats');
        }
      } else {
        if (targetSeat < 0 || targetSeat >= room.maxSeats) {
          throw new Error('invalid seat');
        }
        if (seatOccupied(room, targetSeat)) {
          throw new Error('seat taken');
        }
      }
      botCounter += 1;
      const bot: PlayerInfo = {
        clientId: `bot-${botCounter}`,
        name: `Bot ${botCounter}`,
        seat: targetSeat,
        isBot: true,
        connected: true,
      };
      const next: Room = { ...room, players: [...room.players, bot] };
      return save(roomCode, next);
    },

    removeBot(roomCode: string, hostClientId: string, seat: number): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      if (seat < 0 || seat >= room.maxSeats) {
        throw new Error('invalid seat');
      }
      const bot = room.players.find(p => p.seat === seat);
      if (bot === undefined || !bot.isBot) {
        throw new Error('not a bot');
      }
      const next: Room = {
        ...room,
        players: room.players.filter(p => p.clientId !== bot.clientId),
      };
      return save(roomCode, next);
    },

    setScenario(roomCode: string, hostClientId: string, scenario: ScenarioId): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      // Per-campaign reset: Skills and points belong to one story. Moving to a
      // different Back For More campaign starts that campaign fresh, while
      // hopping to a Classic scenario and back preserves the progress.
      const nextCampaign = b4mCampaignOfScenario(scenario);
      const campaignChanged = nextCampaign !== undefined
        && room.campaign !== undefined
        && room.campaign !== nextCampaign;
      return save(roomCode, {
        ...room,
        scenario,
        // Versus Mode is not available for Back For More Chapters; clear the
        // toggle when the host leaves a supported scenario.
        ...(supportsVersusMode(scenario) ? {} : { versusMode: false }),
        // A difficulty mansion only applies to Mercenaries-mansion scenarios;
        // drop it when the host moves to a scenario that cannot use it.
        ...(supportsMercenaryDifficulty(scenario) ? {} : { mercenaryDifficulty: undefined }),
        ...(nextCampaign !== undefined ? { campaign: nextCampaign } : {}),
        ...(campaignChanged ? { campaignSkills: {}, campaignPoints: {} } : {}),
      });
    },

    setPartnerMode(roomCode: string, hostClientId: string, partnerMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, partnerMode });
    },

    setSkillSystem(roomCode: string, hostClientId: string, skillSystem: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, skillSystem });
    },

    setCustomCards(roomCode: string, hostClientId: string, customCards: readonly string[]): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, customCards });
    },

    setMansionAttachmentMode(roomCode: string, hostClientId: string, mansionAttachmentMode: 1 | 2): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, mansionAttachmentMode });
    },

    setMercenariesBasicResources(roomCode: string, hostClientId: string, mercenariesBasicResources: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, mercenariesBasicResources });
    },

    setUsherMode(roomCode: string, hostClientId: string, usherMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, usherMode });
    },

    setClockMode(roomCode: string, hostClientId: string, clockMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, clockMode });
    },

    setCeMode(roomCode: string, hostClientId: string, ceMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, ceMode });
    },

    setInfectionMode(roomCode: string, hostClientId: string, infectionMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, infectionMode });
    },

    setCustomStartingInventories(roomCode: string, hostClientId: string, customStartingInventories: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, customStartingInventories });
    },

    setMercenaryMode(roomCode: string, hostClientId: string, mercenaryMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      // Versus and Mercenary are mutually exclusive overlays.
      return save(roomCode, { ...room, mercenaryMode, ...(mercenaryMode ? { versusMode: false } : {}) });
    },

    setVersusMode(roomCode: string, hostClientId: string, versusMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      if (versusMode && !supportsVersusMode(room.scenario)) {
        throw new Error('scenario does not support Versus Mode');
      }
      return save(roomCode, { ...room, versusMode, ...(versusMode ? { mercenaryMode: false, mercenaryDifficulty: undefined } : {}) });
    },

    setMercenaryTeamMode(roomCode: string, hostClientId: string, mercenaryTeamMode: MercenaryTeamMode): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, mercenaryTeamMode });
    },

    setMercenarySeatTeams(roomCode: string, hostClientId: string, mercenarySeatTeams: readonly number[]): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, mercenarySeatTeams });
    },

    setMercenaryDifficulty(roomCode: string, hostClientId: string, mercenaryDifficulty: MercenaryDifficulty | null): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      if (mercenaryDifficulty !== null && !supportsMercenaryDifficulty(room.scenario)) {
        throw new Error('scenario does not support a Mercenaries difficulty mansion');
      }
      if (mercenaryDifficulty !== null && room.versusMode === true) {
        throw new Error('Versus Mode has no Mansion');
      }
      return save(roomCode, { ...room, mercenaryDifficulty: mercenaryDifficulty ?? undefined });
    },

    setEasyMode(roomCode: string, hostClientId: string, easyMode: boolean): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, easyMode });
    },

    buyCampaignSkill(roomCode: string, clientId: string, cardId: string): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      const player = findPlayer(room, clientId);
      if (player === undefined) throw new Error('not in room');
      if (player.seat < 0) throw new Error('not seated');
      const def = BACK_FOR_MORE_CAMPAIGN_SKILLS.find(c => c.id === cardId);
      if (def === undefined) throw new Error('unknown Campaign Skill');
      const owned = room.campaignSkills?.[player.seat] ?? [];
      if (owned.includes(cardId)) throw new Error('Campaign Skill already owned');
      const points = room.campaignPoints?.[player.seat] ?? 0;
      const cost = def.skillPointCost ?? 0;
      if (points < cost) throw new Error('not enough Skill Points');
      return save(roomCode, {
        ...room,
        campaignSkills: { ...(room.campaignSkills ?? {}), [player.seat]: [...owned, cardId] },
        campaignPoints: { ...(room.campaignPoints ?? {}), [player.seat]: points - cost },
      });
    },

    setCampaignPoints(roomCode: string, hostClientId: string, points: Readonly<Record<number, number>>): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, campaignPoints: points });
    },

    resetCampaign(roomCode: string, hostClientId: string): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, campaignSkills: {}, campaignPoints: {} });
    },

    returnToLobby(roomCode: string, hostClientId: string): Room {
      const room = requireRoom(roomCode);
      requireHost(roomCode, hostClientId);
      if (room.phase !== 'playing') throw new Error('game not in progress');
      return save(roomCode, { ...room, phase: 'lobby' });
    },

    advanceChapter(roomCode: string, hostClientId: string, scenario: ScenarioId): Room {
      const room = requireRoom(roomCode);
      requireHost(roomCode, hostClientId);
      if (room.phase !== 'playing') throw new Error('game not in progress');
      const nextCampaign = b4mCampaignOfScenario(scenario);
      return save(roomCode, {
        ...room,
        phase: 'lobby',
        scenario,
        ...(nextCampaign !== undefined ? { campaign: nextCampaign } : {}),
      });
    },

    setCharacterSelection(roomCode: string, hostClientId: string, mainCharacterId?: string, partnerCharacterId?: string): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      requireLegalPartner(partnerCharacterId);
      const host = room.players.find(p => p.clientId === hostClientId);
      if (host === undefined) throw new Error('not in room');
      const nextPlayers = room.players.map(p =>
        p.clientId === hostClientId ? { ...p, mainCharacterId, partnerCharacterId } : p
      );
      return save(roomCode, { ...room, players: nextPlayers });
    },

    startGame(roomCode: string, hostClientId: string): Room {
      const room = requireRoom(roomCode);
      requireLobby(room);
      requireHost(roomCode, hostClientId);
      return save(roomCode, { ...room, phase: 'playing' });
    },

    setConnected(roomCode: string, clientId: string, connected: boolean): Room {
      const room = requireRoom(roomCode);
      const player = findPlayer(room, clientId);
      if (player === undefined) {
        throw new Error('not in room');
      }
      const next: Room = {
        ...room,
        players: room.players.map(p => (p.clientId === clientId ? { ...p, connected } : p)),
      };
      return save(roomCode, next);
    },

    getRoom(roomCode: string): Room | undefined {
      return rooms.get(roomCode);
    },

    toSnapshot(room: Room): RoomSnapshot {
      return {
        roomCode: room.roomCode,
        phase: room.phase,
        maxSeats: room.maxSeats,
        scenario: room.scenario,
        players: room.players,
        partnerMode: room.partnerMode,
        skillSystem: room.skillSystem,
        customCards: room.customCards,
        mansionAttachmentMode: room.mansionAttachmentMode,
        mercenariesBasicResources: room.mercenariesBasicResources,
        usherMode: room.usherMode,
        clockMode: room.clockMode,
        ceMode: room.ceMode,
        infectionMode: room.infectionMode,
        customStartingInventories: room.customStartingInventories,
        mercenaryMode: room.mercenaryMode,
        mercenaryTeamMode: room.mercenaryTeamMode,
        mercenarySeatTeams: room.mercenarySeatTeams,
        mercenaryDifficulty: room.mercenaryDifficulty,
        versusMode: room.versusMode,
        easyMode: room.easyMode,
        ...(room.campaign !== undefined ? { campaign: room.campaign } : {}),
        campaignSkills: room.campaignSkills ?? {},
        campaignPoints: room.campaignPoints ?? {},
      };
    },
  };
}