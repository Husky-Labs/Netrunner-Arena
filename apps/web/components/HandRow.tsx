"use client";

import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { HandFan } from "./HandFan";

/**
 * The human's own hand, big and fanned (`HandFan`), with the turn's basic
 * actions — click-credit, click-draw, and whatever else has no card of its
 * own, plus the persistent End Turn control — stacked in a column to its
 * right instead of in a separate panel above the board. Replaces that
 * panel entirely: there's nowhere else these buttons render now.
 */
export function HandRow({
  view,
  cardIds,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  tone,
  basicActions,
  canEndTurn,
  clicksRemaining,
}: {
  view: PlayerView;
  cardIds: readonly InstanceId[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  tone: "corp" | "runner";
  basicActions: Action[];
  canEndTurn: boolean;
  clicksRemaining: number;
}) {
  const showStack = basicActions.length > 0 || canEndTurn;
  const accentBorder = tone === "corp" ? "border-corp-red" : "border-runner-blue";
  const accentBg = tone === "corp" ? "bg-corp-red/10 hover:bg-corp-red/20" : "bg-runner-blue/10 hover:bg-runner-blue/20";
  const accentText = tone === "corp" ? "text-corp-red" : "text-runner-blue";

  return (
    // Centered as a group within the available width instead of flush
    // against the left edge — `sticky right-3` below still keeps the
    // button stack reachable without horizontal scroll on the (common)
    // case where the fan itself is wider than the column.
    <div className="flex justify-center">
      <div className="flex items-center gap-4">
        <HandFan
          view={view}
          cardIds={cardIds}
          selectedCardId={selectedCardId}
          onSelectCard={onSelectCard}
          highlightedCardIds={highlightedCardIds}
          legalCardIds={legalCardIds}
          tone={tone}
        />
        {showStack && (
          <div className="sticky right-3 z-[60] flex flex-shrink-0 flex-col items-center gap-2 self-center rounded border border-line bg-ink/80 p-2 backdrop-blur-sm">
            {/* `sticky right-3` keeps these reachable without horizontal scroll even when the fan is wider than the column — these are functional controls, unlike the cards, which are fine partially off-screen since hovering reveals them. `z-[60]` (above the cards' own max z-index of 50, reached while one is hovered/selected) plus a translucent backdrop keep the stack always readable/clickable rather than occasionally covered by a nearby raised card. */}
            {basicActions.map((action, i) => (
              <button
                key={i}
                type="button"
                className="focus-ring w-full rounded border border-line bg-ink px-3 py-1.5 text-xs hover:border-accent"
                onClick={() => useGameStore.getState().requestAction(action)}
              >
                {describeAction(view, action)}
              </button>
            ))}
            {canEndTurn && (
              <>
                <button
                  type="button"
                  className={`focus-ring rounded-full border-2 px-5 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${accentBorder} ${accentBg} ${accentText}`}
                  onClick={() => useGameStore.getState().endTurn()}
                >
                  End Turn
                </button>
                <span className="text-[10px] text-[#7a8296]">
                  {clicksRemaining} Click{clicksRemaining === 1 ? "" : "s"} Remaining
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
