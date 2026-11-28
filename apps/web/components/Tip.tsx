"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ControlTip } from "../lib/controlTips";
import type { GlossaryId } from "../lib/glossary";
import { useGameStore } from "../lib/store";
import { placeTip, type TipPlacement } from "../lib/tipPlacement";
import { touchPress } from "../lib/touch";

export type { TipPlacement };

/** Hover this long before a tip opens, so it stays out of the way of fast play. Keyboard focus opens it at once. */
const OPEN_DELAY_MS = 400;
/** Moving from one tip's element to another's within this long opens the next at once. */
const REOPEN_WINDOW_MS = 300;
/** Leaving the element closes the tip after this long, so the pointer can cross onto the tip. */
const CLOSE_GRACE_MS = 120;

/** One tip is open at a time; opening another closes this one. */
let closeOpenTip: (() => void) | null = null;
let lastClosedAt = 0;

export interface TipAnchorProps {
  ref: (element: HTMLElement | null) => void;
  onPointerEnter: (event: React.PointerEvent) => void;
  onPointerLeave: (event: React.PointerEvent) => void;
  onPointerDown: (event: React.PointerEvent) => void;
  onPointerMove: (event: React.PointerEvent) => void;
  onPointerUp: (event: React.PointerEvent) => void;
  onPointerCancel: () => void;
  onContextMenu: (event: React.MouseEvent) => void;
  onFocus: (event: React.FocusEvent) => void;
  onBlur: () => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
  "aria-describedby": string;
}

/**
 * A tooltip for one element: spread `anchor` onto it and render `tip`
 * anywhere outside it (it portals to the body, but React still bubbles its
 * events up to where it's rendered). It opens after a short hover or on
 * keyboard focus, on the `placement` side of the element (flipping if there's
 * no room, and keeping clear of a card shown large: `placeTip`), and closes
 * on leave, blur, a press or Escape. The text is always in the DOM, hidden
 * while closed, so `aria-describedby` reads it to screen readers without
 * changing the element's name. On a touch screen a long press opens it, and
 * so does a tap on an element that isn't a button; the next touch anywhere
 * else closes it. Opened by touch, it can always be tapped ("Learn more").
 *
 * With `learnMore`, ? opens the glossary at that entry while the tip is open
 * or its element has focus. An `interactive` tip can be hovered, and ends in
 * a "Learn more ›" button; otherwise it takes no pointer events, so it never
 * covers the next control over, and says to press ?.
 */
