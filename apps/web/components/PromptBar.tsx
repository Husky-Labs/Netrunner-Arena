"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, PlayerView } from "@netrunner/engine";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";

/** The prompt's heading, naming the card asking when there is one. */
function promptHeading(kind: string, sourceTitle: string | null): string {
  switch (kind) {
    case "discard-to-hand-size":
      return "Choose a card to discard (over your maximum hand size).";
    case "effect-choice-subroutine":
      return sourceTitle ? `${sourceTitle}'s subroutine: choose one` : "Subroutine: choose one";
    default:
      return sourceTitle ? `${sourceTitle}: choose one` : "Choose one";
  }
}

/**
 * Prompts render as a banner just above the hand, not a blocking modal
 * (spec §10.3) — the table, including the hand the prompt is often about,
 * stays visible and inspectable around it. `"access-trash-decision"` is the
 * one exception — `page.tsx` routes that kind to `AccessPanel` instead, so it
 * never reaches this component.
 */
export function PromptBar({ view, actions }: { view: PlayerView; actions: Action[] }) {
  const prompt = view.pendingPrompt;
  if (!prompt || actions.length === 0) return null;

  const sourceCard = prompt.source ? view.cards[prompt.source] : null;
  const sourceTitle = sourceCard?.code ? getCard(sourceCard.code as CardCode).title : null;

  return (
    <div className="fixed inset-x-0 z-[65] flex justify-center px-4" style={{ bottom: "calc(var(--hand-visible, 0px) + 12px)" }}>
      <div className="flex max-w-2xl flex-wrap items-center gap-3 rounded-lg border border-accent/60 bg-panel px-4 py-3 shadow-lg">
        <span className="text-sm font-semibold text-accent">{promptHeading(prompt.kind, sourceTitle)}</span>
        <div className="flex flex-wrap gap-2">
          {actions.map((action, i) => (
            <button
              key={i}
              type="button"
              className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-accent"
              onClick={() => useGameStore.getState().requestAction(action)}
            >
              {describeAction(view, action)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
