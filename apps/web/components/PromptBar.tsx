"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, PlayerView } from "@netrunner/engine";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";

const PROMPT_TEXT: Record<string, string> = {
  "discard-to-hand-size": "Choose a card to discard (over your maximum hand size).",
};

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
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-accent">{PROMPT_TEXT[prompt.kind] ?? prompt.kind.replace(/-/g, " ")}</span>
          {sourceTitle && <span className="text-xs text-[#9aa3b8]">{sourceTitle}</span>}
        </div>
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
