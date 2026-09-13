"use client";

import type { PlayerView, Side } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

const REVEAL_MS = 1500;

/**
 * When the AI plays, installs face up, rezzes, scores or uses a card, that
 * card appears large in the middle of the table for a moment before
 * settling back to its place on the board — like Arena showing the card an
 * opponent casts. The store decides what counts (`aiReveal`, set per
 * revealed AI step); this component only times the display. Text-only moves
 * (a credit, a draw) still arrive as toasts.
 */
export function AiReveal({ view, opponentSide }: { view: PlayerView; opponentSide: Side }) {
  const reveal = useGameStore((s) => s.aiReveal);
  // A run outcome takes the middle of the table while it's up.
  const runResultShowing = useGameStore((s) => s.runBeats.length > 0);
  const reduceMotion = useReducedMotion();
  const [shownSeq, setShownSeq] = useState<number | null>(null);

  useEffect(() => {
    if (!reveal) {
      setShownSeq(null);
      return;
    }
    setShownSeq(reveal.seq);
    const timer = setTimeout(() => setShownSeq((seq) => (seq === reveal.seq ? null : seq)), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [reveal]);

  // Not during a run: the run panel already shows the ice the AI rezzes, and
  // a big card in the middle would cover the rig just as the Runner decides.
  const card = reveal && shownSeq === reveal.seq && !runResultShowing && view.run === null ? view.cards[reveal.cardId] : undefined;

  return (
    <div className="pointer-events-none fixed inset-0 z-[35] flex items-center justify-center">
      <AnimatePresence>
        {reveal && card?.code && (
          <motion.div
            key={reveal.seq}
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.8, y: reduceMotion ? 0 : 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.95 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
            className="absolute flex flex-col items-center gap-2"
          >
            <div className="rounded-lg shadow-[0_16px_50px_rgba(0,0,0,0.8)]">
              <CardView card={card} size="stage" zoomable={false} />
            </div>
            <span className="rounded-full border border-line bg-panel/95 px-3 py-1 text-xs text-[#e7e9ee]">
              <span className={`font-semibold ${opponentSide === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
                {opponentSide === "corp" ? "Corp" : "Runner"}
              </span>{" "}
              · {reveal.label}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
