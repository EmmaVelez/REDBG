import { describe, it, expect, beforeEach } from 'vitest';
import type { ServerMessage } from '@re/server';
import { setup, startTurn, PREMIER_CARDS, FIRST_TIMER_PILES } from '@re/game-core';
import type { PlayerView, GameState } from '@re/game-core';
import { useGameStore } from './store';

/**
 * M4-T02: the zustand store reduces server messages into UI state.
 * Uses a real engine GameState (via game-core setup) for the stateSync case.
 */

function makeView(seed = 7): PlayerView {
  const state = startTurn(
    setup(
      { seed, players: [{ name: 'Me', controller: 'human' }, { name: 'Bot', controller: 'bot' }] },
      PREMIER_CARDS,
      FIRST_TIMER_PILES,
    ),
  );
  return { seat: 0, state };
}

const roomState = (): Extract<ServerMessage, { kind: 'roomState' }> => ({
  kind: 'roomState',
  room: {
    roomCode: 'ABCDEF',
    phase: 'lobby',
    maxSeats: 4,
    scenario: 'firstTimer',
    players: [
      { clientId: 'c1', name: 'Me', seat: 0, isBot: false, connected: true },
      { clientId: 'c2', name: 'Bot', seat: 1, isBot: true, connected: true },
    ],
    partnerMode: false,
    skillSystem: false,
    customCards: [],
    mansionAttachmentMode: 1,
    mercenariesBasicResources: false,
    usherMode: false,
    clockMode: false,
    ceMode: false,
    infectionMode: false,
    customStartingInventories: false,
    easyMode: false,
  },
});

beforeEach(() => {
  useGameStore.setState({
    status: 'disconnected',
    clientId: null,
    room: null,
    view: null,
    chat: [],
    lastError: null,
    gameOver: null,
    mySeat: -1,
    campaign: { points: {}, skills: {} },
  });
});

describe('store (M4-T02)', () => {
  it('welcome stores the clientId', () => {
    const st = useGameStore.getState();
    st.handleServerMessage({ kind: 'welcome', clientId: 'client-9', reconnectToken: 'tok' });
    expect(useGameStore.getState().clientId).toBe('client-9');
    expect(useGameStore.getState().status).toBe('disconnected'); // untouched
  });

  it('roomState replaces the room and clears the error', () => {
    useGameStore.setState({ lastError: 'boom' });
    useGameStore.getState().handleServerMessage(roomState());
    const s = useGameStore.getState();
    expect(s.room?.roomCode).toBe('ABCDEF');
    expect(s.room?.players).toHaveLength(2);
    expect(s.lastError).toBeNull();
  });

  it('a lobby roomState drops a finished game back to the lobby', () => {
    useGameStore.setState({ view: makeView(), mySeat: 1, gameOver: { winners: [1] } });
    useGameStore.getState().handleServerMessage(roomState());
    const s = useGameStore.getState();
    expect(s.view).toBeNull();
    expect(s.mySeat).toBe(-1);
    expect(s.gameOver).toBeNull();
  });

  it('lobbyState stores the room list and total player count', () => {
    useGameStore.getState().handleServerMessage({
      kind: 'lobbyState',
      roomList: [roomState().room],
      totalPlayers: 1,
    });
    const s = useGameStore.getState();
    expect(s.lobbyRooms).toHaveLength(1);
    expect(s.lobbyRooms[0]?.roomCode).toBe('ABCDEF');
    expect(s.totalPlayers).toBe(1);
  });

  it('stateSync stores the view and my seat', () => {
    const view = makeView();
    useGameStore.getState().handleServerMessage({ kind: 'stateSync', view });
    const s = useGameStore.getState();
    expect(s.mySeat).toBe(0);
    expect(s.view).toBe(view);
    expect(s.view?.state.seats.length).toBe(2);
    expect(s.view?.state.seats[0]?.name).toBe('Me');
  });

  it('actionRejected sets lastError', () => {
    useGameStore.getState().handleServerMessage({ kind: 'actionRejected', reason: 'not your turn' });
    expect(useGameStore.getState().lastError).toBe('not your turn');
  });

  it('chat appends and caps at 100 entries', () => {
    const st = useGameStore.getState();
    for (let i = 0; i < 120; i++) {
      st.handleServerMessage({ kind: 'chat', seat: i % 2, text: `m${i}` });
    }
    const s = useGameStore.getState();
    expect(s.chat).toHaveLength(100);
    expect(s.chat[99]?.text).toBe('m119');
    expect(s.chat[0]?.text).toBe('m20');
  });

  it('gameOver stores winners and endReason, gameStarted clears it', () => {
    const st = useGameStore.getState();
    st.handleServerMessage({ kind: 'gameStarted' });
    expect(useGameStore.getState().gameOver).toBeNull();
    st.handleServerMessage({ kind: 'gameOver', winners: [0, 1], endReason: 'uroborosDefeated' });
    const s = useGameStore.getState();
    expect(s.gameOver?.winners).toEqual([0, 1]);
    expect(s.gameOver?.endReason).toBe('uroborosDefeated');
  });

  it('error sets lastError, ping/pong and player events are ignored', () => {
    const st = useGameStore.getState();
    st.handleServerMessage({ kind: 'error', message: 'room not found' });
    expect(useGameStore.getState().lastError).toBe('room not found');
    st.handleServerMessage({ kind: 'pong', ts: 1 });
    st.handleServerMessage({ kind: 'playerJoined', player: { clientId: 'x', name: 'X', seat: -1, isBot: false, connected: true } });
    st.handleServerMessage({ kind: 'hostChanged', seat: 1 });
    expect(useGameStore.getState().lastError).toBe('room not found'); // unchanged
  });

  it('leaveToLobby clears room/view/gameOver after a server-room game over', () => {
    const s = useGameStore.getState();
    // simulate an in-game server room that just ended
    s.handleServerMessage(roomState());
    s.handleServerMessage({ kind: 'gameStarted' } as ServerMessage);
    s.handleServerMessage({ kind: 'stateSync', view: makeView() } as ServerMessage);
    s.handleServerMessage({ kind: 'gameOver', winners: [0] } as ServerMessage);
    const mid = useGameStore.getState();
    expect(mid.room).not.toBeNull();
    expect(mid.gameOver).not.toBeNull();
    mid.leaveToLobby();
    const after = useGameStore.getState();
    expect(after.room).toBeNull();
    expect(after.view).toBeNull();
    expect(after.gameOver).toBeNull();
    expect(after.mySeat).toBe(-1);
  });
});

