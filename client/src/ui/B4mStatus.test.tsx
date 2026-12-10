import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CardInstance, GameState } from '@re/game-core';
import { setup, startTurn, BACK_FOR_MORE_CARDS, PREMIER_CARDS, FIRST_TIMER_PILES } from '@re/game-core';
import { Board } from './Board';
import { B4mStatus, b4mShufflePileIds } from './B4mStatus';

/**
 * The Back For More status strip must surface the public table state the
 * prompts alone cannot: the Round / safe-Round status, Countdown Area with
 * Time Counters and marked Damage, the active Location with its counters,
 * Civilians, and the Mercenary turn pool / Team Combo scores.
 */

const B4M_DEFS = Object.fromEntries(BACK_FOR_MORE_CARDS.map(d => [d.id, d]));

function baseState(players = 2): GameState {
  const base = startTurn(
    setup(
      {
        seed: 7,
        players: Array.from({ length: players }, (_, i) => ({ name: `P${i + 1}`, controller: 'human' as const })),
      },
      PREMIER_CARDS,
      FIRST_TIMER_PILES,
    ),
  );
  // A normal lobby never loads the B4M pool; the component resolves card art
  // through cardDefs, so merge the expansion defs in for these fixtures.
  return { ...base, cardDefs: { ...base.cardDefs, ...B4M_DEFS } };
}

function inst(instanceId: string, cardId: string): CardInstance {
  return { instanceId, cardId, location: { zone: 'supply', index: 0 } };
}

function coopState(): GameState {
  const base = baseState(2);
  return {
    ...base,
    cards: {
      ...base.cards,
      'ui-cd': inst('ui-cd', 'b4m-ma-003'),
      'ui-loc-a': inst('ui-loc-a', 'b4m-lo-001'),
      'ui-side': inst('ui-side', 'b4m-it-003'),
    },
    b4mRound: { number: 3, safeRounds: 2, mandatoryFrom: 3, exploredThisTurn: [1], startTurnNumber: 9 },
    b4mMansion: {
      phase: 'locationB',
      locationA: 'ui-loc-a',
      locationB: 'ui-loc-b',
      side: ['ui-side'],
    },
    b4mActiveLocation: { instanceId: 'ui-loc-a', cardId: 'b4m-lo-001', counters: { corrupted: 2 } },
    b4mCountdown: [{ instanceId: 'ui-cd', cardId: 'b4m-ma-003', timeCounters: 2, damage: 10, revealed: false }],
    b4mCivilians: [
      { locationInstanceId: 'ui-loc-a', hp: 20, rescued: false, sourceCardId: 'b4m-ch-024' },
      { locationInstanceId: 'ui-loc-a', hp: 10, rescued: true, sourceCardId: 'b4m-ch-024' },
    ],
  };
}

function mercenaryState(): GameState {
  const base = baseState(4);
  return {
    ...base,
    cards: { ...base.cards, 'ui-kill': inst('ui-kill', 'b4m-ma-003') },
    b4mMercenary: {
      teams: [
        { seats: [0, 1], comboPile: ['ui-kill'], score: 12, defeatedThisRound: true },
        { seats: [2, 3], comboPile: [], score: 4, defeatedThisRound: false },
      ],
      turnsRemaining: 9,
      initialTurns: 14,
      bonusTurns: 3,
    },
  };
}

