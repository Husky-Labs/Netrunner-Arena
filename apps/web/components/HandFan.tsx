"use client";

import type { InstanceId, PlayerView } from "@netrunner/engine";
import { motion, useReducedMotion } from "framer-motion";
import { CARD_ASPECT, HAND_HOVER_SCALE, HAND_LIFT_GAP } from "../lib/tableLayout";
import { CardView } from "./CardView";

const MAX_ROTATE = 8; // degrees, outermost cards of a full hand

/**
 * The human's own hand, Arena-style: an overlapping, gently rotated fan
 * that runs off the bottom edge of the screen, with each card rising fully
 * into view on hover (or while selected). Used for whichever side the human
 * plays; the opponent's hand is a small face-down peek at the top edge
 * (`HandPeek`), since fanning cards nobody can act on adds motion without
 * information.
 *
 * Sizes are numbers from `tableMetrics` rather than CSS alone, because the
 * overlap depends on them: cards spread out to fill `availableWidth` (the
 * space between the avatar and the turn controls) and bunch up as the hand
 * grows.
 */
export function HandFan({
  view,
  cardIds,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  tone,
  cardWidth,
  visibleHeight,
  availableWidth,
}: {
  view: PlayerView;
  cardIds: readonly InstanceId[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  tone: "corp" | "runner";
  cardWidth: number;
  /** How much of each card shows above the bottom edge while resting. */
  visibleHeight: number;
  availableWidth: number;
}) {
  const reduceMotion = useReducedMotion();
  const count = cardIds.length;
  const mid = (count - 1) / 2;
  const cardHeight = cardWidth * CARD_ASPECT;
  const overlap = count > 1 ? Math.max(cardWidth * 0.2, Math.min(cardWidth * 0.62, (availableWidth - cardWidth) / (count - 1))) : 0;
  const fanWidth = count > 0 ? cardWidth + (count - 1) * overlap : 0;
  const maxRotate = Math.min(MAX_ROTATE, count * 1.5);
  const hiddenHeight = Math.max(0, cardHeight - visibleHeight);
  const lift = -(hiddenHeight + HAND_LIFT_GAP);
  const glow = tone === "corp" ? "bg-corp-red/20" : "bg-runner-blue/20";

  return (
    <div data-testid="hand" className="absolute left-1/2 -translate-x-1/2" style={{ width: fanWidth, height: cardHeight, bottom: -hiddenHeight }}>
      {count > 0 && (
        <div className={`pointer-events-none absolute inset-x-0 h-20 rounded-full ${glow} blur-2xl`} style={{ bottom: hiddenHeight - 24 }} aria-hidden />
      )}
      {cardIds.map((id, i) => {
        const card = view.cards[id];
        if (!card) return null;
        const offset = i - mid;
        const rotate = count > 1 ? (offset / mid) * maxRotate : 0;
        const isSelected = selectedCardId === id;
        return (
          <motion.div
            key={id}
            className="absolute bottom-0"
            style={{ left: i * overlap, zIndex: isSelected ? 40 : i, transformOrigin: "50% 100%" }}
            initial={false}
            animate={{ rotate: isSelected ? 0 : rotate, y: isSelected ? lift : Math.abs(offset) * cardWidth * 0.04 }}
            whileHover={reduceMotion ? {} : { y: lift, rotate: 0, scale: HAND_HOVER_SCALE, zIndex: 50 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
          >
            <CardView
              card={card}
              size="hand"
              selected={isSelected}
              highlighted={highlightedCardIds.has(id)}
              legal={legalCardIds.has(id)}
              onClick={() => onSelectCard(isSelected ? null : id)}
            />
          </motion.div>
        );
      })}
    </div>
  );
}
