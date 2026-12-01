"use client";

import type { PlayerView, Side } from "@netrunner/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import { currentHint, type HintId } from "../lib/firstGame";
import { useHelpStore } from "../lib/helpStore";
import { useGameStore } from "../lib/store";
import { GlossaryTermButton } from "./HowToPlay";

/**
 * A first-game hint (`currentHint`, lib/firstGame.ts): a small card at the
 * left edge of the table, level with the midline, saying what to do at this
 * moment. It never blocks play: nothing else on the table waits for it, and
 * only the card itself takes clicks. When it's over a card you want, "Hide"
 * folds it to a small tab until the next hint; on a phone it also waits while
 * the AI's turn recap is up, rather than land on top of it, and folds to a
 * tab at the top right while a card menu, a run or its result is up (`phone`, `busy`). Opened there, it
 * overlaps the turn controls and the Runner's piles in phone landscape, so it's layered over them
 * (`z-hint-raised`); under them, they took the taps meant for its buttons (issue #14). "Got it" dismisses that
 * hint for good, "No more hints" turns them all off (back on from the ⚙ menu
 * or How to play), both remembered in this browser (lib/helpStore.ts).
 * Either way focus stays here rather than dropping to the page. A polite live
 * region, so a screen reader hears each new hint without losing its place.
 */
export function FirstGameHint({
  view,
  side,
  yourMove,
  phone = false,
  busy = false,
}: {
  view: PlayerView;
  side: Side;
  yourMove: boolean;
  phone?: boolean;
  busy?: boolean;
}) {
  const showHints = useHelpStore((s) => s.showHints);
  const dismissedHints = useHelpStore((s) => s.dismissedHints);
  const dismissHint = useHelpStore((s) => s.dismissHint);
  const setShowHints = useHelpStore((s) => s.setShowHints);
  const openHowToPlay = useHelpStore((s) => s.openHowToPlay);
  const recapShowing = useGameStore((s) => s.turnRecap !== null);
  const regionRef = useRef<HTMLDivElement>(null);
  const [hiddenId, setHiddenId] = useState<HintId | null>(null);
  const dismissed = useMemo(() => new Set(dismissedHints), [dismissedHints]);
  const hint = showHints ? currentHint(view, side, yourMove, dismissed) : null;
  const folded = hint !== null && hint.id === hiddenId;
  const hintId = hint?.id ?? null;

  // Folded only until the next hint: once this one goes, it comes back open.
  useEffect(() => {
    if (hintId !== hiddenId) setHiddenId(null);
  }, [hintId, hiddenId]);

  // On a phone a card menu or a run fills the middle of the screen, where the
  // hint sits, so the hint folds to its tab (top right, under a menu's header so its Close stays clear) while one is open and
  // opens again after. The tab still opens it on request.
  const autoFolded = useRef(false);
  useEffect(() => {
    if (!phone || !hintId) return;
    if (busy) {
      // One the player already hid stays theirs: it doesn't open again after.
      setHiddenId((hidden) => {
        if (hidden !== hintId) autoFolded.current = true;
        return hintId;
      });
    } else if (autoFolded.current) {
      setHiddenId(null);
      autoFolded.current = false;
    }
  }, [phone, busy, hintId]);
  const atTop = phone && busy;

  /** Runs `act`, which takes this hint away, keeping focus in the region rather than losing it to the page. */
  const thenKeepFocus = (act: () => void) => () => {
    const hadFocus = regionRef.current?.contains(document.activeElement) ?? false;
    act();
    if (hadFocus) regionRef.current?.focus();
  };

  return (
    <div
      ref={regionRef}
      tabIndex={-1}
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed outline-none ${
        atTop ? "z-hint-raised right-3 top-[calc(var(--top-band,0px)_+_3.5rem)]" : "z-toasts left-3 top-1/2 -translate-y-1/2"
      } ${recapShowing ? "max-sm:hidden" : ""}`}
    >
      {hint && folded && (
        <button
          type="button"
          data-hint={hint.id}
          aria-label={`Show hint: ${hint.title}`}
          className="focus-ring pointer-events-auto rounded-full border border-accent/70 bg-panel/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-accent shadow-lg backdrop-blur-sm"
          onClick={thenKeepFocus(() => setHiddenId(null))}
        >
          Hint
        </button>
      )}
      {hint && !folded && (
        <aside
          key={hint.id}
          aria-label="Hint"
          data-hint={hint.id}
          className="pointer-events-auto w-[min(17rem,calc(100vw-1.5rem))] rounded-lg border border-accent/70 bg-panel/95 p-3 text-xs shadow-lg backdrop-blur-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Hint · {hint.title}</p>
            <button
              type="button"
              title="Fold this hint away until the next one"
              className="focus-ring -mr-1 -mt-0.5 rounded px-1 text-[11px] text-fg-muted hover:text-accent"
              onClick={thenKeepFocus(() => setHiddenId(hint.id))}
            >
              Hide
            </button>
          </div>
          <p className="mt-1 leading-relaxed text-fg-soft">{hint.text}</p>
          {hint.terms.length > 0 && (
            <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-fg-muted">
              <span>More:</span>
              {hint.terms.map((id) => (
                <GlossaryTermButton key={id} id={id} />
              ))}
            </p>
          )}
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="flex gap-3">
              <button type="button" className="focus-ring rounded text-[11px] text-fg-muted hover:text-accent" onClick={openHowToPlay}>
                How to play
              </button>
              <button
                type="button"
                className="focus-ring rounded text-[11px] text-fg-muted hover:text-accent"
                onClick={thenKeepFocus(() => setShowHints(false))}
              >
                No more hints
              </button>
            </span>
            <button
              type="button"
              className="focus-ring rounded bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-ink"
              onClick={thenKeepFocus(() => dismissHint(hint.id))}
            >
              Got it
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
