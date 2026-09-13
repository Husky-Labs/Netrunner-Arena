"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, Prompt, PlayerView } from "@netrunner/engine";
import { cardPickerOptions, promptCardIds } from "../lib/actionMatch";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardPicker } from "./CardPicker";

/** The prompt's heading: its own text when the engine gave one, otherwise a description naming the card asking. */
function promptHeading(prompt: Prompt, sourceTitle: string | null): string {
  if (prompt.text) return prompt.text;
  switch (prompt.kind) {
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
 * stays visible and inspectable around it. When the options are cards you
 * can see (a card to discard, to trash, to shuffle back), those cards glow
 * on the table and clicking one chooses it; the buttons here are the same
 * choices. `"access-trash-decision"` is the one exception — `page.tsx`
 * routes that kind to `AccessPanel` instead, so it never reaches this
 * component.
 */
export function PromptBar({ view, actions }: { view: PlayerView; actions: Extract<Action, { type: "resolve-prompt" }>[] }) {
  const prompt = view.pendingPrompt;
  if (!prompt || actions.length === 0) return null;

  const sourceCard = prompt.source ? view.cards[prompt.source] : null;
  const sourceTitle = sourceCard?.code ? getCard(sourceCard.code as CardCode).title : null;
  const clickable = promptCardIds(view).size > 0;
  const heading = promptHeading(prompt, sourceTitle);

  const pickerOptions = cardPickerOptions(view);
  if (pickerOptions) return <CardPicker view={view} heading={heading} options={pickerOptions} actions={actions} />;

  return (
    <div className="fixed inset-x-0 z-[65] flex justify-center px-4" style={{ bottom: "calc(var(--hand-visible, 0px) + 12px)" }}>
      <div className="flex max-w-3xl flex-wrap items-center gap-3 rounded-lg border border-accent/60 bg-panel px-4 py-3 shadow-lg">
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-accent">{heading}</span>
          {clickable && <span className="text-[11px] text-[#9aa3b8]">Click a highlighted card, or choose below.</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.map((action, i) => {
            const isDone = action.optionId === "done";
            return (
              <button
                key={i}
                type="button"
                className={`focus-ring rounded border px-2 py-1 text-xs ${
                  isDone ? "border-accent/60 text-accent hover:bg-accent/10" : "border-line bg-ink hover:border-accent"
                }`}
                onClick={() => useGameStore.getState().requestAction(action)}
              >
                {describeAction(view, action)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
