"use client";

import { useEffect, useRef } from "react";
import { PORTRAIT_ONLY_QUERY } from "../lib/portraitOnly";

/**
 * "Best played in portrait": covers the whole app on a phone held sideways
 * (`PORTRAIT_ONLY_QUERY`). There's no way past it; turning the phone back
 * carries on where you were.
 *
 * Showing and hiding is pure CSS (`.rotate-overlay` in globals.css), and the
 * app underneath stays mounted: it's only `visibility: hidden`, so nothing
 * reloads, game state, timers and animations carry on, and the hidden controls
 * leave the tab order and the accessibility tree. This component only handles
 * the keyboard: when the overlay comes up it's marked modal and takes focus (so a screen reader
 * announces the dialog), keys are kept from the app's shortcuts while it's up,
 * and focus goes back to where it was when it goes away.
 */
export function RotateToPortrait() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = window.matchMedia(PORTRAIT_ONLY_QUERY);
    // The last thing focused in the app, kept as it happens: by the time the query's change event fires, the browser
    // may already have taken focus off a control that just went hidden.
    let returnTo: HTMLElement | null = null;
    const track = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && !ref.current?.contains(event.target)) returnTo = event.target;
    };
    const sync = () => {
      const overlay = ref.current;
      if (!overlay) return;
      // Only while it's shown: other code takes any `[aria-modal="true"]` to mean a dialog is over the table.
      if (query.matches) {
        overlay.setAttribute("aria-modal", "true");
        overlay.focus({ preventScroll: true });
      } else {
        overlay.removeAttribute("aria-modal");
        restoreFocus(overlay);
      }
    };
    // The table lays itself out again for portrait a moment after the query changes, remounting some controls, so
    // for half a second focus is put back whenever it's lost (on the page or the overlay), and left alone otherwise.
    let retry: ReturnType<typeof setTimeout> | undefined;
    const restoreFocus = (overlay: HTMLElement, attempt = 0) => {
      clearTimeout(retry);
      if (query.matches) return;
      const active = document.activeElement;
      if (returnTo && (!active || active === document.body || active === overlay)) {
        (returnTo.isConnected ? returnTo : findAgain(returnTo))?.focus({ preventScroll: true });
      }
      if (attempt < 10) retry = setTimeout(() => restoreFocus(overlay, attempt + 1), 50);
    };
    // Registered at startup, before any other window listener, so it runs first and stops them all.
    const blockKeys = (event: KeyboardEvent) => {
      if (query.matches) event.stopImmediatePropagation();
    };
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) returnTo = document.activeElement;
    sync();
    query.addEventListener("change", sync);
    document.addEventListener("focusin", track);
    window.addEventListener("keydown", blockKeys, true);
    window.addEventListener("keyup", blockKeys, true);
    return () => {
      clearTimeout(retry);
      query.removeEventListener("change", sync);
      document.removeEventListener("focusin", track);
      window.removeEventListener("keydown", blockKeys, true);
      window.removeEventListener("keyup", blockKeys, true);
    };
  }, []);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="rotate-title"
      aria-describedby="rotate-text"
      className="rotate-overlay fixed inset-0 z-rotate-overlay flex-col items-center justify-center gap-4 bg-ink p-6 text-center outline-none"
    >
      <RotatingPhone />
      <h2 id="rotate-title" className="font-display text-xl font-semibold uppercase tracking-[0.14em] text-accent">
        Best played in portrait
      </h2>
      <p id="rotate-text" className="text-sm text-fg-muted">
        Turn your phone upright to keep playing.
      </p>
    </div>
  );
}

/**
 * The control that took `lost`'s place, by its id or accessible name: the table lays itself out again at the
 * sideways size, which remounts some controls (the turn buttons), so the node focus was on is gone.
 */
function findAgain(lost: HTMLElement): HTMLElement | null {
  const label = lost.getAttribute("aria-label");
  const selector = lost.id ? `#${CSS.escape(lost.id)}` : label ? `${lost.tagName.toLowerCase()}[aria-label="${CSS.escape(label)}"]` : null;
  if (!selector) return null;
  const found = document.querySelector(selector);
  return found instanceof HTMLElement ? found : null;
}

/** A phone outline turning from sideways to upright, with an arrow showing the turn. */
function RotatingPhone() {
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden className="text-accent">
      <path d="M82 30 A34 34 0 0 1 86 52" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M80 47 l6 6 l5 -7" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <g className="rotate-phone">
        <rect x="34" y="20" width="28" height="56" rx="5" stroke="currentColor" strokeWidth="3" />
        <rect x="38.5" y="27" width="19" height="38" rx="1.5" fill="currentColor" fillOpacity="0.15" />
        <circle cx="48" cy="70" r="1.8" fill="currentColor" />
      </g>
    </svg>
  );
}