describe('B4mStatus', () => {
  it('renders nothing for a non-B4M game (Board stays unchanged)', () => {
    const html = renderToStaticMarkup(<Board state={baseState()} mySeat={0} onAction={() => {}} />);
    expect(html).not.toContain('b4m-status');
  });

  it('shows the Round, safe-Round status, Mansion phase and Side count', () => {
    const html = renderToStaticMarkup(<Board state={coopState()} mySeat={0} onAction={() => {}} />);
    expect(html).toContain('b4m-status');
    expect(html).toContain('Round 3');
    expect(html).toContain('Explore required');
    expect(html).toContain('Location B ahead');
    expect(html).toContain('Side: 1');
    expect(html).toContain('Explored: P2');
    // A safe Round flips the chip to the optional-Explore message.
    const safe = renderToStaticMarkup(<B4mStatus
      state={{ ...coopState(), b4mRound: { number: 1, safeRounds: 2, mandatoryFrom: 3, exploredThisTurn: [], startTurnNumber: 1 } }}
      mySeat={0}
      onAction={() => {}}
    />);
    expect(safe).toContain('Safe Round — Explore optional (2 left)');
    expect(safe).toContain('b4m-chip-safe');
    expect(safe).not.toContain('Explore required');
  });

  it('shows Countdown Time Counters, marked Damage and the active Location counters', () => {
    const html = renderToStaticMarkup(<B4mStatus state={coopState()} mySeat={0} onAction={() => {}} />);
    expect(html).toContain('Countdown Area');
    expect(html).toContain('data-testid="b4m-countdown-ui-cd"');
    expect(html).toMatch(/title="Time Counters"[^>]*>\s*2\s*</);
    expect(html).toContain('title="Damage marked on this card"');
    expect(html).toMatch(/title="Damage marked on this card"[^>]*>\s*10\s*</);
    expect(html).toContain('data-testid="b4m-active-location"');
    expect(html).toContain('Edonia - City Center');
    expect(html).toContain('2 Corrupted');
    // Location B stays face down until the Mansion reaches it.
    expect(html).toContain('Location B');
    expect(html).not.toContain('Edonia - Mountain');
  });

  it('shows Civilian tokens with Health and rescued state', () => {
    const html = renderToStaticMarkup(<B4mStatus state={coopState()} mySeat={0} onAction={() => {}} />);
    expect(html).toContain('Civilian 1: 20 HP');
    expect(html).toContain('Civilian 2: 10 HP — rescued');
    expect(html).toContain('b4m-civilian-rescued');
  });

  it('shows the Mercenary turn pool, Team scores and Combo Piles', () => {
    const html = renderToStaticMarkup(<Board state={mercenaryState()} mySeat={0} onAction={() => {}} />);
    expect(html).toContain('Mercenary Mode');
    expect(html).toContain('Turns left:');
    expect(html).toContain('9');
    expect(html).toContain('/ 14');
    expect(html).toContain('Time Bonus: +3');
    expect(html).toContain('Team 1');
    expect(html).toContain('P1 &amp; P2');
    expect(html).toContain('Score: 12');
    expect(html).toContain('Score: 4');
    expect(html).toContain('Combo Pile: 1');
    expect(html).toContain('Killed this Round');
    expect(html).toContain('No kill yet this Round');
    expect(html).toContain('b4m-combo-cards');
  });

  it('offers the LO-002 free pile shuffle only on your turn and once per Round', () => {
    const coop = coopState();
    const legal: GameState = {
      ...coop,
      phase: 'main',
      activeSeat: 0,
      b4mActiveLocation: { instanceId: 'ui-loc-a', cardId: 'b4m-lo-002', counters: {} },
      b4mPileShuffledRound: undefined,
    };
    expect(b4mShufflePileIds(legal, 0).length).toBeGreaterThan(0);
    // Not your turn, already used this Round, or the wrong Location: no action.
    expect(b4mShufflePileIds({ ...legal, activeSeat: 1 }, 0)).toEqual([]);
    expect(b4mShufflePileIds({ ...legal, b4mPileShuffledRound: 3 }, 0)).toEqual([]);
    expect(b4mShufflePileIds({ ...legal, b4mActiveLocation: { instanceId: 'ui-loc-a', cardId: 'b4m-lo-001', counters: {} } }, 0)).toEqual([]);

    const html = renderToStaticMarkup(<B4mStatus state={legal} mySeat={0} onAction={() => {}} />);
    expect(html).toContain('b4m-shuffle');
    expect(html).toContain('Shuffle a Resource Pile');
    const used = renderToStaticMarkup(<B4mStatus state={{ ...legal, b4mPileShuffledRound: 3 }} mySeat={0} onAction={() => {}} />);
    expect(used).not.toContain('b4m-shuffle');
  });
});