"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { useGameStore } from "../lib/store";

const BANNER_EXIT_MS = 300;

/**
 * "Corp's turn" across the table as the AI's turn begins, so the change of
 * turn is seen before its first move plays out. The store puts it up and
 * holds the AI's first move for it (`turnBanner`); this times the display.
 */
export function TurnBanner() {
  const banner = useGameStore((s) => s.turnBanner);
  const reduceMotion = useReducedMotion();
  const [shownSeq, setShownSeq] = useState<number | null>(null);

  useEffect(() => {
    if (!banner) {
      setShownSeq(null);
      return;
    }
    setShownSeq(banner.seq);
    // Gone, fade included, before the first move's caption comes up in the same place.
    const timer = setTimeout(() => setShownSeq((seq) => (seq === banner.seq ? null : seq)), Math.max(0, banner.holdMs - BANNER_EXIT_MS));
    return () => clearTimeout(timer);
  }, [banner]);

  const showing = banner !== null && shownSeq === banner.seq;

  return (
    <div className="pointer-events-none fixed inset-0 z-turn-banner flex items-center justify-center">
      <AnimatePresence>
        {showing && (
          <motion.div
            key={banner.seq}
            initial={{ opacity: 0, scaleX: reduceMotion ? 1 : 0.6 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
            className={`w-full border-y-2 bg-ink/85 py-4 text-center backdrop-blur-sm ${banner.side === "corp" ? "border-corp-red" : "border-runner-blue"}`}
          >
            <span className={`text-2xl font-bold uppercase tracking-[0.3em] ${banner.side === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
              {banner.side === "corp" ? "Corp's turn" : "Runner's turn"}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