describe('store dispatch/bind (M4-T02)', () => {
  it('dispatch without a bound socket fails with lastError (unless silent)', () => {
    const st = useGameStore.getState();
    expect(st.dispatch({ kind: 'ping', ts: 1 })).toBe(false);
    expect(useGameStore.getState().lastError).toBe('not connected');
    expect(st.dispatch({ kind: 'ping', ts: 2 }, { silent: true })).toBe(false);
    expect(useGameStore.getState().lastError).toBe('not connected'); // unchanged
  });

  it('bindSocket wires dispatch through the socket', () => {
    const sent: Array<{ kind: string }> = [];
    const socket = {
      connect: () => {},
      send: (m: { kind: string }) => {
        sent.push(m);
        return true;
      },
    };
    const st = useGameStore.getState();
    st.bindSocket(socket as never);
    expect(st.dispatch({ kind: 'createRoom', playerName: 'Me', scenario: 'firstTimer', partnerMode: false })).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.kind).toBe('createRoom');
  });

  it('dispatch reports a full send queue', () => {
    useGameStore.getState().bindSocket({
      connect: () => {},
      send: () => false,
    } as never);
    expect(useGameStore.getState().dispatch({ kind: 'ping', ts: 1 })).toBe(false);
    expect(useGameStore.getState().lastError).toBe('send queue full');
  });

  it('nextChapter sends the advance message and clears the game-over view', () => {
    const sent: Array<{ kind: string }> = [];
    useGameStore.getState().bindSocket({
      connect: () => {},
      send: (m: { kind: string }) => {
        sent.push(m);
        return true;
      },
    } as never);
    useGameStore.setState({
      room: roomState().room,
      view: makeView(),
      mySeat: 0,
      gameOver: { winners: [0] },
    });
    useGameStore.getState().nextChapter();
    expect(sent.map(m => m.kind)).toContain('nextChapter');
    const s = useGameStore.getState();
    expect(s.gameOver).toBeNull();
    expect(s.view).toBeNull();
    expect(s.mySeat).toBe(-1);
  });

  it('setStatus updates the status', () => {
    useGameStore.getState().setStatus('connected');
    expect(useGameStore.getState().status).toBe('connected');
  });
});

