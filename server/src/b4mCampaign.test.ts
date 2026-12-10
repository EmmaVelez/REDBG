import { describe, it, expect } from 'vitest';
import { createRoomStore } from './rooms';
import { createHost } from './host';
import { validateMessage } from './protocol';
import type { ScenarioId } from '@re/game-core';

/**
 * M6: online rooms can create Back For More Chapters and carry the campaign's
 * purchased Campaign Skills / banked Skill Points into `setup()`.
 */

function twoPlayerRoom(store: ReturnType<typeof createRoomStore>, scenario: ScenarioId) {
  const room = store.createRoom('host-1', 'Host', scenario);
  store.joinRoom(room.roomCode, 'p2', 'Player2');
  store.selectSeat(room.roomCode, 'p2', 1);
  return store.getRoom(room.roomCode)!;
}

describe('Back For More online rooms', () => {
  it('the wire protocol accepts every B4M scenario id', () => {
    expect(validateMessage({
      kind: 'createRoom', playerName: 'Manny', scenario: 'b4mJake1', partnerMode: false,
    }).ok).toBe(true);
    expect(validateMessage({ kind: 'setScenario', scenario: 'b4mAda3' }).ok).toBe(true);
    expect(validateMessage({ kind: 'setScenario', scenario: 'not-a-scenario' }).ok).toBe(false);
  });

  it('starts a B4M Chapter with its Back For More Resource piles', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake1');
    const host = createHost(room);
    const state = host.start(7);
    expect(Object.keys(state.marketPiles).some(id => id.startsWith('b4m-'))).toBe(true);
    expect(state.b4mRound).toBeDefined();
    // Both seats must draw from the B4M character pool.
    for (const seat of state.seats) {
      const cardId = state.cards[seat.characterInstanceId]?.cardId ?? '';
      expect(cardId.startsWith('b4m-ch-')).toBe(true);
    }
  });

  it('buying a Campaign Skill deducts its printed Skill Point cost', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mAda1');
    store.setCampaignPoints(room.roomCode, 'host-1', { 0: 100, 1: 0 });
    const after = store.buyCampaignSkill(room.roomCode, 'host-1', 'b4m-cs-001');
    expect(after.campaignSkills?.[0]).toEqual(['b4m-cs-001']);
    // CS-001 costs 60.
    expect(after.campaignPoints?.[0]).toBe(40);
    expect(after.campaignPoints?.[1]).toBe(0);
  });

  it('rejects an unaffordable or duplicate purchase and non-host point edits', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mAda1');
    store.setCampaignPoints(room.roomCode, 'host-1', { 0: 60, 1: 0 });
    const bought = store.buyCampaignSkill(room.roomCode, 'host-1', 'b4m-cs-001');
    expect(() => store.buyCampaignSkill(bought.roomCode, 'host-1', 'b4m-cs-001')).toThrow('already owned');
    expect(() => store.buyCampaignSkill(bought.roomCode, 'host-1', 'b4m-cs-008')).toThrow('not enough');
    expect(() => store.setCampaignPoints(bought.roomCode, 'p2', { 1: 999 })).toThrow();
  });

  it('attaches bought Skills and banked points to the started game', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mAda1');
    store.setCampaignPoints(room.roomCode, 'host-1', { 0: 100, 1: 0 });
    store.buyCampaignSkill(room.roomCode, 'host-1', 'b4m-cs-001');
    const latest = store.getRoom(room.roomCode)!;
    const host = createHost(latest);
    const state = host.start(11);
    expect(state.seats[0]?.campaignSkills).toEqual(['b4m-cs-001']);
    expect(state.b4mCampaignPoints?.[0]).toBe(40);
  });

  it('can return a finished Chapter to the lobby without losing the campaign', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake1');
    store.setCampaignPoints(room.roomCode, 'host-1', { 0: 20, 1: 5 });
    const host = createHost(store.getRoom(room.roomCode)!);
    host.start(3);
    store.startGame(room.roomCode, 'host-1');
    expect(store.getRoom(room.roomCode)!.phase).toBe('playing');
    const after = store.returnToLobby(room.roomCode, 'host-1');
    expect(after.phase).toBe('lobby');
    expect(after.campaignPoints).toEqual({ 0: 20, 1: 5 });
  });

  it('only the host may end the Chapter', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake1');
    expect(() => store.returnToLobby(room.roomCode, 'host-1')).toThrow('game not in progress');
    store.startGame(room.roomCode, 'host-1');
    expect(() => store.returnToLobby(room.roomCode, 'p2')).toThrow();
  });

  it('accepts the Easy Mode and Next Chapter wire messages', () => {
    expect(validateMessage({ kind: 'setEasyMode', easyMode: true }).ok).toBe(true);
    expect(validateMessage({ kind: 'setEasyMode', easyMode: 'yes' }).ok).toBe(false);
    expect(validateMessage({ kind: 'nextChapter' }).ok).toBe(true);
  });

  it('Easy Mode starts the Chapter with 4 safe Rounds', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake1');
    expect(store.toSnapshot(room).easyMode).toBe(false);
    const easy = store.setEasyMode(room.roomCode, 'host-1', true);
    expect(easy.easyMode).toBe(true);
    expect(() => store.setEasyMode(room.roomCode, 'p2', false)).toThrow();
    const state = createHost(easy).start(5);
    expect(state.b4mEasyMode).toBe(true);
    expect(state.b4mRound?.safeRounds).toBe(4);
  });

  it('advances to the next Chapter in the lobby', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake2');
    store.startGame(room.roomCode, 'host-1');
    const next = store.advanceChapter(room.roomCode, 'host-1', 'b4mJake3');
    expect(next.phase).toBe('lobby');
    expect(next.scenario).toBe('b4mJake3');
    expect(next.campaign).toBe('jake');
    expect(() => store.advanceChapter(room.roomCode, 'host-1', 'b4mJake3')).toThrow('game not in progress');
    expect(() => store.advanceChapter(room.roomCode, 'p2', 'b4mJake3')).toThrow();
  });

  it('switching to a different campaign resets Skills and points', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake1');
    store.setCampaignPoints(room.roomCode, 'host-1', { 0: 100, 1: 5 });
    store.buyCampaignSkill(room.roomCode, 'host-1', 'b4m-cs-001');
    const switched = store.setScenario(room.roomCode, 'host-1', 'b4mAda1');
    expect(switched.campaign).toBe('ada');
    expect(switched.campaignSkills).toEqual({});
    expect(switched.campaignPoints).toEqual({});
  });

  it('visiting a Classic scenario keeps the current campaign progress', () => {
    const store = createRoomStore(() => 0.3);
    const room = twoPlayerRoom(store, 'b4mJake1');
    store.setCampaignPoints(room.roomCode, 'host-1', { 0: 20, 1: 5 });
    const classic = store.setScenario(room.roomCode, 'host-1', 'firstTimer');
    expect(classic.campaign).toBe('jake');
    expect(classic.campaignPoints).toEqual({ 0: 20, 1: 5 });
    const back = store.setScenario(classic.roomCode, 'host-1', 'b4mJake2');
    expect(back.campaignPoints).toEqual({ 0: 20, 1: 5 });
  });
});