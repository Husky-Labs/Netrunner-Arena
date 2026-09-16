"use client";

import type { PlayerView, Side } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * Each of the AI's moves, captioned in the middle of the table for as long as
 * it holds the screen ("Corp · Install a card in Remote 1 · 2 clicks left").
 * When the move plays, installs face up, rezzes or uses a card, that card
 * appears large above the caption — like Arena showing the card an opponent
 * casts. A score gets `ScoreMoment` instead. The store decides what each move
 * shows and for how long (`aiReveal`); this component only times the display.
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
    const timer = setTimeout(() => setShownSeq((seq) => (seq === reveal.seq ? null : seq)), reveal.holdMs);
    return () => clearTimeout(timer);
  }, [reveal]);

  // Not during a run: the run scene already shows what the AI does there, and
  // a caption in the middle would cover the ice just as the Runner decides.
  const showing = reveal !== null && shownSeq === reveal.seq && !runResultShowing && view.run === null;
  const card = showing && reveal.cardId !== null ? view.cards[reveal.cardId] : undefined;

  return (
    <div className="pointer-events-none fixed inset-0 z-[35] flex items-center justify-center">
      <AnimatePresence>
        {showing && (
          <motion.div
            key={reveal.seq}
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.8, y: reduceMotion ? 0 : 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.95 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: "easeOut" }}
            className="absolute flex flex-col items-center gap-2"
          >
            {card?.code && (
              <div className="rounded-lg shadow-[0_16px_50px_rgba(0,0,0,0.8)]">
                <CardView card={card} size="stage" zoomable={false} />
              </div>
            )}
            <span className="rounded-full border border-line bg-panel/95 px-4 py-1.5 text-sm text-[#e7e9ee] shadow-lg">
              <span className={`font-semibold ${opponentSide === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
                {opponentSide === "corp" ? "Corp" : "Runner"}
              </span>{" "}
              · {reveal.label}
              {reveal.detail && <span className="text-[#9aa3b8]"> · {reveal.detail}</span>}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
