"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect } from "react";
import { useGameStore } from "../lib/store";

/**
 * What the AI did over the turn that just ended, once it's over, so a turn
 * that went by while you looked elsewhere (or skipped it) can still be taken
 * in: a line for each install, rez, advance, score and run, then its credits
 * and draws. The cards those lines name stay highlighted on the table while
 * it's up. It stays until Got it, Escape, or your next action; the full
 * account is in History. Don't show again turns recaps off, until "Show turn
 * recap" in the ⚙ menu turns them back on.
 */
export function TurnRecap() {
  const recap = useGameStore((s) => s.turnRecap);
  const dismiss = useGameStore((s) => s.dismissTurnRecap);
  const setShowTurnRecap = useGameStore((s) => s.setShowTurnRecap);
  // A run outcome still on screen has Escape first.
  const runResultShowing = useGameStore((s) => s.runBeats.length > 0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!recap || runResultShowing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recap, runResultShowing, dismiss]);

  return (
    // Right edge, growing up from the midline: below it are the piles and
    // turn controls.
    <div className="pointer-events-none fixed bottom-1/2 right-3 z-40 w-72 pb-3">
      <AnimatePresence>
        {recap && (
          <motion.section
            key={recap.seq}
            aria-label={`${recap.side === "corp" ? "Corp" : "Runner"}'s last turn`}
            initial={{ opacity: 0, x: reduceMotion ? 0 : 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            className={`pointer-events-auto flex flex-col gap-2 rounded-lg border-l-4 border-y border-r border-y-line border-r-line bg-panel/95 p-3 text-xs text-[#c3c9d6] shadow-lg backdrop-blur-sm ${
              recap.side === "corp" ? "border-l-corp-red" : "border-l-runner-blue"
            }`}
          >
            <h2 className={`text-[11px] font-semibold uppercase tracking-wide ${recap.side === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
              {recap.side === "corp" ? "Corp's" : "Runner's"} turn
            </h2>
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {recap.lines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            {recap.more > 0 && <p className="text-[#7a8296]">…and {recap.more} more in History.</p>}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                title="Turn it back on with Show turn recap in the ⚙ menu"
                className="focus-ring rounded px-1 py-1 text-[11px] text-[#7a8296] underline-offset-2 hover:text-[#c3c9d6] hover:underline"
                onClick={() => setShowTurnRecap(false)}
              >
                Don't show again
              </button>
              <button type="button" className="focus-ring rounded border border-line px-3 py-1 text-xs text-[#e7e9ee] hover:border-accent" onClick={dismiss}>
                Got it
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