export function useTip(text: ReactNode, placement: TipPlacement, learnMore?: GlossaryId, interactive = true): { anchor: TipAnchorProps; tip: ReactNode } {
  const id = useId();
  const anchorRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [openedBy, setOpenedBy] = useState<"pointer" | "focus" | "touch">("pointer");
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const hoveredCardId = useGameStore((s) => s.hoveredCardId);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const clearTimer = () => window.clearTimeout(timer.current);

  const close = useCallback(() => {
    clearTimer();
    setOpen((wasOpen) => {
      if (wasOpen) lastClosedAt = Date.now();
      return false;
    });
    setPosition(null);
  }, []);

  const show = useCallback(
    (by: "pointer" | "focus" | "touch") => {
      clearTimer();
      if (closeOpenTip && closeOpenTip !== close) closeOpenTip();
      closeOpenTip = close;
      setOpenedBy(by);
      setOpen(true);
    },
    [close]
  );

  const scheduleClose = () => {
    clearTimer();
    timer.current = window.setTimeout(close, CLOSE_GRACE_MS);
  };

  const openGlossary = useCallback(() => {
    if (!learnMore) return;
    close();
    useGameStore.getState().openGlossary(learnMore);
  }, [close, learnMore]);

  useEffect(
    () => () => {
      clearTimer();
      if (closeOpenTip === close) closeOpenTip = null;
    },
    [close]
  );

  // Caught on the way down, so ? here goes to this tip's entry before a card shown large (`HoverZoom`) takes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key !== "?" || !learnMore || event.defaultPrevented || useGameStore.getState().glossary.open) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]")) return;
      event.preventDefault();
      openGlossary();
    };
    // A touch anywhere but the tip puts it away; hovering does that with a mouse.
    const onTouch = (event: PointerEvent) => {
      if (event.pointerType === "touch" && !(event.target instanceof Node && tipRef.current?.contains(event.target))) close();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onTouch, true);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onTouch, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, close, learnMore, openGlossary]);

  // Measure once it's rendered (invisibly), then place it beside the element,
  // inside the window and clear of the card shown large, if any. Placed again
  // when that card changes, since the zoom can open after the tip.
  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return;
    const zoom = hoveredCardId ? document.querySelector(`[data-hover-zoom="${CSS.escape(hoveredCardId)}"]`) : null;
    setPosition(
      placeTip(
        anchorRef.current.getBoundingClientRect(),
        tipRef.current.getBoundingClientRect(),
        { width: window.innerWidth, height: window.innerHeight },
        placement,
        zoom?.getBoundingClientRect() ?? null
      )
    );
  }, [open, openedBy, placement, text, hoveredCardId]);

  const touch = touchPress(
    () => show("touch"),
    () => {
      if (anchorRef.current && !anchorRef.current.matches("button, a")) show("touch");
    }
  );
  const anchor: TipAnchorProps = {
    ref: (element) => {
      anchorRef.current = element;
    },
    ...touch,
    onPointerEnter: (event) => {
      if (event.pointerType === "touch") return;
      if (Date.now() - lastClosedAt < REOPEN_WINDOW_MS || closeOpenTip) {
        show("pointer");
        return;
      }
      clearTimer();
      timer.current = window.setTimeout(() => show("pointer"), OPEN_DELAY_MS);
    },
    onPointerLeave: (event) => {
      if (event.pointerType !== "touch") scheduleClose();
    },
    onPointerDown: (event) => {
      if (event.pointerType === "touch") touch.onPointerDown(event);
      else close();
    },
    onFocus: (event) => {
      if ((event.target as HTMLElement).matches(":focus-visible")) show("focus");
    },
    onBlur: close,
    onKeyDown: (event) => {
      if (event.key !== "?" || !learnMore || event.defaultPrevented) return;
      event.preventDefault();
      openGlossary();
    },
    "aria-describedby": id,
  };

  const tappable = interactive || openedBy === "touch";
  const style: CSSProperties = position ? { left: position.left, top: position.top } : { left: 0, top: 0, visibility: "hidden" };
  const tip = mounted
    ? createPortal(
        <div
          ref={tipRef}
          id={id}
          role="tooltip"
          hidden={!open}
          style={style}
          onPointerEnter={tappable ? clearTimer : undefined}
          onPointerLeave={
            tappable
              ? (event) => {
                  if (event.pointerType !== "touch") scheduleClose();
                }
              : undefined
          }
          className={`fixed z-tip max-w-[18rem] cursor-default select-none rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs leading-snug text-fg shadow-[0_8px_24px_rgba(0,0,0,0.6)] ${
            tappable ? "" : "pointer-events-none"
          }`}
        >
          {text}
          {learnMore && (
            <span className="mt-1.5 flex justify-end border-t border-line pt-1.5">
              <span className="sr-only">Press question mark to learn more.</span>
              {(interactive && openedBy === "pointer") || openedBy === "touch" ? (
                // Out of the tab order and hidden from screen readers: the keyboard gets ?, and the description says so.
                <button type="button" tabIndex={-1} aria-hidden onClick={openGlossary} className="cursor-pointer font-semibold text-accent hover:underline">
                  Learn more ›
                </button>
              ) : (
                <span aria-hidden className="text-fg-muted">
                  Press ? to learn more
                </span>
              )}
            </span>
          )}
        </div>,
        document.body
      )
    : null;

  return { anchor, tip };
}

/**
 * `useTip` for a control in a list or a branch: `children` gets the props to
 * spread on it (none when `tip` is null). Not hoverable, so a tip never covers
 * the next button over in a crowded row; ? opens the glossary.
 */
export function WithTip({
  tip,
  placement,
  children,
}: {
  tip: ControlTip | null;
  placement: TipPlacement;
  children: (anchor: Partial<TipAnchorProps>) => ReactNode;
}) {
  const { anchor, tip: node } = useTip(tip?.text ?? null, placement, tip?.learnMore, false);
  return (
    <>
      {children(tip ? anchor : {})}
      {tip && node}
    </>
  );
}

/** `anchor`, for an element with focus handlers of its own: both run. */
export function joinFocusHandlers<E extends Element>(
  anchor: Partial<TipAnchorProps>,
  own: { onFocus?: (event: FocusEvent<E>) => void; onBlur?: (event: FocusEvent<E>) => void }
): Omit<Partial<TipAnchorProps>, "onFocus" | "onBlur"> & { onFocus: (event: FocusEvent<E>) => void; onBlur: (event: FocusEvent<E>) => void } {
  return {
    ...anchor,
    onFocus: (event: FocusEvent<E>) => {
      anchor.onFocus?.(event);
      own.onFocus?.(event);
    },
    onBlur: (event: FocusEvent<E>) => {
      anchor.onBlur?.();
      own.onBlur?.(event);
    },
  };
}
