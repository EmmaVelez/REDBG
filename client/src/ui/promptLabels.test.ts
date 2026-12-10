import { describe, it, expect } from 'vitest';
import { setup, startTurn, PREMIER_CARDS, FIRST_TIMER_PILES } from '@re/game-core';
import { optionLabel } from './promptLabels';

/**
 * M6 UI polish: Back For More prompts whose options are not card instance ids.
 * Before this, `b4mGuess` numbers rendered as player seats ("Me (seat 3)") and
 * `b4mShuffleChoose` showed raw pile ids ("hg").
 */

const state = startTurn(setup(
  { seed: 7, players: [{ name: 'Me', controller: 'human' }, { name: 'P2', controller: 'human' }] },
  PREMIER_CARDS,
  FIRST_TIMER_PILES,
));

describe('optionLabel — Back For More prompts', () => {
  it('labels LO-019 Crypt guesses as Decoration totals, not seats', () => {
    expect(optionLabel(state, '0', 'b4mGuess')).toBe('0 Decorations');
    expect(optionLabel(state, '7', 'b4mGuess')).toBe('7 Decorations');
    expect(optionLabel(state, '1', 'b4mGuess')).not.toContain('seat');
  });

  it('labels a Resource pile by the card on top of it', () => {
    const label = optionLabel(state, 'hg', 'b4mShuffleChoose');
    expect(label).toMatch(/ Pile$/);
    expect(label).not.toBe('hg');
  });

  it('keeps the Decline option readable', () => {
    expect(optionLabel(state, 'Decline', 'b4mShuffleChoose')).toBe('Decline');
  });

  it('capitalises card-type prompts (Ada / Alyssa)', () => {
    expect(optionLabel(state, 'action', 'b4mAdaNameType')).toBe('Action');
    expect(optionLabel(state, 'weapon', 'alyssaNameType')).toBe('Weapon');
    expect(optionLabel(state, 'Decline', 'b4mAdaNameType')).toBe('Decline');
  });

  it('still labels seat prompts with the player name', () => {
    expect(optionLabel(state, '1', 'choosePlayer')).toBe('P2 (seat 1)');
  });
});