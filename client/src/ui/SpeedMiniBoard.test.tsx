import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GameState } from '@re/game-core';
import { setup, cardsForScenario, applyAction, enumerateSpeedActions } from '@re/game-core';
import { SpeedMiniBoard } from './SpeedMiniBoard';

/** Speed Mini-Game board: a pure props component rendered straight from
 *  state.speedMini, so it static-renders without the zustand store. */

function speedState(seed = 42): GameState {
  return setup(
    { seed, scenario: 'speedMini', players: [{ name: 'Alice', controller: 'human' }, { name: 'Bob', controller: 'human' }] },
    cardsForScenario('speedMini'),
    [],
  );
}

function render(s: GameState, mySeat = 0, disabled = false): string {
  return renderToStaticMarkup(
    <SpeedMiniBoard state={s} mySeat={mySeat} seatNames={['Alice', 'Bob']} onAction={() => {}} disabled={disabled} />,
  );
}

describe('SpeedMiniBoard', () => {
  it('renders the board, two Mansions, scores and the action bar', () => {
    const html = render(speedState());
    expect(html).toContain('data-testid="speed-board"');
    expect(html).toContain('data-testid="speed-stack-0"');
    expect(html).toContain('data-testid="speed-stack-1"');
    expect(html).toContain('data-testid="speed-score-0"');
    expect(html).toContain('data-testid="speed-score-1"');
    expect(html).toContain('data-testid="speed-attack"');
    expect(html).toContain('data-testid="speed-reload"');
    expect(html).toContain('data-testid="speed-mulligan"');
    expect(html).toContain('Speed Mini-Game');
  });

  it('shows the viewer their own hand (weapons + ammo)', () => {
    const s = speedState();
    const html = render(s, 0);
    expect(html).toContain('data-testid="speed-hand"');
    const me = s.speedMini!.players[0];
    const defs = s.speedMini!.cardDefs;
    const cards = s.speedMini!.cards;
    // every card in the viewer's hand is rendered with the matching testid
    for (const id of me.hand) {
      const type = defs[cards[id] ?? '']?.type;
      const testid = type === 'weapon' ? `speed-weapon-${id}` : `speed-ammo-${id}`;
      expect(html).toContain(`data-testid="${testid}"`);
    }
  });

  it('never renders the other seat hand cards', () => {
    const s = speedState();
    const html = render(s, 0);
    const other = s.speedMini!.players[1];
    for (const id of other.hand) {
      expect(html).not.toContain(`data-testid="speed-weapon-${id}"`);
      expect(html).not.toContain(`data-testid="speed-ammo-${id}"`);
    }
  });

  it('the Defeat button starts disabled (no target picked)', () => {
    const html = render(speedState());
    const attack = html.slice(html.indexOf('data-testid="speed-attack"'));
    const tag = attack.slice(0, attack.indexOf('>'));
    expect(tag).toContain('disabled');
  });

  it('the disabled prop locks every action button', () => {
    const html = render(speedState(), 0, true);
    for (const id of ['speed-attack', 'speed-reload', 'speed-mulligan']) {
      const idx = html.indexOf(`data-testid="${id}"`);
      const tag = html.slice(idx, html.indexOf('>', idx));
      expect(tag).toContain('disabled');
    }
  });

  it('marks the ended phase on the board', () => {
    let s = speedState();
    let guard = 0;
    while (s.speedMini!.phase === 'playing' && guard < 5000) {
      const seat = s.activeSeat;
      const actions = enumerateSpeedActions(s.speedMini!, seat);
      const a = actions.find(x => x.type === 'speedAttack') ?? actions[0];
      if (a === undefined) break;
      s = applyAction(s, a);
      guard++;
    }
    expect(s.speedMini!.phase).toBe('ended');
    expect(render(s)).toContain('data-phase="ended"');
  });
});
