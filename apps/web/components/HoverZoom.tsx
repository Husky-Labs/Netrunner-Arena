"use client";

import type { InstanceId, PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * Arena-style card inspection: whatever face-up card is under the pointer
 * (or has keyboard focus) shows large and upright at one edge of the screen.
 * It matters most for sideways ice and the smaller board cards, which are
 * hard to read in place. Purely visual (`pointer-events-none`): acting on a
 * card is still a click, through `ActionMenu`. `edge` is "right" while the
 * run panel is up, since that panel covers the left of the table.
 * `hiddenCardId` is a card already shown large elsewhere (the one whose menu
 * is open), so it isn't shown twice.
 */
export function HoverZoom({ view, edge, hiddenCardId = null }: { view: PlayerView; edge: "left" | "right"; hiddenCardId?: InstanceId | null }) {
  const hoveredCardId = useGameStore((s) => s.hoveredCardId);
  const reduceMotion = useReducedMotion();
  const card = hoveredCardId && hoveredCardId !== hiddenCardId ? view.cards[hoveredCardId] : undefined;
  const shown = card && card.code !== null ? card : null;
  const slide = edge === "left" ? -12 : 12;

  return (
    <div className={`pointer-events-none fixed top-1/2 z-[45] -translate-y-1/2 ${edge === "left" ? "left-3" : "right-3"}`}>
      <AnimatePresence>
        {shown && (
          <motion.div
            key="zoom"
            initial={{ opacity: 0, x: reduceMotion ? 0 : slide }}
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
