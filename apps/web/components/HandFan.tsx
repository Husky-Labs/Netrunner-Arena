"use client";

import type { InstanceId, PlayerView } from "@netrunner/engine";
import { motion, useReducedMotion } from "framer-motion";
import { CARD_ASPECT, HAND_HOVER_SCALE, HAND_LIFT_GAP, handFanShape } from "../lib/tableLayout";
import { CardView } from "./CardView";

/** How far a card picked for a discard rises out of the resting fan, in px. */
const PICKED_NUDGE = 14;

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
  pickedCardIds,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  tone,
  cardWidth,
  visibleHeight,
  availableWidth,
  raiseSelected = true,
}: {
  view: PlayerView;
  cardIds: readonly InstanceId[];
  selectedCardId: InstanceId | null;
  /** Cards picked for a discard: ringed like the selected card and nudged up, not raised, so the prompt bar above the hand doesn't cover them. */
  pickedCardIds?: ReadonlySet<InstanceId>;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  tone: "corp" | "runner";
  cardWidth: number;
  /** How much of each card shows above the bottom edge while resting. */
  visibleHeight: number;
  availableWidth: number;
  /** Whether a selected card rises fully into view. Off on a compact table, where the rows above the hand would cover it and its menu shows it large anyway; it's nudged up like a picked card instead. */
  raiseSelected?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const count = cardIds.length;
  const mid = (count - 1) / 2;
  const cardHeight = cardWidth * CARD_ASPECT;
  const { overlap, maxRotate } = handFanShape(count, cardWidth, availableWidth);
  const fanWidth = count > 0 ? cardWidth + (count - 1) * overlap : 0;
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
        const isPicked = pickedCardIds?.has(id) ?? false;
        const isSelected = selectedCardId === id;
        const restY = Math.abs(offset) * cardWidth * 0.04;
        return (
          <motion.div
            key={id}
            className="absolute bottom-0"
            style={{ left: i * overlap, zIndex: isSelected ? 40 : i, transformOrigin: "50% 100%" }}
            initial={false}
            animate={{ rotate: isSelected ? 0 : rotate, y: isSelected && raiseSelected ? lift : isPicked || isSelected ? restY - PICKED_NUDGE : restY }}
            whileHover={reduceMotion ? {} : { y: lift, rotate: 0, scale: HAND_HOVER_SCALE, zIndex: 50 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
          >
            <CardView
              card={card}
              size="hand"
              selected={isSelected || isPicked}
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
