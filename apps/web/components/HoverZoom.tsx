"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { InstanceId, PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect } from "react";
import { cardKey } from "../lib/cardKey";
import { breakerStrength } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardKeyPanel } from "./CardKeyPanel";
import { CardView } from "./CardView";

/**
 * Arena-style card inspection: whatever face-up card is under the pointer
 * (or has keyboard focus) shows large and upright at one edge of the screen,
 * with its key (`CardKeyPanel`) on the side toward the table. It matters most
 * for sideways ice and the smaller board cards, which are hard to read in
 * place. Purely visual (`pointer-events-none`): acting on a card is still a
 * click, through `ActionMenu`. `edge` is "right" while the run panel is up,
 * since that panel covers the left of the table. `hiddenCardId` is a card
 * already shown large elsewhere (the one whose menu is open), so it isn't
 * shown twice. The key can be turned off (`showCardKey`: the ⚙ menu, or K),
 * which leaves the card on its own.
 *
 * While a card is shown, ? opens the glossary at its type, unless something
 * focused has already used the key (a tip's own ?) or it's typed into a field.
 */
export function HoverZoom({ view, edge, hiddenCardId = null }: { view: PlayerView; edge: "left" | "right"; hiddenCardId?: InstanceId | null }) {
  const hoveredCardId = useGameStore((s) => s.hoveredCardId);
  const showCardKey = useGameStore((s) => s.showCardKey);
  const reduceMotion = useReducedMotion();
  const card = hoveredCardId && hoveredCardId !== hiddenCardId ? view.cards[hoveredCardId] : undefined;
  const shown = card && card.code !== null ? card : null;
  const key = shown ? cardKey(getCard(shown.code as CardCode), breakerStrength(view, shown.id)) : null;
  const typeEntryId = key?.typeEntryId ?? null;
  const slide = edge === "left" ? -12 : 12;

  useEffect(() => {
    if (!typeEntryId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]")) return;
      const store = useGameStore.getState();
      if (store.glossary.open) return;
      event.preventDefault();
      store.openGlossary(typeEntryId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [typeEntryId]);

  return (
    <div className={`pointer-events-none fixed top-1/2 z-[45] -translate-y-1/2 ${edge === "left" ? "left-3" : "right-3"}`}>
      <AnimatePresence>
        {shown && key && (
          <motion.div
            key="zoom"
            initial={{ opacity: 0, x: reduceMotion ? 0 : slide }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.12 }}
            className={`flex items-center gap-2 ${edge === "left" ? "flex-row" : "flex-row-reverse"}`}
          >
            <div className="flex-shrink-0 rounded-lg shadow-[0_12px_40px_rgba(0,0,0,0.75)]">
              <CardView key={shown.id} card={shown} size="zoom" zoomable={false} />
            </div>
            {showCardKey && <CardKeyPanel cardKey={key} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
