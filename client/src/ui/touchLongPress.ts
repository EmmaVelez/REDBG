/**
 * Touch long-press support for `HoverCard`.
 *
 * Phones have no hover, so the desktop "rest the pointer on a card to read it"
 * affordance does not exist there. On a touch device the wrapper instead
 * expands the full card after a held press, and a tap anywhere dismisses it.
 * Desktop mice keep the original hover popup untouched (see HoverCard).
 *
 * The gesture math lives here, free of React/DOM, so it can be unit-tested —
 * `isTouchUi` is the only window probe and it is guarded, because the client
 * tests render statically under Node.
 */

/** How long the finger must stay down before the card expands. */
export const LONG_PRESS_MS = 450;

/** A press stops being a long press once the finger slides this far (px). */
export const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * True when the primary pointer cannot hover — phones and most tablets.
 * A touchscreen laptop with a mouse as its primary pointer is NOT touch UI,
 * so it keeps the hover popup; a narrow desktop window does the same.
 */
export function isTouchUi(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: none), (pointer: coarse)').matches;
}

/**
 * Whether the finger has slid far enough that this is a scroll/drag rather
 * than a long press. The tolerance is a radius, not a per-axis box: a diagonal
 * swipe of 8px + 8px (~11.3px) already counts as movement.
 */
export function movedBeyondTolerance(
  start: Point,
  current: Point,
  tolerance: number = LONG_PRESS_MOVE_TOLERANCE_PX,
): boolean {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  return Math.hypot(dx, dy) > tolerance;
}