describe('campaign progress (M6)', () => {
  it('buys a Campaign Skill with the banked points and records ownership', () => {
    useGameStore.setState({ campaign: { points: { 0: 100 }, skills: {} } });
    useGameStore.getState().buyCampaignSkill(0, 'b4m-cs-001');
    const s = useGameStore.getState();
    expect(s.campaign.points[0]).toBe(40);
    expect(s.campaign.skills[0]).toEqual(['b4m-cs-001']);
  });

  it('refuses an unaffordable or duplicate purchase', () => {
    useGameStore.setState({ campaign: { points: { 0: 10 }, skills: { 0: ['b4m-cs-001'] } } });
    useGameStore.getState().buyCampaignSkill(0, 'b4m-cs-001');
    expect(useGameStore.getState().campaign.points[0]).toBe(10);
    useGameStore.getState().buyCampaignSkill(0, 'b4m-cs-008');
    expect(useGameStore.getState().campaign.skills[0]).toEqual(['b4m-cs-001']);
  });

  it('passes the campaign into a Back For More pass-and-play Chapter', () => {
    useGameStore.setState({ campaign: { points: { 0: 30 }, skills: { 1: ['b4m-cs-029'] } } });
    useGameStore.getState().startHotseat(['A', 'B'], 5, 'b4mJake1');
    const hs = useGameStore.getState().hotseat;
    expect(hs).not.toBeNull();
    expect(hs!.game.seats[0]?.campaignSkills).toBeUndefined();
    expect(hs!.game.seats[1]?.campaignSkills).toEqual(['b4m-cs-029']);
    expect(hs!.game.b4mCampaignPoints?.[0]).toBe(30);
  });

  it('remembers the pass-and-play launch for the next Chapter', () => {
    useGameStore.getState().startHotseat(['A', 'B'], 5, 'b4mJake1', { easyMode: true, skillSystem: true });
    const first = useGameStore.getState();
    expect(first.lastHotseat?.names).toEqual(['A', 'B']);
    expect(first.lastHotseat?.opts.easyMode).toBe(true);
    useGameStore.setState({ gameOver: { winners: [0] } });
    useGameStore.getState().advanceHotseatChapter();
    const s = useGameStore.getState();
    expect(s.campaign.nextScenario).toBe('b4mJake2');
    expect(s.lastHotseat?.names).toEqual(['A', 'B']);
    expect(s.lastHotseat?.opts.easyMode).toBe(true);
  });

  it('remembers the Mercenaries difficulty pick and applies it to the game', () => {
    useGameStore.getState().startHotseat(['A', 'B'], 5, 'mercenaries', { mercenaryDifficulty: 'majiniRock' });
    const s = useGameStore.getState();
    expect(s.lastHotseat?.opts.mercenaryDifficulty).toBe('majiniRock');
    expect(s.hotseat!.game.mansionDeck).toHaveLength(30);
    expect(s.hotseat!.game.endInfectedCardId).toBe('ma-078');
  });

  it('banks Decorations x players when a Chapter ends', () => {
    const fakeGame = {
      seats: [{ seat: 0, decorations: 3 }, { seat: 1, decorations: 1 }],
    } as unknown as GameState;
    useGameStore.setState({
      campaign: { points: { 0: 10 }, skills: {} },
      hotseat: { names: ['A', 'B'], seed: 1, scenario: 'b4mJake1', game: fakeGame, viewerSeat: 0, passPending: false, opts: {} },
      gameOver: { winners: [0] },
    });
    useGameStore.getState().quitHotseat();
    const s = useGameStore.getState();
    expect(s.campaign.points[0]).toBe(16);
    expect(s.campaign.points[1]).toBe(2);
    expect(s.hotseat).toBeNull();
  });

  it('advanceHotseatChapter banks the Chapter and queues the next one', () => {
    const fakeGame = {
      seats: [{ seat: 0, decorations: 2 }, { seat: 1, decorations: 1 }],
    } as unknown as GameState;
    useGameStore.setState({
      campaign: { points: { 0: 5 }, skills: { 0: ['b4m-cs-001'] }, campaign: 'jake' },
      hotseat: { names: ['A', 'B'], seed: 1, scenario: 'b4mJake1', game: fakeGame, viewerSeat: 0, passPending: false, opts: {} },
      gameOver: { winners: [0] },
    });
    useGameStore.getState().advanceHotseatChapter();
    const s = useGameStore.getState();
    // Decorations 2 x 2 players and 1 x 2 players banked into the next Chapter.
    expect(s.campaign.points).toMatchObject({ 0: 9, 1: 2 });
    // The bought Skill carries over and the lobby preselects Chapter 2.
    expect(s.campaign.skills[0]).toEqual(['b4m-cs-001']);
    expect(s.campaign.nextScenario).toBe('b4mJake2');
    expect(s.hotseat).toBeNull();
    expect(s.gameOver).toBeNull();
  });

  it('advanceHotseatChapter does nothing on the last Chapter', () => {
    useGameStore.setState({
      hotseat: { names: ['A', 'B'], seed: 1, scenario: 'b4mJake3', game: {} as GameState, viewerSeat: 0, passPending: false, opts: {} },
      gameOver: { winners: [0] },
    });
    useGameStore.getState().advanceHotseatChapter();
    expect(useGameStore.getState().hotseat?.scenario).toBe('b4mJake3');
  });
});