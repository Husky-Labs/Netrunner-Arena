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
    let returnTo: HTMLElement | null = null;
    const sync = () => {
      const overlay = ref.current;
      if (!overlay) return;
      // Only while it's shown: other code takes any `[aria-modal="true"]` to mean a dialog is over the table.
      if (query.matches) overlay.setAttribute("aria-modal", "true");
      else overlay.removeAttribute("aria-modal");
      if (query.matches) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body && !overlay.contains(active)) returnTo = active;
        overlay.focus({ preventScroll: true });
      } else {
        if (returnTo?.isConnected && document.activeElement === overlay) returnTo.focus({ preventScroll: true });
        returnTo = null;
      }
    };
    // Registered at startup, before any other window listener, so it runs first and stops them all.
    const blockKeys = (event: KeyboardEvent) => {
      if (query.matches) event.stopImmediatePropagation();
    };
    sync();
    query.addEventListener("change", sync);
    window.addEventListener("keydown", blockKeys, true);
    window.addEventListener("keyup", blockKeys, true);
    return () => {
      query.removeEventListener("change", sync);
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

/** A phone outline turning from sideways to upright, with an arrow showing the turn. */
function RotatingPhone() {
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden className="text-accent">
      <path d="M78 30 A34 34 0 0 1 82 52" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M76 47 l6 6 l5 -7" stroke="currentColor" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <g className="rotate-phone">
        <rect x="32" y="16" width="32" height="64" rx="6" stroke="currentColor" strokeWidth="3" />
        <rect x="37" y="24" width="22" height="44" rx="1.5" fill="currentColor" fillOpacity="0.15" />
        <circle cx="48" cy="73.5" r="2" fill="currentColor" />
      </g>
    </svg>
  );
}
