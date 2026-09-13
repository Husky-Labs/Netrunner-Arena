"use client";

import { getCard, type CardCode, type CardDef } from "@netrunner/data";
import { installCost, type Action, type GameState, type InstanceId, type PlayerView } from "@netrunner/engine";
import { useEffect, useId, useRef, useState } from "react";
import { cardActionLabel, describeAction, installChoiceLabel, installMenuDetail, priceLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";
import { BigButton, ChoiceButton } from "./ControlButtons";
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

/** A card elsewhere on the table that `action` lands on — marked there while its button is hovered, since a label like "unrezzed ice (HQ, 2nd from outside)" is slow to map onto the table. */
function actionTarget(action: Action): InstanceId | null {
  return action.type === "click-install" ? (action.hostTarget ?? null) : null;
}

/**
 * What an install or play will charge, for the end of its button. Installs
 * are priced by the engine, since a Corp card's install cost (free, or the
 * ice tax) isn't its printed cost and Runner discounts apply. Only ever
 * asked about the human's own cards, so reading the full state reveals
 * nothing hidden.
 */
function creditCost(state: GameState | null, action: Action): number | null {
  if (!state) return null;
  if (action.type === "click-install") {
    const card = state.cards[action.cardId];
    return card ? installCost(state, card.code, action.destination) : null;
  }
  if (action.type === "play") {
    const card = state.cards[action.cardId];
    const def = card ? getCard(card.code) : null;
    return def && "cost" in def ? (def.cost ?? 0) : null;
  }
  return null;
}

/** From this many places to install (ice from HQ always has four), one Install button opens a list of them instead of a button per place. */
const INSTALL_LIST_MIN = 3;

/**
 * The one contextual menu component (spec §10.3), doubling as the "hover/
 * focus shows a large zoom panel" requirement (spec §10.2) since a click is
 * how this app selects a card in the first place. Driven entirely by
 * whichever legal actions are "about" the currently-selected card — see
 * lib/actionMatch.ts. Shows the full card image plus its type/subtype/stat
 * line so it's never ambiguous what kind of card is selected, even before
 * reading the text. The actions sit in a footer that never scrolls: the
 * header, image and text scroll above it. One action is a big button. An
 * install with several places to go is one big Install button whose list of
 * places opens upward over the card; picking one installs it, and Escape or
 * an outside click closes the list. It opens up, not down: below the menu
 * the hand fan (stacked above this overlay) covers it in a short window, and
 * over the table it would hide the ice a Trojan's place highlights. Any
 * other set of actions is a column of equal, smaller buttons.
 *
 * Rendered by `page.tsx` as a `fixed`, top-anchored overlay with a dim
 * (but click-through, via `pointer-events-none`) backdrop — not inline in
 * the board's normal flow, and not confined to the shared middle gap
 * between the two zones. Both of those were tried first and abandoned:
 * normal-flow placement shifted the rest of the board every time a card
 * was selected/deselected; confining it to the middle gap meant capping
 * its height tightly enough to never reach the hand fan below, which
 * either hid the action buttons behind an awkward internal scroll or, cut
 * less aggressively, still let a selected hand card's own popup overlap
 * that same card sitting in the hand right underneath it — reading as a
 * rendering glitch, not a deliberate overlay. Vertically centering (the
 * next thing tried) still wasn't safe: the hand row lives at the bottom
 * of the screen, and a raised/selected card there can climb high enough
 * for a centered popup's own bottom edge to reach it. Pinning to the top
 * of the viewport plus a conservative `max-h` guarantees the popup never
 * grows tall enough to reach the hand, regardless of viewport size or how
 * high a selected card rises.
 */
export function ActionMenu({
  view,
  cardId,
  actions,
  noActionsReason,
  onClose,
}: {
  view: PlayerView;
  cardId: InstanceId;
  actions: Action[];
  /** Why `actions` is empty, in plain language (e.g. "Only 1 of 4 required credits available.") — from `explainCardUnavailable`, computed by `page.tsx` since it needs full `GameState`, not the `PlayerView` this component otherwise sticks to. Null when there's nothing more specific to say than the generic message below. */
  noActionsReason: string | null;
  onClose: () => void;
}) {
  const card = view.cards[cardId];
  const def = card?.code ? getCard(card.code as CardCode) : null;
  const setTargetPreview = useGameStore((s) => s.setTargetPreview);
  const gameState = useGameStore((s) => s.gameState);
  // Which card's install list is open, so selecting another card never finds it already open.
  const [listOpenFor, setListOpenFor] = useState<InstanceId | null>(null);
  const listOpen = listOpenFor === cardId;
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const focusFirstPlace = useRef(false);
  // A hovered button's mouseleave never fires when the menu closes under the pointer (another card clicked, a prompt opening).
  useEffect(() => () => setTargetPreview(null), [cardId, setTargetPreview]);

  useEffect(() => {
    if (!listOpen) return;
    if (focusFirstPlace.current) listRef.current?.querySelector("button")?.focus();
    focusFirstPlace.current = false;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setListOpenFor(null);
      setTargetPreview(null);
      // The footer's own button, not the first place in the list inside it.
      triggerRef.current?.querySelector<HTMLButtonElement>(":scope > button")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listOpen, setTargetPreview]);

  const closeList = () => {
    setListOpenFor(null);
    setTargetPreview(null);
  };

  const previewHandlers = (target: InstanceId | null) =>
    target
      ? {
          onMouseEnter: () => setTargetPreview(target),
          onMouseLeave: () => setTargetPreview(null),
          onFocus: () => setTargetPreview(target),
          onBlur: () => setTargetPreview(null),
        }
      : {};

  const items = actions.map((action) => {
    const credits = creditCost(gameState, action);
    const { title, detail } = cardActionLabel(view, action, credits);
    return {
      action,
      credits,
      button: {
        title,
        detail,
        ariaLabel: `${describeAction(view, action)}${credits === null ? "" : ` · ${priceLabel(credits)}`}`,
        onClick: () => {
          setTargetPreview(null);
          useGameStore.getState().requestAction(action);
          onClose();
        },
        ...previewHandlers(actionTarget(action)),
      },
    };
  });
  const installList = items.length >= INSTALL_LIST_MIN && actions.every((action) => action.type === "click-install");

  return (
    <div className="mx-auto flex max-h-[52vh] w-full max-w-sm flex-col rounded-lg border border-accent/60 bg-panel shadow-lg">
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col">
            <span className="text-sm font-semibold">{def?.title ?? "Selected card"}</span>
            {def && <span className="text-xs uppercase tracking-wide text-accent">{statLine(def)}</span>}
          </div>
          <button type="button" className="focus-ring flex-shrink-0 text-xs text-[#9aa3b8] hover:text-accent" onClick={onClose}>
            Close
          </button>
        </div>
        {card && <CardView card={card} size="large" zoomable={false} className="self-center" />}
        {def?.text && <CardText text={def.text} className="text-xs text-[#c3c9d6]" />}
      </div>
      {items.length === 0 ? (
        <div className="flex flex-shrink-0 flex-col gap-0.5 border-t border-line p-3">
          <span className="text-xs text-[#7a8296]">No actions available for this card right now.</span>
          {noActionsReason && <span className="text-xs text-red-400">{noActionsReason}</span>}
        </div>
      ) : installList ? (
        <div ref={triggerRef} className="relative flex-shrink-0 border-t border-line p-3">
          {listOpen && (
            <>
              <div className="fixed inset-0" aria-hidden onClick={closeList} />
              {/* Over the card, rising from the button. Capped to the room above the footer in a menu at its full 52vh. */}
              <div
                id={listId}
                ref={listRef}
                className="absolute inset-x-3 bottom-full z-20 mb-1 flex max-h-[calc(52vh_-_5.5rem)] flex-col gap-0.5 overflow-y-auto rounded-lg border border-accent/60 bg-panel p-1 shadow-lg"
              >
                {items.map(({ action, credits, button }, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={button.ariaLabel}
                    className="focus-ring flex w-full flex-shrink-0 items-baseline justify-between gap-3 rounded px-3 py-1.5 text-left text-sm text-[#e7e9ee] hover:bg-accent/15 hover:text-accent"
                    onClick={button.onClick}
                    {...previewHandlers(actionTarget(action))}
                  >
                    <span>{action.type === "click-install" ? installChoiceLabel(view, action) : button.title}</span>
                    {credits !== null && <span className="flex-shrink-0 text-xs text-[#9aa3b8]">{priceLabel(credits)}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
          <BigButton
            tone="accent"
            className="w-full"
            title="Install ▴"
            detail={installMenuDetail(items.map((item) => item.credits))}
            ariaLabel={`Install ${def?.title ?? "this card"}: choose where`}
            aria-expanded={listOpen}
            aria-controls={listId}
            onClick={(event) => {
              if (listOpen) return closeList();
              // A click with no pointer behind it came from the keyboard: start on the first place.
              focusFirstPlace.current = event.detail === 0;
              setListOpenFor(cardId);
            }}
          />
        </div>
      ) : items.length === 1 ? (
        <div className="flex-shrink-0 border-t border-line p-3">
          <BigButton tone="accent" className="w-full" {...items[0]!.button} />
        </div>
      ) : (
        // Scrolls only once the buttons alone would fill the menu, leaving some of the card above them.
        <div className="flex max-h-[40vh] flex-shrink-0 flex-col gap-1.5 overflow-y-auto border-t border-line p-3">
          {items.map((item, i) => (
            <ChoiceButton key={i} {...item.button} />
          ))}
        </div>
      )}
    </div>
  );
}
