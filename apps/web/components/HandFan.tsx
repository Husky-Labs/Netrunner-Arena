"use client";

import type { InstanceId, PlayerView } from "@netrunner/engine";
import { motion, useReducedMotion } from "framer-motion";
import { CardView } from "./CardView";

const CARD_WIDTH = 192; // matches CardView's "large" size (w-48 = 12rem)
const OVERLAP = 100; // how far each card shifts right of the previous one
const MAX_ROTATE = 8; // degrees, outermost cards

/**
 * A hand of cards, overlapping/fanned and enlarged on hover, per the brief
 * ("Hand cards should overlap/fan slightly and enlarge/rise on hover") —
 * used for whichever side's hand belongs to the human viewer (the Runner's
 * grip or the Corp's HQ). The opponent's hand stays a plain, smaller
 * card-back row (`RunnerZones`/`CorpHand`'s non-fanned path) — fanning
 * face-down cards nobody can act on adds motion without adding
 * information.
 */
export function HandFan({
  view,
  cardIds,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  tone,
}: {
  view: PlayerView;
  cardIds: readonly InstanceId[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  tone: "corp" | "runner";
}) {
  const reduceMotion = useReducedMotion();
  const count = cardIds.length;
  const mid = (count - 1) / 2;
  const glow = tone === "corp" ? "bg-corp-red/20" : "bg-runner-blue/20";

  return (
    <div className="relative h-64" style={{ width: count > 0 ? CARD_WIDTH + (count - 1) * OVERLAP : 0 }}>
      {count > 0 && <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-20 rounded-full ${glow} blur-2xl`} aria-hidden />}
      {cardIds.map((id, i) => {
        const card = view.cards[id];
        if (!card) return null;
        const offset = i - mid;
        const rotate = count > 1 ? (offset / mid) * MAX_ROTATE : 0;
        return (
          <motion.div
            key={id}
            className="absolute bottom-0"
            style={{ left: i * OVERLAP, zIndex: selectedCardId === id ? 40 : i }}
            initial={false}
            animate={{ rotate, y: Math.abs(offset) * 6 }}
            whileHover={reduceMotion ? {} : { y: -48, scale: 1.1, zIndex: 50 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
          >
            <CardView
              card={card}
              size="large"
              selected={selectedCardId === id}
              highlighted={highlightedCardIds.has(id)}
              legal={legalCardIds.has(id)}
              onClick={() => onSelectCard(selectedCardId === id ? null : id)}
            />
          </motion.div>
        );
      })}
    </div>
  );
}
