"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";

/**
 * The one contextual menu component (spec §10.3) driven entirely by
 * whichever legal actions are "about" the currently-selected card — see
 * lib/actionMatch.ts. Renders nothing (a no-op click) if the selected card
 * has no legal actions right now, so a click never implies an action that
 * doesn't exist.
 */
export function ActionMenu({ view, cardId, actions, onClose }: { view: PlayerView; cardId: InstanceId; actions: Action[]; onClose: () => void }) {
  const card = view.cards[cardId];
  const title = card?.code ? getCard(card.code as CardCode).title : "Selected card";
  const text = card?.code ? getCard(card.code as CardCode).text : "";

  return (
    <div className="fixed inset-x-0 bottom-24 z-20 flex justify-center p-2">
      <div className="flex max-w-xl flex-col gap-2 rounded-lg border border-line bg-panel px-4 py-3 shadow-lg">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-semibold">{title}</span>
          <button type="button" className="focus-ring text-xs text-[#9aa3b8] hover:text-accent" onClick={onClose}>
            Close
          </button>
        </div>
        {text && <CardText text={text} className="max-w-md text-xs text-[#c3c9d6]" />}
        {actions.length === 0 ? (
          <span className="text-xs text-[#7a8296]">No actions available for this card right now.</span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {actions.map((action, i) => (
              <button
                key={i}
                type="button"
                className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-accent"
                onClick={() => {
                  useGameStore.getState().requestAction(action);
                  onClose();
                }}
              >
                {describeAction(view, action)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
