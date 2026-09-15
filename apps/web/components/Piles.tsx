"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, PlayerView } from "@netrunner/engine";
import type { CSSProperties, ReactNode } from "react";
import { promptChoosesFromPile } from "../lib/actionMatch";
import { pileTip, type ControlTip } from "../lib/controlTips";
import { cardCount, pileButtonLabel, pileContents, pileSize, type DiscardPile } from "../lib/piles";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";
import { WithTip, type TipPlacement } from "./Tip";

/**
 * A face-down pile with its count — the Runner's Stack, or the Corp's HQ/R&D
 * at a central server's root. Sized by the surrounding `--card-w`. When
 * `action` is given (a legal `click-draw`), the pile itself is the draw
 * button: a shortcut for the labeled "Draw 1 card" button in
 * `TurnControls`, named for the pile rather than the action so the two stay
 * distinguishable to Playwright's strict `getByRole`. An empty pile is never
 * a shortcut: the draw is still legal, but it draws nothing (or loses the
 * game, for R&D), so it stays on the labeled button, which says so. With
 * `tip`, it explains the pile, and it's a tab stop even when it isn't a button.
 */
export function DeckBack({
  count,
  ariaLabel,
  action: offered,
  tip = null,
  tipPlacement = "left",
}: {
  count: number;
  ariaLabel: string;
  action?: Action | null;
  tip?: ControlTip | null;
  tipPlacement?: TipPlacement;
}) {
  const action = count > 0 ? offered : null;
  const className = `relative flex aspect-[300/419] w-[var(--card-w,7rem)] flex-shrink-0 items-center justify-center rounded-md border ${
    count === 0
      ? "border-dashed border-line bg-transparent"
      : "bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)]"
  } ${action ? "cursor-pointer border-runner-blue/70 shadow-[0_0_8px_rgba(0,209,255,0.4)] hover:border-accent" : count === 0 ? "" : "border-line"}`;
  const content = <span className="text-sm font-bold text-[#e7e9ee] [text-shadow:0_1px_3px_#000]">{count}</span>;

  return (
    <WithTip tip={tip} placement={tipPlacement}>
      {(anchor) =>
        action ? (
          <button
            {...anchor}
            type="button"
            aria-label={ariaLabel}
            className={`focus-ring ${className}`}
            onClick={() => useGameStore.getState().requestAction(action)}
          >
            {content}
          </button>
        ) : (
          <div {...anchor} role="img" aria-label={ariaLabel} tabIndex={tip ? 0 : undefined} className={`${tip ? "focus-ring " : ""}${className}`}>
            {content}
          </div>
        )
      }
    </WithTip>
  );
}

function Pile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      {children}
      <span className="text-[9px] uppercase leading-none tracking-widest text-[#9aa3b8]/70">{label}</span>
    </div>
  );
}

/**
 * The Runner's Stack and Heap as physical piles — Arena's library/graveyard
 * corner. They sit above the turn controls for your own Runner, and up by
 * the menu (at `compact` size) for an opponent Runner. The Corp's
 * equivalents (HQ, R&D, Archives) are servers, so they already live on the
 * table as piles at the root of those `ServerTile`s.
 */
export function RunnerPiles({ view, drawAction, compact = false }: { view: PlayerView; drawAction?: Action | null; compact?: boolean }) {
  const stackCount = view.runner.stack.length;

  return (
    <div
      className="flex items-end gap-2"
      style={{ "--card-w": compact ? "calc(var(--pile-w, 56px) * 0.7)" : "var(--pile-w, 56px)" } as CSSProperties}
    >
      <Pile label={`Heap ${view.runner.heap.length}`}>
        <DiscardPileButton view={view} pile="heap" />
      </Pile>
      <Pile label="Stack">
        <DeckBack count={stackCount} ariaLabel={`Stack, ${stackCount} cards`} action={drawAction ?? null} tip={pileTip(view, "stack")} />
      </Pile>
    </div>
  );
}

/**
 * A discard pile on the table, the Runner's Heap or the Corp's Archives:
 * its newest face-up card, or a card back while it has none. Archives also
 * shows its count on the card (the Heap's is in its label). Clicking it opens
 * `PileViewer` on the whole pile (issue #65), so it's a button named for the
 * pile ("View your Heap, 3 cards (top: Overclock)"), and hovering the top
 * card still enlarges it. It's only a picture while the pile is empty, or
 * while a prompt is choosing cards from this pile, since that prompt shows
 * those cards itself; then the pile itself is the tab stop, for its tip.
 * `data-pile` is where `PileViewer` puts focus back.
 */
export function DiscardPileButton({ view, pile }: { view: PlayerView; pile: DiscardPile }) {
  const size = pileSize(view, pile);
  const top = pileContents(view, pile).faceUp[0];
  const canOpen = size > 0 && !promptChoosesFromPile(view, pile);
  const open = () => useGameStore.getState().setOpenPile(pile);
  const label = pileButtonLabel(view, pile);
  const name = pile === "heap" ? "Heap" : "Archives";

  let face: ReactNode;
  if (top) {
    const title = top.code ? getCard(top.code as CardCode).title : null;
    face = canOpen ? <CardView card={top} onClick={open} ariaLabel={`${label}${title ? ` (top: ${title})` : ""}`} /> : <CardView card={top} />;
  } else if (canOpen) {
    face = (
      <button type="button" aria-label={label} className="focus-ring block rounded-md" onClick={open}>
        <DeckBack count={size} ariaLabel="" />
      </button>
    );
  } else {
    face = <DeckBack count={size} ariaLabel={size === 0 ? `${name}, empty` : `${name}, ${cardCount(size)}`} />;
  }

  return (
    <WithTip tip={pileTip(view, pile)} placement="left">
      {(anchor) => (
        <div {...anchor} data-pile={pile} tabIndex={canOpen ? undefined : 0} className={`relative ${canOpen ? "" : "focus-ring rounded-md"}`}>
          {face}
          {pile === "archives" && top && (
            <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-ink/85 px-1 text-[10px] font-bold text-[#e7e9ee]">{size}</span>
          )}
        </div>
      )}
    </WithTip>
  );
}
