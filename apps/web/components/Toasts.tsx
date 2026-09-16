"use client";

import type { PlayerView, Side } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { describeEvent } from "../lib/labels";
import type { LogEntry } from "../lib/store";
import { toastPlacement } from "../lib/toastPlacement";

const TOAST_DURATION_MS = 4000;

interface Toast {
  id: number;
  text: string;
}

let nextToastId = 0;

/**
 * Stacking, auto-dismissing notifications for the opponent's actions —
 * replaces the "Recent" log list that used to sit permanently in the right
 * column (the full history is still available via the History button/
 * drawer). Only entries the opponent actually performed produce a toast;
 * your own actions are already visible from the click that caused them.
 *
 * Attribution reads the individual `GameEvent`'s own `side` field when it
 * has one — same field `describeEvent` uses for the "— Corp"/"— Runner"
 * text — falling back to the `LogEntry`'s own `side` otherwise. The two
 * are NOT the same thing and mixing them up produces exactly the wrong
 * toasts: `LogEntry.side` is `decidingSide` at the moment a whole batch of
 * events was committed, not who performed any one event in that batch. The
 * "End Turn" macro (`store.ts`'s `endTurn`) exploits that gap — it applies
 * several of the human's own `click-credit` actions in one batch, and if
 * the last of them ends the turn, `LogEntry.side` for the *entire batch*
 * becomes the opponent's side even though the human performed all of it.
 * Per-event `side` (present on `click-credit` and most other events) isn't
 * fooled by batching, since it's attached at the point that specific event
 * was produced.
 *
 * A ref tracks how much of `log` has already been seen so a loaded game's
 * existing history doesn't dump a pile of toasts on mount — only entries
 * appended after that count.
 */
function actorSide(entry: LogEntry): Side {
  // A `trashed` event's `side` is whose card it was; `by` is who did it.
  if (typeof entry.event.by === "string") return entry.event.by as Side;
  return typeof entry.event.side === "string" ? (entry.event.side as Side) : entry.side;
}
export function Toasts({ view, log, humanSide }: { view: PlayerView; log: LogEntry[]; humanSide: Side }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seenCountRef = useRef(log.length);
  // Outstanding dismiss timers, keyed by toast id. A new log entry re-runs
  // the effect below on every AI step (paced ~700ms apart, well inside the
  // 4s toast lifetime) — if each run's own useEffect cleanup cleared its
  // timers, React would cancel a still-pending EARLIER toast's timer every
  // time a later one was scheduled, and toasts would pile up forever
  // instead of expiring. Tracking timers here, cleared only on unmount,
  // keeps each toast's dismissal independent of how often the effect reruns.
  const timersRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const reduceMotion = useReducedMotion();
  const placement = toastPlacement(view.run !== null);

  useEffect(() => {
    const newEntries = log.slice(seenCountRef.current);
    seenCountRef.current = log.length;
    const opponentEntries = newEntries.filter((entry) => actorSide(entry) !== humanSide);
    if (opponentEntries.length === 0) return;

    const added = opponentEntries.flatMap((entry) => {
      const text = describeEvent(view, entry.event);
      return text === null ? [] : [{ id: nextToastId++, text }];
    });
    if (added.length === 0) return;
    setToasts((prev) => [...prev, ...added]);

    for (const toast of added) {
      const timer = setTimeout(() => {
        timersRef.current.delete(toast.id);
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, TOAST_DURATION_MS);
      timersRef.current.set(toast.id, timer);
    }
  }, [log, humanSide, view]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    // Right side of the table, just below the midline, over the column the
    // own half keeps clear for the piles and turn controls — never over the
    // opponent's half, where the attacked server sits during a run. A run
    // scene puts its own panel exactly there, so toasts move aside for it
    // (`toastPlacement`). A polite live region, so a screen reader reads out
    // each toast as it arrives, after whatever it's saying.
    <div role="log" aria-live="polite" aria-label="Opponent's actions" className={`pointer-events-none fixed z-40 flex w-60 flex-col gap-2 pt-3 ${placement.className}`}>
      <AnimatePresence>
        {/* Only the newest few (`toastPlacement`): a busy AI turn produces a
            burst of events, and an unbounded stack grows over the piles and
            turn controls, or into the run scene's tunnel. */}
        {toasts.slice(-placement.maxVisible).map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, x: reduceMotion ? 0 : placement.slideFrom }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            className="rounded border border-line bg-panel/95 p-2 text-xs text-[#c3c9d6] shadow-lg backdrop-blur-sm"
          >
            {toast.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
