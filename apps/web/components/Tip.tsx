"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { GlossaryId } from "../lib/glossary";
import { useGameStore } from "../lib/store";

/** Hover this long before a tip opens, so it stays out of the way of fast play. Keyboard focus opens it at once. */
const OPEN_DELAY_MS = 400;
/** Moving from one tip's element to another's within this long opens the next at once. */
const REOPEN_WINDOW_MS = 300;
/** Leaving the element closes the tip after this long, so the pointer can cross onto the tip. */
const CLOSE_GRACE_MS = 120;
const GAP_PX = 6;
const EDGE_PX = 8;

/** One tip is open at a time; opening another closes this one. */
let closeOpenTip: (() => void) | null = null;
let lastClosedAt = 0;

export type TipPlacement = "top" | "bottom";

export interface TipAnchorProps {
  ref: (element: HTMLElement | null) => void;
  onPointerEnter: (event: React.PointerEvent) => void;
  onPointerLeave: () => void;
  onPointerDown: () => void;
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
 * no room), and closes on leave, blur, a press or Escape. The pointer can
 * move onto the tip without closing it. The text is always in the DOM,
 * hidden while closed, so `aria-describedby` reads it to screen readers
 * without changing the element's name. Touch doesn't open it.
 *
 * With `learnMore`, the tip ends in "Learn more ›", which opens the glossary
 * at that entry; with the keyboard, ? on the focused element does the same.
 */
export function useTip(text: ReactNode, placement: TipPlacement, learnMore?: GlossaryId): { anchor: TipAnchorProps; tip: ReactNode } {
  const id = useId();
  const anchorRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [openedBy, setOpenedBy] = useState<"pointer" | "focus">("pointer");
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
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
    (by: "pointer" | "focus") => {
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

  const openGlossary = () => {
    if (!learnMore) return;
    close();
    useGameStore.getState().openGlossary(learnMore);
  };

  useEffect(
    () => () => {
      clearTimer();
      if (closeOpenTip === close) closeOpenTip = null;
    },
    [close]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, close]);

  // Measure once it's rendered (invisibly), then place it beside the element, inside the window.
  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return;
    const a = anchorRef.current.getBoundingClientRect();
    const t = tipRef.current.getBoundingClientRect();
    const above = a.top - GAP_PX - t.height;
    const below = a.bottom + GAP_PX;
    const fitsAbove = above >= EDGE_PX;
    const fitsBelow = below + t.height <= window.innerHeight - EDGE_PX;
    const top = placement === "top" ? (fitsAbove || !fitsBelow ? above : below) : fitsBelow || !fitsAbove ? below : above;
    const centered = a.left + a.width / 2 - t.width / 2;
    const left = Math.min(Math.max(EDGE_PX, centered), window.innerWidth - EDGE_PX - t.width);
    setPosition({ left, top: Math.max(EDGE_PX, top) });
  }, [open, openedBy, placement, text]);

  const anchor: TipAnchorProps = {
    ref: (element) => {
      anchorRef.current = element;
    },
    onPointerEnter: (event) => {
      if (event.pointerType === "touch") return;
      if (Date.now() - lastClosedAt < REOPEN_WINDOW_MS || closeOpenTip) {
        show("pointer");
        return;
      }
      clearTimer();
      timer.current = window.setTimeout(() => show("pointer"), OPEN_DELAY_MS);
    },
    onPointerLeave: scheduleClose,
    onPointerDown: close,
    onFocus: (event) => {
      if ((event.target as HTMLElement).matches(":focus-visible")) show("focus");
    },
    onBlur: close,
    onKeyDown: (event) => {
      if (event.key !== "?" || !learnMore) return;
      event.preventDefault();
      openGlossary();
    },
    "aria-describedby": id,
  };

  const style: CSSProperties = position ? { left: position.left, top: position.top } : { left: 0, top: 0, visibility: "hidden" };
  const tip = mounted
    ? createPortal(
        <div
          ref={tipRef}
          id={id}
          role="tooltip"
          hidden={!open}
          style={style}
          onPointerEnter={clearTimer}
          onPointerLeave={scheduleClose}
          className="fixed z-[60] max-w-[18rem] cursor-default select-none rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs leading-snug text-[#e7e9ee] shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
        >
          {text}
          {learnMore && (
            <span className="mt-1.5 flex justify-end border-t border-line pt-1.5">
              <span className="sr-only">Press question mark to learn more.</span>
              {openedBy === "focus" ? (
                <span aria-hidden className="text-[#9aa3b8]">
                  Press ? to learn more
                </span>
              ) : (
                // Out of the tab order and hidden from screen readers: the keyboard gets ?, and the description says so.
                <button type="button" tabIndex={-1} aria-hidden onClick={openGlossary} className="cursor-pointer font-semibold text-accent hover:underline">
                  Learn more ›
                </button>
              )}
            </span>
          )}
        </div>,
        document.body
      )
    : null;

  return { anchor, tip };
}
