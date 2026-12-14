import { describe, it, expect } from 'vitest';
import {
  setup, applyAction, validateAction, checkWin, sanitize, seatAwaitingAction,
  enumerateSpeedActions, cardsForScenario, isSpeedMiniScenario,
  type GameSetup, type GameState,
} from '../index';
import { chooseBotAction } from '../ai/bot';

function speedSetup(overrides?: Partial<GameSetup>): GameState {
  const base: GameSetup = {
    seed: 12345,
    scenario: 'speedMini',
    players: [
      { name: 'Alice', controller: 'human' },
      { name: 'Bob', controller: 'human' },
    ],
  };
  return setup({ ...base, ...overrides }, cardsForScenario('speedMini'), []);
}

describe('Speed Mini-Game integration (scenario wrapper)', () => {
  it('is registered as a Mercenaries-group scenario', () => {
    expect(isSpeedMiniScenario('speedMini')).toBe(true);
    expect(isSpeedMiniScenario('mercenaries')).toBe(false);
  });

  it('setup builds the self-contained wrapper', () => {
    const s = speedSetup();
    expect(s.speedMini).toBeDefined();
    expect(s.phase).toBe('main');
    expect(s.activeSeat).toBe(0);
    expect(s.turnNumber).toBe(0);
    expect(s.seats).toHaveLength(2);
    expect(s.cards).toEqual({}); // main cards map stays empty (secrecy)
    expect(s.mansionDeck).toEqual([]);
    expect(s.speedMini!.players[0].hand).toHaveLength(5);
    expect(s.speedMini!.players[0].inventory).toHaveLength(15);
  });

  it('requires exactly 2 players', () => {
    expect(() => speedSetup({
      players: [
        { name: 'A', controller: 'human' },
        { name: 'B', controller: 'human' },
        { name: 'C', controller: 'human' },
      ],
    })).toThrow(/exactly 2 players/);
  });

  it('the explicit speedMiniMode flag also triggers it on any scenario', () => {
    const s = speedSetup({ scenario: 'firstTimer', speedMiniMode: true });
    expect(s.speedMini).toBeDefined();
  });

  it('rejects non-Speed actions', () => {
    const s = speedSetup();
    expect(validateAction(s, { type: 'endTurn', seat: 0 }).ok).toBe(false);
  });

  it('a legal Speed action alternates activeSeat, bumps version and logs', () => {
    const s = speedSetup();
    const actions = enumerateSpeedActions(s.speedMini!, 0);
    expect(actions.length).toBeGreaterThan(0);
    const a = actions[0]!;
    expect(validateAction(s, a).ok).toBe(true);
    const next = applyAction(s, a);
    expect(next.version).toBe(s.version + 1);
    expect(next.activeSeat).toBe(1); // alternation
    expect(next.log).toHaveLength(s.log.length + 1);
    expect(seatAwaitingAction(next)).toBe(1);
  });

  it('an illegal Speed action leaves the state unchanged', () => {
    const s = speedSetup();
    const bogus = { type: 'speedAttack', seat: 0, targetStack: 0, weapons: ['nope'], ammo: [] } as const;
    expect(validateAction(s, bogus).ok).toBe(false);
    expect(applyAction(s, bogus)).toBe(s);
  });

  it('sanitize hides the other seat hand/inventory and face-down decks', () => {
    const s = speedSetup();
    const v = sanitize(s, 0);
    const sm = v.speedMini!;
    // viewer keeps own hand
    expect(sm.players[0].hand).toEqual(s.speedMini!.players[0].hand);
    // other seat hidden (placeholder ids, length preserved)
    expect(sm.players[1].hand).toHaveLength(s.speedMini!.players[1].hand.length);
    expect(sm.players[1].hand.every(id => id.startsWith('hidden-speed-'))).toBe(true);
    expect(sm.players[1].inventory.every(id => id.startsWith('hidden-speed-'))).toBe(true);
    // face-down mansion decks hidden
    expect(sm.stacks[0].deck.every(id => id.startsWith('hidden-speed-'))).toBe(true);
    // revealed Infected stays public
    expect(sm.stacks[0].revealed).toBe(s.speedMini!.stacks[0].revealed);
    // hidden instance ids are removed from the cards map (no cardId leak)
    for (const id of sm.players[1].hand) expect(sm.cards[id]).toBeUndefined();
  });

  it('bot-vs-bot plays to a natural conclusion', () => {
    let s = speedSetup({
      players: [
        { name: 'BotA', controller: 'bot' },
        { name: 'BotB', controller: 'bot' },
      ],
    });
    let guard = 0;
    while (!checkWin(s).gameOver && guard < 5000) {
      const seat = seatAwaitingAction(s);
      const a = chooseBotAction(s, seat, 'hard', () => 0.5);
      const next = applyAction(s, a);
      expect(next).not.toBe(s); // every bot step must make progress
      s = next;
      guard++;
    }
    const win = checkWin(s);
    expect(win.gameOver).toBe(true);
    expect(win.endReason).toBe('speedMini');
    expect(s.phase).toBe('gameOver');
    expect(win.winners.length).toBeGreaterThan(0);
    expect(guard).toBeLessThan(5000);
  });

  it('human+bot: one bot action follows each human action', () => {
    let s = speedSetup({
      players: [
        { name: 'Human', controller: 'human' },
        { name: 'Bot', controller: 'bot' },
      ],
    });
    // human (seat 0) acts
    const humanAction = chooseBotAction(s, 0, 'hard', () => 0.5);
    s = applyAction(s, humanAction);
    expect(s.activeSeat).toBe(1);
    expect(seatAwaitingAction(s)).toBe(1); // bot's turn
    // bot (seat 1) acts once
    const botAction = chooseBotAction(s, 1, 'hard', () => 0.5);
    s = applyAction(s, botAction);
    expect(s.activeSeat).toBe(0); // back to the human
    expect(seatAwaitingAction(s)).toBe(0);
  });
});
