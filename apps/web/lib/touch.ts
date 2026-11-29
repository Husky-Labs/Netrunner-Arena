import type { MouseEvent, PointerEvent } from "react";

/**
 * Touch stand-ins for hover, on a phone: holding a finger on something for
 * `LONG_PRESS_MS` does what hovering it does (shows a card large, opens a
 * tip), and the click that follows the long press is swallowed, so holding a
 * button to read about it doesn't also press it. Mouse and pen are left alone.
 */
export const LONG_PRESS_MS = 450;
/** A finger that moves further than this, in px, is scrolling, not pressing. */
const MOVE_SLOP = 10;
/** How long after a long press ends its click can still arrive and be swallowed. */
const CLICK_SWALLOW_MS = 400;

interface Press {
  timer: number;
  fired: boolean;
  x: number;
  y: number;
  onTap: (() => void) | undefined;
}

/**
 * The touch being held, if any. Only one finger is followed, and it's kept
 * here rather than per element, so a re-render mid-press (a long press that
 * opens a tip re-renders its element) doesn't lose it. The innermost element
 * with handlers takes the press; the ones around it leave it be.
 */
let press: Press | null = null;

function cancelPress(): void {
  if (press) window.clearTimeout(press.timer);
  press = null;
}

/** Swallows the click that follows a touch, if one comes. */
export function swallowNextClick(): void {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), CLICK_SWALLOW_MS);
}

export interface TouchPressHandlers {
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: (event: PointerEvent) => void;
  onPointerCancel: () => void;
  onContextMenu: (event: MouseEvent) => void;
}

/** Native events already taken by an element further in. */
const claimed = new WeakSet<Event>();

/** Pointer handlers that call `onLongPress` when a touch is held still on the element, and `onTap` (if given) for a short touch. */
export function touchPress(onLongPress: () => void, onTap?: () => void): TouchPressHandlers {
  return {
    onPointerDown: (event) => {
      if (event.pointerType !== "touch" || claimed.has(event.nativeEvent)) return;
      claimed.add(event.nativeEvent);
      cancelPress();
      const started: Press = { timer: 0, fired: false, x: event.clientX, y: event.clientY, onTap };
      started.timer = window.setTimeout(() => {
        started.fired = true;
        onLongPress();
      }, LONG_PRESS_MS);
      press = started;
    },
    onPointerMove: (event) => {
      if (!press || press.fired || event.pointerType !== "touch") return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_SLOP) cancelPress();
    },
    onPointerUp: (event) => {
      if (!press || event.pointerType !== "touch") return;
      const { fired, onTap: tap } = press;
      cancelPress();
      if (fired) swallowNextClick();
      else tap?.();
    },
    onPointerCancel: cancelPress,
    // Android opens the page's context menu on a long press; the press already did what it's for.
    onContextMenu: (event) => {
      if (press) event.preventDefault();
    },
  };
}

type Handlers = Record<string, unknown>;

/**
 * Two sets of props for one element, where a handler both have runs both
 * (`first`'s first). A touch press goes to `first`'s, since the first
 * handler to see a touch takes it.
 */
export function joinHandlers<A extends object, B extends object>(first: A, second: B): A & B {
  const joined: Handlers = { ...(first as Handlers), ...(second as Handlers) };
  for (const key of Object.keys(first)) {
    const a = (first as Handlers)[key];
    const b = (second as Handlers)[key];
    if (typeof a === "function" && typeof b === "function") {
      joined[key] = (...args: unknown[]) => {
        a(...args);
        b(...args);
      };
    }
  }
  return joined as A & B;
}
