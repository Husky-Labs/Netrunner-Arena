"use client";

import { getCard, type CardCode, type CardDef } from "@netrunner/data";
import { installCost, type Action, type GameState, type InstanceId, type PlayerView } from "@netrunner/engine";
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { actionTip } from "../lib/controlTips";
import { cardActionLabel, describeAction, installChoiceLabel, installMenuDetail, installTrashes, priceLabel } from "../lib/labels";
import { armMenu, isStrayMenuClick, type MenuArming } from "../lib/menuArming";
import { useGameStore } from "../lib/store";
import { BigButton, ChoiceButton } from "./ControlButtons";
import { CardView } from "./CardView";
import { WithTip, joinFocusHandlers } from "./Tip";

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

/** A thin, dark scrollbar for the rare list too long for the menu. */
const THIN_SCROLLBAR = "[scrollbar-color:#2a3240_transparent] [scrollbar-width:thin]";

/**
 * The one contextual menu component (spec §10.3), doubling as the "hover/
 * focus shows a large zoom panel" requirement (spec §10.2) since a click is
 * how this app selects a card in the first place. Driven entirely by
 * whichever legal actions are "about" the currently-selected card — see
 * lib/actionMatch.ts. Shows the full card image plus its type/subtype/stat
 * line so it's never ambiguous what kind of card is selected, even before
 * reading the text. Nothing in the menu scrolls: the image shrinks to the
 * height left between the header and the actions, and the text printed on
 * it is the card's text (`CardView` draws a text card if the image fails).
 * The actions sit in a footer under the card. One action is a big button. An
 * install with several places to go is one big Install button whose list of
 * places opens just above it, over the card, which stays in view but dimmed;
 * picking one installs it, and Escape or a click anywhere else closes the
 * list; with the list closed, Escape closes the menu. It stays inside the
 * menu: below it, the hand fan (stacked above this overlay) covers it in a
 * short window, and over the table it would hide the ice a Trojan's place
 * highlights. Any other set of actions is a column of equal, smaller buttons.
 * Buttons that take a game action ignore the pointer for a moment after it
 * opens (see lib/menuArming.ts): a card's menu can open with one right under
 * the pointer, and the second click of a double-click would press it.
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
 * of the viewport with a `max-h` of `--menu-max-h` (`tableMetrics`), which
 * stops just above the highest a selected or hovered hand card rises, keeps
 * the popup clear of the hand at any viewport size while giving the card as
 * much height as that leaves.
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
  /** Why `actions` is empty, in plain language (e.g. "Costs 4c and you have 1c.") — from `explainCardUnavailable`, computed by `page.tsx` since it needs full `GameState`, not the `PlayerView` this component otherwise sticks to. Null when there's nothing more specific to say than the generic message below. */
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

  // Re-armed whenever the menu opens or switches to another card, before the browser can deliver another click.
  const arming = useRef<MenuArming>(armMenu(Infinity));
  useLayoutEffect(() => {
    arming.current = armMenu(performance.now());
  }, [cardId]);
  /**
   * Wraps the buttons that take a game action (each action, each place in the Install list), so the rest of the
   * double-click that opened the menu can't press one. Buttons that only open or close part of the menu (Close,
   * Install ▴) act at once: a stray click on them is harmless, and ignoring a deliberate one feels broken.
   */
  const guardAction =
    (handler: (event: MouseEvent<HTMLButtonElement>) => void) =>
    (event: MouseEvent<HTMLButtonElement>) => {
      if (isStrayMenuClick(arming.current, event.detail, performance.now())) return;
      handler(event);
    };

  useEffect(() => {
    if (!listOpen) return;
    if (focusFirstPlace.current) listRef.current?.querySelector("button")?.focus();
    focusFirstPlace.current = false;
  }, [listOpen]);

  // Escape closes one layer: the Install list when it's open, otherwise the menu, handing focus back to the card
  // that opened it. Heard at `document` and stopped there, so a run result underneath (listening on `window`)
  // waits for the next Escape, while an overlay that catches Escape on its way down (the History drawer) goes first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      if (listOpen) {
        setListOpenFor(null);
        setTargetPreview(null);
        // The footer's own button, not the first place in the list.
        triggerRef.current?.querySelector<HTMLButtonElement>(":scope > button")?.focus();
        return;
      }
      onClose();
      document.querySelector<HTMLElement>(`button[data-card-id="${CSS.escape(cardId)}"]`)?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [listOpen, cardId, onClose, setTargetPreview]);

  const closeList = () => {
    setListOpenFor(null);
    setTargetPreview(null);
  };

  /**
   * A card elsewhere on the table that `action` lands on (a Trojan's host ice) or trashes (the asset an agenda
   * replaces) — marked there while its button is hovered, since a label like "unrezzed ice (HQ, 2nd from
   * outside)" is slow to map onto the table.
   */
  const actionTarget = (action: Action): { id: InstanceId; trashes: boolean } | null => {
    if (action.type !== "click-install") return null;
    if (action.hostTarget) return { id: action.hostTarget, trashes: false };
    const trashed = installTrashes(view, action);
    return trashed ? { id: trashed, trashes: true } : null;
  };

  const previewHandlers = (target: { id: InstanceId; trashes: boolean } | null) =>
    target
      ? {
          onMouseEnter: () => setTargetPreview(target.id, target.trashes),
          onMouseLeave: () => setTargetPreview(null),
          onFocus: () => setTargetPreview(target.id, target.trashes),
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
        onClick: guardAction(() => {
          setTargetPreview(null);
          useGameStore.getState().requestAction(action);
          onClose();
        }),
        ...previewHandlers(actionTarget(action)),
      },
    };
  });
  const installList = items.length >= INSTALL_LIST_MIN && actions.every((action) => action.type === "click-install");

  return (
    // A set width: the card is sized from the height left, so it gives the menu no width of its own.
    <div data-card-menu className="mx-auto flex max-h-[var(--menu-max-h,52vh)] w-[min(24rem,calc(100vw_-_2rem))] flex-col rounded-lg border border-accent/60 bg-panel shadow-lg">
      <div className="relative flex min-h-0 flex-col">
        <div className="flex flex-shrink-0 items-start justify-between gap-2 p-3 pb-2">
          <div className="flex flex-col">
            <span className="text-sm font-semibold">{def?.title ?? "Selected card"}</span>
            {def && <span className="text-xs uppercase tracking-wide text-accent">{statLine(def)}</span>}
          </div>
          <button type="button" className="focus-ring flex-shrink-0 text-xs text-[#9aa3b8] hover:text-accent" onClick={onClose}>
            Close
          </button>
        </div>
        {/* As tall as a card the menu's full width, plus padding, and the one part that shrinks when the menu reaches its cap; the card fits the height left. */}
        <div className="flex min-h-0 basis-[32rem] justify-center px-3 pb-3 [container-type:size]">
          {card && <CardView card={card} size="menu" zoomable={false} />}
        </div>
        {installList && listOpen && (
          // Dims the header and card rather than hiding them, with the places at the bottom, next to the Install
          // button. The dim lets clicks through to the backdrop behind it, so clicking it closes the list.
          <div id={listId} ref={listRef} className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-end rounded-t-lg bg-ink/75 p-3">
            <div className="pointer-events-auto flex min-h-0 flex-col gap-2">
              <span className="flex-shrink-0 text-sm font-semibold [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">Install {def?.title ?? "this card"} where?</span>
              {/* Two columns, so a late-game ice's long list of places still fits a short window without scrolling. */}
              <div className={`grid min-h-0 grid-cols-2 gap-1 overflow-y-auto ${THIN_SCROLLBAR}`}>
                {items.map(({ action, credits, button }, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={button.ariaLabel}
                    // A place that trashes a card already there is a warning, not one more place.
                    className={`focus-ring flex items-baseline justify-between gap-2 rounded-md border bg-panel px-2.5 py-1 text-left text-sm shadow-md transition-colors ${
                      actionTarget(action)?.trashes
                        ? "border-corp-red/60 text-corp-red hover:border-corp-red hover:bg-corp-red/15"
                        : "border-accent/50 text-[#e7e9ee] hover:border-accent hover:bg-[#322e25] hover:text-accent"
                    }`}
                    onClick={button.onClick}
                    {...previewHandlers(actionTarget(action))}
                  >
                    <span>{action.type === "click-install" ? installChoiceLabel(view, action) : button.title}</span>
                    {credits !== null && <span className="flex-shrink-0 text-xs text-[#9aa3b8]">{priceLabel(credits)}</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      {items.length === 0 ? (
        <div className="flex flex-shrink-0 flex-col gap-0.5 border-t border-line p-3">
          <span className="text-xs text-[#7a8296]">No actions available for this card right now.</span>
          {noActionsReason && <span className="text-xs text-red-400">{noActionsReason}</span>}
        </div>
      ) : installList ? (
        <div ref={triggerRef} className="flex-shrink-0 border-t border-line p-3">
          {listOpen && <div className="fixed inset-0" aria-hidden onClick={closeList} />}
          {/* Tips go to the right of the menu, clear of the card and the other actions. */}
          <WithTip tip={actionTip(view, items[0]!.action)} placement="right">
            {(anchor) => (
              <BigButton
                {...anchor}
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
            )}
          </WithTip>
        </div>
      ) : items.length === 1 ? (
        <div className="flex-shrink-0 border-t border-line p-3">
          <WithTip tip={actionTip(view, items[0]!.action)} placement="right">
            {(anchor) => <BigButton tone="accent" className="w-full" {...items[0]!.button} {...joinFocusHandlers(anchor, items[0]!.button)} />}
          </WithTip>
        </div>
      ) : (
        // Scrolls only once the buttons alone would fill the menu, leaving some of the card above them.
        <div className={`flex max-h-[40vh] flex-shrink-0 flex-col gap-1.5 overflow-y-auto border-t border-line p-3 ${THIN_SCROLLBAR}`}>
          {items.map((item, i) => (
            <WithTip key={i} tip={actionTip(view, item.action)} placement="right">
              {(anchor) => <ChoiceButton {...item.button} {...joinFocusHandlers(anchor, item.button)} />}
            </WithTip>
          ))}
        </div>
      )}
    </div>
  );
}
