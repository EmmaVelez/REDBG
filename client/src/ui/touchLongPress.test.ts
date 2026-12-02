import { describe, expect, it } from 'vitest';
import {
  LONG_PRESS_MS,
  LONG_PRESS_MOVE_TOLERANCE_PX,
  isTouchUi,
  movedBeyondTolerance,
} from './touchLongPress';

/**
 * The touch gesture behind HoverCard's long-press overlay. The client suite
 * renders under Node (no DOM), so the gesture math is unit-tested directly and
 * the component's static markup is covered in ui.test.tsx.
 */

describe('touchLongPress', () => {
  it('reports a desktop/server environment as NOT touch UI', () => {
    // Node test environment: no window, so the guarded probe must say mouse.
    expect(typeof window).toBe('undefined');
    expect(isTouchUi()).toBe(false);
  });

  it('arms the overlay only after a real hold', () => {
    // A deliberate delay — shorter than this is an ordinary tap.
    expect(LONG_PRESS_MS).toBeGreaterThanOrEqual(350);
    expect(LONG_PRESS_MS).toBeLessThanOrEqual(700);
  });

  it('keeps a still finger (or tiny jitter) as a long press', () => {
    expect(movedBeyondTolerance({ x: 10, y: 10 }, { x: 10, y: 10 })).toBe(false);
    expect(movedBeyondTolerance({ x: 10, y: 10 }, { x: 14, y: 13 })).toBe(false);
    // exactly at the tolerance is not movement yet
    expect(
      movedBeyondTolerance(
        { x: 0, y: 0 },
        { x: LONG_PRESS_MOVE_TOLERANCE_PX, y: 0 },
      ),
    ).toBe(false);
  });

  it('cancels once the finger slides (scroll/drag, not a press)', () => {
    expect(movedBeyondTolerance({ x: 10, y: 10 }, { x: 30, y: 10 })).toBe(true);
    expect(movedBeyondTolerance({ x: 10, y: 10 }, { x: 10, y: 24 })).toBe(true);
  });

  it('measures the tolerance as a radius, not a per-axis box', () => {
    // 8px + 8px is ~11.3px diagonal — past a 10px radius even though each
    // axis alone is inside it.
    expect(movedBeyondTolerance({ x: 0, y: 0 }, { x: 8, y: 8 })).toBe(true);
    expect(movedBeyondTolerance({ x: 0, y: 0 }, { x: 8, y: 8 }, 12)).toBe(false);
  });
});