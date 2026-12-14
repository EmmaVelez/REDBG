import { describe, it, expect } from 'vitest';
import { createRoomStore } from './rooms';
import { createHost } from './host';
import { enumerateSpeedActions, chooseBotAction, seatAwaitingAction } from '@re/game-core';

/** Speed Mini-Game over the server host: the scenario flows through createRoom /
 *  start with no new mode flag, the seat-authority check still applies, and the
 *  wrapper's activeSeat alternation lets the existing stepBot loop drive the bot
 *  exactly once per human action (and a bot-only stretch to completion). */

function speedRoom() {
  const store = createRoomStore(() => 0.3);
  const room = store.createRoom('h1', 'Host', 'speedMini');
  store.addBot(room.roomCode, 'h1', 1);
  const latest = store.getRoom(room.roomCode)!;
  return { store, roomCode: latest.roomCode, room: latest };
}

describe('Speed Mini-Game server host', () => {
  it('start builds the self-contained Speed wrapper for 2 seats', () => {
    const { room } = speedRoom();
    const host = createHost(room);
    const s = host.start(7);
    expect(s.speedMini).toBeDefined();
    expect(s.seats).toHaveLength(2);
    expect(s.phase).toBe('main');
    expect(s.activeSeat).toBe(0);
    expect(s.marketPiles).toEqual({});
    expect(s.mansionDeck).toEqual([]);
  });

  it('viewFor hides the bot hand/inventory but keeps the revealed Infected', () => {
    const { room } = speedRoom();
    const host = createHost(room);
    host.start(7);
    const view = host.viewFor('h1')!;
    const sm = view.state.speedMini!;
    expect(sm.players[0].hand).toEqual(host.state!.speedMini!.players[0].hand);
    expect(sm.players[1].hand.every(id => id.startsWith('hidden-speed-'))).toBe(true);
    expect(sm.stacks[0].revealed).toBe(host.state!.speedMini!.stacks[0].revealed);
  });

  it('a human action flips activeSeat to the bot, which stepBot then answers once', () => {
    const { room } = speedRoom();
    const host = createHost(room);
    host.start(7);
    const action = enumerateSpeedActions(host.state!.speedMini!, 0)[0]!;
    const applied = host.apply('h1', action);
    expect(applied.ok).toBe(true);
    expect(host.state!.activeSeat).toBe(1);
    expect(seatAwaitingAction(host.state!)).toBe(1);
    // stepBot now answers for the bot seat ...
    const stepped = host.stepBot(123);
    expect(stepped?.ok).toBe(true);
    expect(host.state!.activeSeat).toBe(0);
    // ... and yields once the human is active again.
    expect(host.stepBot(123)).toBeUndefined();
  });

  it('rejects an action sent for the wrong seat', () => {
    const { room } = speedRoom();
    const host = createHost(room);
    host.start(7);
    const botAction = enumerateSpeedActions(host.state!.speedMini!, 1)[0]!;
    const res = host.apply('h1', botAction);
    expect(res.ok).toBe(false);
  });

  it('human + bot plays to a natural Speed conclusion', () => {
    const { room } = speedRoom();
    const host = createHost(room);
    host.start(7);
    let guard = 0;
    let over = false;
    while (!over && guard < 5000) {
      // human (seat 0) moves
      const humanAction = chooseBotAction(host.state!, 0, 'hard', () => 0.5);
      const applied = host.apply('h1', humanAction);
      expect(applied.ok).toBe(true);
      if (applied.ok && applied.gameOver) { over = true; break; }
      // bot (seat 1) answers
      const stepped = host.stepBot(guard + 1);
      if (stepped === undefined) break;
      expect(stepped.ok).toBe(true);
      if (stepped.ok && stepped.gameOver) { over = true; break; }
      guard++;
    }
    expect(over).toBe(true);
    expect(host.state!.phase).toBe('gameOver');
    expect(host.state!.endReason).toBe('speedMini');
    expect(host.state!.winners.length).toBeGreaterThan(0);
  });
});
