import { useEffect, useRef, useState } from 'react';
import type { JSX, PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CardDef } from '@re/game-core';
import { CardView } from './CardView';
import { popupPlacement, type PopupPlacement } from './hoverCardPos';
import { LONG_PRESS_MS, isTouchUi, movedBeyondTolerance, type Point } from './touchLongPress';

/**
 * M4-T11: HoverCard — wraps any small card (hand, market, play area) and
 * shows an enlarged full-text copy of the card on hover.
 *
 * The popup is rendered through a PORTAL into document.body. Two CSS rules make
 * that necessary, and both stay invisible until a trigger sits inside the
 * Skill Draft's decision card:
 *   - `.decision-card` has `transform: translateX(-50%)`, and a transformed
 *     ancestor becomes the containing block for `position: fixed` descendants.
 *     Viewport coordinates were therefore interpreted relative to the decision
 *     card (bottom-centre of the screen), throwing the popup off-screen.
 *   - `.decision-card` also sets `backdrop-filter` and `z-index: 45`, so it
 *     forms a STACKING CONTEXT: the popup's `z-index: 100` was local to it, so
 *     the fixed bottom action bar (`z-index: 50`) painted OVER the popup.
 * A portal escapes both.
 *
 * Placement is pure viewport math (`hoverCardPos.popupPlacement`), so it needs
 * no measure-after-mount pass — that would require useLayoutEffect, which
 * React does not run during server rendering.
 *
 * pointer-events are off so the popup never swallows clicks meant for the
 * trigger.
 *
 * TOUCH (phones/tablets): there is no hover, so a LONG PRESS (~450ms) opens a
 * large centred copy of the card instead, and a tap anywhere dismisses it. The
 * click that ends the long press is swallowed so the press does not also play
 * the hand card / buy the pile. The gesture state machine is in
 * `touchLongPress.ts`; desktop browsers never enter it.
 */

/** How long after a long press a click is still considered the same gesture. */
const CLICK_SUPPRESS_MS = 700;

interface PressState {
  readonly timer: ReturnType<typeof setTimeout>;
  readonly start: Point;
}

export interface HoverCardProps {
  readonly def: CardDef;
  readonly children: ReactNode;
  /** Player decorations — forwarded to the popup CardView (character skills). */
  readonly decorations?: number;
  /** HP ring data — forwarded to the popup CardView for characters. */
  readonly hp?: number;
  readonly maxHp?: number;
}

export function HoverCard({ def, children, decorations, hp, maxHp }: HoverCardProps): JSX.Element {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<PopupPlacement | null>(null);
  // Touch only: the full-card overlay opened by a long press.
  const [expanded, setExpanded] = useState(false);
  const pressRef = useRef<PressState | null>(null);
  // Set when a long press fires so the click it ends with is swallowed.
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPress = (): void => {
    const press = pressRef.current;
    if (press === null) return;
    clearTimeout(press.timer);
    pressRef.current = null;
  };

  // A press pending when the card unmounts must not fire later.
  useEffect(() => () => {
    cancelPress();
    if (suppressTimerRef.current !== null) clearTimeout(suppressTimerRef.current);
  }, []);

  // Escape closes the expanded card (a keyboard/remote convenience; a tap is
  // still the primary dismissal).
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const show = (): void => {
    if (isTouchUi()) return; // phones get the long-press overlay instead
    const el = triggerRef.current;
    if (el === null) return;
    const r = el.getBoundingClientRect();
    setPos(popupPlacement(r, { width: window.innerWidth, height: window.innerHeight }));
  };

  const hide = (): void => setPos(null);

  const onPointerDown = (e: ReactPointerEvent<HTMLSpanElement>): void => {
    // A real mouse keeps hover — even on a touch-capable laptop.
    if (e.pointerType === 'mouse') return;
    if (!isTouchUi()) return;
    cancelPress();
    const start: Point = { x: e.clientX, y: e.clientY };
    const timer = setTimeout(() => {
      pressRef.current = null;
      // The release still produces a click on the trigger; swallow it so a
      // long press never also plays the card or buys the pile.
      suppressClickRef.current = true;
      if (suppressTimerRef.current !== null) clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = setTimeout(() => {
        suppressClickRef.current = false;
        suppressTimerRef.current = null;
      }, CLICK_SUPPRESS_MS);
      setPos(null);
      setExpanded(true);
    }, LONG_PRESS_MS);
    pressRef.current = { timer, start };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLSpanElement>): void => {
    const press = pressRef.current;
    if (press === null) return;
    if (movedBeyondTolerance(press.start, { x: e.clientX, y: e.clientY })) cancelPress();
  };

  const onClickCapture = (e: ReactMouseEvent<HTMLSpanElement>): void => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  // Long-press on an image/link would raise the OS callout/context menu on
  // touch; the card overlay is the intended affordance there. Desktop
  // right-click keeps its normal menu.
  const onContextMenu = (e: ReactMouseEvent<HTMLSpanElement>): void => {
    if (isTouchUi()) e.preventDefault();
  };

  return (
    <span
      className="hover-card"
      ref={triggerRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onClickCapture={onClickCapture}
      onContextMenu={onContextMenu}
    >
      {children}
      {pos !== null && !expanded &&
        createPortal(
          <span
            className={pos.above ? 'hover-card-pop above' : 'hover-card-pop below'}
            style={{ left: pos.x, top: pos.y }}
            aria-hidden="true"
          >
            <CardView def={def} decorations={decorations} hp={hp} maxHp={maxHp} />
          </span>,
          document.body,
        )}
      {expanded &&
        createPortal(
          <span
            className="touch-card-backdrop"
            data-expanded-card={def.id}
            role="dialog"
            aria-modal="true"
            aria-label={`${def.name} — tap to close`}
            onClick={() => setExpanded(false)}
          >
            <span className="touch-card-pop" aria-hidden="true">
              <CardView def={def} decorations={decorations} hp={hp} maxHp={maxHp} />
              <span className="touch-card-hint">Tap to close</span>
            </span>
          </span>,
          document.body,
        )}
    </span>
  );
}