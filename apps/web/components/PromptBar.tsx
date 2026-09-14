"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, InstanceId, Prompt, PlayerView } from "@netrunner/engine";
import type { CSSProperties } from "react";
import { cardPickerOptions, offTablePromptCardIds, promptCardIds } from "../lib/actionMatch";
import { describeAction, promptOptionLabels } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardPicker } from "./CardPicker";
import { CardView } from "./CardView";

type PromptAction = Extract<Action, { type: "resolve-prompt" }>;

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

/** A chosen card leaves the bar while it's under the pointer, so it never gets a mouseleave to clear its hover preview. */
function choose(action: PromptAction) {
  const store = useGameStore.getState();
  store.setHoveredCard(null);
  store.requestAction(action);
}

/**
 * Prompts render as a banner just above the hand, not a blocking modal
 * (spec §10.3) — the table, including the hand the prompt is often about,
 * stays visible and inspectable around it. When the options are cards on the
 * table (a card to discard, to trash, to shuffle back), those cards glow
 * there and clicking one chooses it; the buttons here are the same choices.
 * Face-up cards with nowhere on the table to glow (an icebreaker in the
 * stack, a card in Archives) are drawn in the bar itself, and hovering one
 * shows it large. Every option, button or card, is named from
 * `promptOptionLabels`, so none shares a name with a card on the table or
 * another option. `"access-trash-decision"` is the one exception —
 * `page.tsx` routes that kind to `AccessPanel` instead, so it never reaches
 * this component.
 */
export function PromptBar({ view, actions }: { view: PlayerView; actions: PromptAction[] }) {
  const prompt = view.pendingPrompt;
  if (!prompt || actions.length === 0) return null;

  const sourceCard = prompt.source ? view.cards[prompt.source] : null;
  const sourceTitle = sourceCard?.code ? getCard(sourceCard.code as CardCode).title : null;
  const clickable = promptCardIds(view).size > 0;
  const heading = promptHeading(prompt, sourceTitle);

  const pickerOptions = cardPickerOptions(view);
  if (pickerOptions) return <CardPicker view={view} heading={heading} options={pickerOptions} actions={actions} />;

  const offTable = offTablePromptCardIds(view);
  const cardActions = actions.filter((action) => action.optionId !== null && offTable.has(action.optionId as InstanceId));
  const buttonActions = actions.filter((action) => !cardActions.includes(action));
  const hint = clickable ? "Click a highlighted card, or choose below." : cardActions.length > 0 ? "Hover a card to read it, click to choose it." : null;
  const names = promptOptionLabels(view, actions);
  const nameOf = (action: PromptAction) => names[actions.indexOf(action)];

  return (
    <div className="fixed inset-x-0 z-[65] flex justify-center px-4" style={{ bottom: "calc(var(--hand-visible, 0px) + 12px)" }}>
      <div className={`flex flex-col gap-3 rounded-lg border border-accent/60 bg-panel px-4 py-3 shadow-lg ${cardActions.length > 0 ? "max-w-4xl" : "max-w-3xl"}`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-accent">{heading}</span>
            {hint && <span className="text-[11px] text-[#9aa3b8]">{hint}</span>}
          </div>
          {buttonActions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {buttonActions.map((action, i) => {
                const isDone = action.optionId === "done";
                return (
                  <button
                    key={i}
                    type="button"
                    className={`focus-ring rounded border px-2 py-1 text-xs ${
                      isDone ? "border-accent/60 text-accent hover:bg-accent/10" : "border-line bg-ink hover:border-accent"
                    }`}
                    aria-label={nameOf(action)}
                    onClick={() => choose(action)}
                  >
                    {describeAction(view, action)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {cardActions.length > 0 && (
          // Sized with the window so a row of 8 still fits the bar.
          <div className="flex flex-wrap justify-center gap-2" style={{ "--card-w": "clamp(4rem, 8vw, 6rem)" } as CSSProperties}>
            {cardActions.map((action) => (
              <CardView key={action.optionId} card={view.cards[action.optionId as InstanceId]!} ariaLabel={nameOf(action)} onClick={() => choose(action)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
