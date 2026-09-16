"use client";

import type { PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect } from "react";
import type { LogEntry } from "../lib/store";
import { LogPanel } from "./LogPanel";

/**
 * The full game log, replacing the permanently-open right-side log panel
 * this session shipped earlier — per the redesign, the board itself should
 * carry most of the information a player needs moment-to-moment (position,
 * animation, highlighting), with the full event-by-event history available
 * on demand instead of always competing for screen space. Closes on Escape,
 * Close, or a click beside it. Layered like `GlossaryDrawer`, over the
 * table's controls (z-60) and prompts (z-65).
 */
export function HistoryDrawer({ view, log, open, onClose }: { view: PlayerView; log: LogEntry[]; open: boolean; onClose: () => void }) {
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    // Caught on the way down and stopped: the drawer covers the table, so Escape closes it and not a card menu or run result underneath.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[72] bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed inset-y-0 right-0 z-[73] flex w-[360px] flex-col gap-2 border-l border-line bg-panel p-3 shadow-lg"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
          >
            <div className="flex flex-shrink-0 items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">History</span>
              <button type="button" className="focus-ring text-xs text-[#9aa3b8] hover:text-accent" onClick={onClose}>
                Close
              </button>
            </div>
            <div data-testid="history-log" className="min-h-0 flex-1">
              <LogPanel view={view} log={log} />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
