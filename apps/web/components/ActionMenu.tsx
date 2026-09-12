"use client";

import { getCard, type CardCode, type CardDef } from "@netrunner/data";
import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";
import { CardView } from "./CardView";

/** "ICE - Barrier - Sentry", "Program - Icebreaker - Decoder", plus cost/strength/etc — the line that answers "what even is this card?" at a glance. */
function statLine(def: CardDef): string {
  const kind = [def.typeCode, ...def.subtypes].join(" - ");
  const stats: string[] = [];
  if ("cost" in def && def.cost !== null) stats.push(`${def.cost}c`);
  if ("strength" in def && def.strength !== null) stats.push(`Str ${def.strength}`);
  if ("memoryCost" in def && def.memoryCost !== null) stats.push(`MU ${def.memoryCost}`);
  if ("trashCost" in def && def.trashCost !== null) stats.push(`Trash ${def.trashCost}`);
  if ("advancementCost" in def) stats.push(`Adv ${def.advancementCost}`);
  if ("agendaPoints" in def) stats.push(`${def.agendaPoints} AP`);
  return stats.length > 0 ? `${kind} — ${stats.join(", ")}` : kind;
}

/**
 * The one contextual menu component (spec §10.3), doubling as the "hover/
 * focus shows a large zoom panel" requirement (spec §10.2) since a click is
 * how this app selects a card in the first place. Driven entirely by
 * whichever legal actions are "about" the currently-selected card — see
 * lib/actionMatch.ts. Shows the full card image plus its type/subtype/stat
 * line so it's never ambiguous what kind of card is selected, even before
 * reading the text.
 *
 * Renders inline in the log column rather than as a screen-fixed overlay —
 * a fixed overlay, anchored to any single screen position (an edge, dead
 * center, wherever), risks sitting on top of some row of cards depending on
 * scroll position and how much is on the board, which makes that row
 * unclickable underneath it. Docking this in a column that never holds
 * cards means clicking a different card always reaches that card and
 * switches straight to its menu, never blocked by this one.
 */
export function ActionMenu({ view, cardId, actions, onClose }: { view: PlayerView; cardId: InstanceId; actions: Action[]; onClose: () => void }) {
  const card = view.cards[cardId];
  const def = card?.code ? getCard(card.code as CardCode) : null;

  return (
    <div className="flex max-h-full flex-col gap-2 overflow-y-auto rounded-lg border border-accent/60 bg-panel p-3 shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-sm font-semibold">{def?.title ?? "Selected card"}</span>
          {def && <span className="text-xs uppercase tracking-wide text-accent">{statLine(def)}</span>}
        </div>
        <button type="button" className="focus-ring flex-shrink-0 text-xs text-[#9aa3b8] hover:text-accent" onClick={onClose}>
          Close
        </button>
      </div>
      {card && <CardView card={card} size="large" className="self-center" />}
      {def?.text && <CardText text={def.text} className="text-xs text-[#c3c9d6]" />}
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
  );
}
