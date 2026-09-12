"use client";

import type { PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * Arena-style card inspection: whatever face-up card is under the pointer
 * (or has keyboard focus) shows large and upright on the left edge of the
 * screen. It matters most for sideways ice and the smaller board cards,
 * which are hard to read in place. Purely visual (`pointer-events-none`):
 * acting on a card is still a click, through `ActionMenu`.
 */
export function HoverZoom({ view }: { view: PlayerView }) {
  const hoveredCardId = useGameStore((s) => s.hoveredCardId);
  const reduceMotion = useReducedMotion();
  const card = hoveredCardId ? view.cards[hoveredCardId] : undefined;
  const shown = card && card.code !== null ? card : null;

  return (
    <div className="pointer-events-none fixed left-3 top-1/2 z-[45] -translate-y-1/2">
      <AnimatePresence>
        {shown && (
          <motion.div
            key="zoom"
            initial={{ opacity: 0, x: reduceMotion ? 0 : -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.12 }}
            className="rounded-lg shadow-[0_12px_40px_rgba(0,0,0,0.75)]"
          >
            <CardView key={shown.id} card={shown} size="zoom" zoomable={false} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
