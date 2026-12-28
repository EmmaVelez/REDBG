import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { shouldShowGameOverOverlay, revealPanelPrompts, isRevealPanelLocked } from './overlayOrder';
import type { Prompt } from '@re/game-core';

/**
 * The end screen must not pre-empt the reveal of the card that ended the game.
 * Reported 2026-11-14: defeating the boss popped the game-over screen straight
 * over the boss reveal, so the player never saw it.
 */
describe('game-over overlay precedence', () => {
  /** Numeric z-index of a single-class rule in styles.css (fails if absent). */
  const zIndex = (selector: string): number => {
    const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    const block = css.match(new RegExp(`${selector.replace(/\./g, '\\.')} \\{([^}]*)\\}`));
    expect(block, `${selector} rule not found`).not.toBeNull();
    const z = Number(/z-index:\s*(\d+)/.exec(block?.[1] ?? '')?.[1]);
    expect(Number.isNaN(z), `${selector} has no numeric z-index`).toBe(false);
    return z;
  };

  it('waits for a pending reveal/death overlay', () => {
    expect(shouldShowGameOverOverlay({ inGame: true, gameOver: true, revealPending: false })).toBe(true);
    expect(shouldShowGameOverOverlay({ inGame: true, gameOver: true, revealPending: true })).toBe(false);
    expect(shouldShowGameOverOverlay({ inGame: true, gameOver: false, revealPending: false })).toBe(false);
    expect(shouldShowGameOverOverlay({ inGame: true, gameOver: false, revealPending: true })).toBe(false);
    expect(shouldShowGameOverOverlay({ inGame: false, gameOver: true, revealPending: false })).toBe(false);
  });

  it('the mansion-door reveal paints above the seat-swap (game-over) backdrop', () => {
    expect(zIndex('.mansion-door-backdrop')).toBeGreaterThan(zIndex('.seat-swap-backdrop'));
  });

describe('reveal panel prompts (incl. Alfred Ashford post-reveal window)', () => {
  const prompt = (seat: number, kind?: string): Prompt => ({
    id: `p-${seat}-${kind ?? 'x'}`,
    seat,
    text: 'prompt',
    options: ['Decline'],
    ...(kind !== undefined ? { payload: { kind } } : {}),
  });

  it('shows the explorer their own prompts and locks the panel', () => {
    const input = { prompts: [prompt(0, 'takeOrBottom')], mySeat: 0, explorerSeat: 0, kind: 'explore' as const };
    expect(revealPanelPrompts(input)).toHaveLength(1);
    expect(isRevealPanelLocked(input)).toBe(true);
  });

  it('shows Alfred his post-reveal prompt during another player\'s explore and locks the panel', () => {
    const input = { prompts: [prompt(1, 'alfredExploreChoice')], mySeat: 1, explorerSeat: 0, kind: 'explore' as const };
    expect(revealPanelPrompts(input)).toHaveLength(1);
    expect(isRevealPanelLocked(input)).toBe(true);
  });

  it('does not surface Alfred\'s prompt to the explorer or spectators', () => {
    const alfredPrompt = prompt(1, 'alfredExploreChoice');
    for (const mySeat of [0, 2]) {
      const input = { prompts: [alfredPrompt], mySeat, explorerSeat: 0, kind: 'explore' as const };
      expect(revealPanelPrompts(input)).toEqual([]);
      expect(isRevealPanelLocked(input)).toBe(false);
    }
  });

  it('keeps unrelated own prompts out of another player\'s explore panel', () => {
    const input = { prompts: [prompt(1, 'someOtherPrompt')], mySeat: 1, explorerSeat: 0, kind: 'explore' as const };
    expect(revealPanelPrompts(input)).toEqual([]);
    expect(isRevealPanelLocked(input)).toBe(false);
  });

  it('preserves attack panels showing the viewer their own prompts', () => {
    const input = { prompts: [prompt(1, 'someOtherPrompt')], mySeat: 1, explorerSeat: 0, kind: 'attack' as const };
    expect(revealPanelPrompts(input)).toHaveLength(1);
    expect(isRevealPanelLocked(input)).toBe(true);
  });
});

describe('game-over overlay precedence (z-order checks)', () => {
  it('the mansion attachments hover card paints above every other board area', () => {
    // It is anchored at the mansion pile's TOP and is taller than the pile, so
    // it reaches down over the location area / Your table below. Those cards
    // are `position: relative` with z-index auto, so tree order would put them
    // on top unless the popup opts into a higher layer.
    const popup = zIndex('.mansion-attachments-hover');
    expect(popup).toBeGreaterThan(zIndex('.zone-pile-fan'));
    expect(popup).toBeGreaterThan(zIndex('.hover-card-pop'));
    // ...but it must stay under the full-screen surfaces.
    expect(popup).toBeLessThan(zIndex('.flight-card'));
    expect(popup).toBeLessThan(zIndex('.mansion-door-backdrop'));
  });
  });
});
