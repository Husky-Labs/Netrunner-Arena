"use client";

import type { PlayerView, Side } from "@netrunner/engine";
import { useMemo } from "react";
import { currentHint } from "../lib/firstGame";
import { useHelpStore } from "../lib/helpStore";
import { GlossaryTermButton } from "./HowToPlay";

/**
 * A first-game hint (`currentHint`, lib/firstGame.ts): a small card at the
 * left edge of the table, level with the midline, saying what to do at this
 * moment. It never blocks play: nothing else on the table waits for it, and
 * only the card itself takes clicks. "Got it" dismisses that hint for good,
 * "No more hints" turns them all off (back on from the ⚙ menu or How to
 * play), both remembered in this browser (lib/helpStore.ts). A polite live
 * region, so a screen reader hears each new hint without losing its place.
 */
export function FirstGameHint({ view, side, yourMove }: { view: PlayerView; side: Side; yourMove: boolean }) {
  const showHints = useHelpStore((s) => s.showHints);
  const dismissedHints = useHelpStore((s) => s.dismissedHints);
  const dismissHint = useHelpStore((s) => s.dismissHint);
  const setShowHints = useHelpStore((s) => s.setShowHints);
  const openHowToPlay = useHelpStore((s) => s.openHowToPlay);
  const dismissed = useMemo(() => new Set(dismissedHints), [dismissedHints]);
  const hint = showHints ? currentHint(view, side, yourMove, dismissed) : null;

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed left-3 top-1/2 z-toasts -translate-y-1/2">
      {hint && (
        <aside
          key={hint.id}
          aria-label="Hint"
          data-hint={hint.id}
          className="pointer-events-auto w-[min(17rem,calc(100vw-1.5rem))] rounded-lg border border-accent/70 bg-panel/95 p-3 text-xs shadow-lg backdrop-blur-sm"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Hint · {hint.title}</p>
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
              <button type="button" className="focus-ring rounded text-[11px] text-fg-muted hover:text-accent" onClick={() => setShowHints(false)}>
                No more hints
              </button>
            </span>
            <button
              type="button"
              className="focus-ring rounded bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-ink"
              onClick={() => dismissHint(hint.id)}
            >
              Got it
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
