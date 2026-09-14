"use client";

import type { Action, PlayerView } from "@netrunner/engine";
import type { CSSProperties, ReactNode } from "react";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * A face-down pile with its count — the Runner's Stack, or the Corp's HQ/R&D
 * at a central server's root. Sized by the surrounding `--card-w`. When
 * `action` is given (a legal `click-draw`), the pile itself is the draw
 * button: a shortcut for the labeled "Draw 1 card" button in
 * `TurnControls`, named for the pile rather than the action so the two stay
 * distinguishable to Playwright's strict `getByRole`. An empty pile is never
 * a shortcut: the draw is still legal, but it draws nothing (or loses the
 * game, for R&D), so it stays on the labeled button, which says so.
 */
export function DeckBack({ count, ariaLabel, action: offered }: { count: number; ariaLabel: string; action?: Action | null }) {
  const action = count > 0 ? offered : null;
  const className = `relative flex aspect-[300/419] w-[var(--card-w,7rem)] flex-shrink-0 items-center justify-center rounded-md border ${
    count === 0
      ? "border-dashed border-line bg-transparent"
      : "bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)]"
  } ${action ? "cursor-pointer border-runner-blue/70 shadow-[0_0_8px_rgba(0,209,255,0.4)] hover:border-accent" : count === 0 ? "" : "border-line"}`;
  const content = <span className="text-sm font-bold text-[#e7e9ee] [text-shadow:0_1px_3px_#000]">{count}</span>;

  if (action) {
    return (
      <button
        type="button"
        aria-label={ariaLabel}
        title="Click: draw 1 card"
        className={`focus-ring ${className}`}
        onClick={() => useGameStore.getState().requestAction(action)}
      >
        {content}
      </button>
    );
  }
  return (
    <div role="img" aria-label={ariaLabel} className={className}>
      {content}
    </div>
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
  const heap = view.runner.heap;
  const topHeapId = heap[heap.length - 1];
  const topHeap = topHeapId ? view.cards[topHeapId] : undefined;

  return (
    <div
      className="flex items-end gap-2"
      style={{ "--card-w": compact ? "calc(var(--pile-w, 56px) * 0.7)" : "var(--pile-w, 56px)" } as CSSProperties}
    >
      <Pile label={`Heap ${heap.length}`}>
        {topHeap ? <CardView card={topHeap} /> : <DeckBack count={0} ariaLabel="Heap, empty" />}
      </Pile>
      <Pile label="Stack">
        <DeckBack count={stackCount} ariaLabel={`Stack, ${stackCount} cards`} action={drawAction ?? null} />
      </Pile>
    </div>
  );
}
