"use client";

import type { InstanceId, PlayerView } from "@netrunner/engine";
import { motion, useReducedMotion } from "framer-motion";
import { CardView } from "./CardView";

const CARD_WIDTH = 112; // matches CardView's "medium" size (w-28 = 7rem)
const OVERLAP = 56; // how far each card shifts right of the previous one
const MAX_ROTATE = 8; // degrees, outermost cards

/**
 * The human's own grip, overlapping/fanned per the brief ("Hand cards
 * should overlap/fan slightly and enlarge/rise on hover") instead of the
 * plain flex-wrap row `RunnerZones` uses everywhere else. Deliberately only
 * used for the viewer's own hand — the opponent's grip stays a plain
 * card-back row, since fanning face-down cards nobody can act on adds
 * motion without adding information (see `RunnerZones`' `ownHand` prop).
 */
export function HandFan({
  view,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
}: {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
}) {
  const reduceMotion = useReducedMotion();
  const ids = view.runner.grip;
  const count = ids.length;
  const mid = (count - 1) / 2;

  return (
    <div className="relative h-40" style={{ width: count > 0 ? CARD_WIDTH + (count - 1) * OVERLAP : 0 }}>
      {count > 0 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 rounded-full bg-runner-blue/20 blur-2xl"
          aria-hidden
        />
      )}
      {ids.map((id, i) => {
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
            animate={{ rotate, y: Math.abs(offset) * 4 }}
            whileHover={reduceMotion ? {} : { y: -24, scale: 1.15, zIndex: 50 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
          >
            <CardView
              card={card}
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
