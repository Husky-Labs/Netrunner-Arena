"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, InstanceId, Prompt, PlayerView } from "@netrunner/engine";
import type { CSSProperties } from "react";
import { cardPickerOptions, discardPicks, offTablePromptCardIds, promptCardIds } from "../lib/actionMatch";
import { describeAction, describeEvent, discardPromptText, mulliganPromptText, promptOptionLabels } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardPicker } from "./CardPicker";
import { CardView } from "./CardView";

type PromptAction = Extract<Action, { type: "resolve-prompt" }>;

/** The prompt's heading: its own text when the engine gave one, otherwise a description naming the card asking. */
function promptHeading(prompt: Prompt, sourceTitle: string | null): string {
  if (prompt.text) return prompt.text;
  switch (prompt.kind) {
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
 * shows it large. The mulligan before turn 1 is one exception: it's the
 * opening hand shown large in `MulliganPanel`. Every option, button or
 * card, is named from `promptOptionLabels`, so none shares a name with a
 * card on the table or another option. `"access-trash-decision"` is the
 * other exception — `page.tsx` routes that kind to `AccessPanel` instead,
 * so it never reaches this component.
 */
export function PromptBar({ view, actions }: { view: PlayerView; actions: PromptAction[] }) {
  const prompt = view.pendingPrompt;
  if (!prompt || actions.length === 0) return null;
  if (prompt.kind === "mulligan") return <MulliganPanel view={view} actions={actions} />;
  if (prompt.kind === "discard-to-hand-size") return <DiscardBar view={view} />;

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

/**
 * A discard to hand size (CR §5.5.4c) asks for every card it owes at once:
 * clicking hand cards picks them (they rise, ringed), and nothing leaves the
 * hand until the Discard button. The bar stays small, naming the picks, so it
 * doesn't cover the piles beside the hand.
 */
function DiscardBar({ view }: { view: PlayerView }) {
  const storedPicks = useGameStore((s) => s.discardPicks);
  const owed = view.pendingPrompt!.max;
  const picks = discardPicks(view, storedPicks);
  const { heading, hint, button } = discardPromptText(owed, picks.length);
  const ready = picks.length === owed;
  const titles = picks.map((id) => {
    const code = view.cards[id]?.code;
    return code ? getCard(code as CardCode).title : "Card";
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 z-[65] flex justify-center px-4" style={{ bottom: "calc(var(--hand-visible, 0px) + 12px)" }}>
      <div className="pointer-events-auto flex max-w-xl flex-col gap-2 rounded-lg border border-accent/60 bg-panel px-4 py-3 shadow-lg">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-accent">{heading}</span>
            <span className="text-[11px] text-[#9aa3b8]" aria-live="polite">
              {hint}
            </span>
          </div>
          <button
            type="button"
            disabled={!ready}
            className="focus-ring rounded bg-accent px-3 py-1 text-xs font-semibold text-ink hover:bg-accent/85 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-[#9aa3b8] disabled:ring-1 disabled:ring-line"
            onClick={() => {
              const store = useGameStore.getState();
              store.setHoveredCard(null);
              store.discardPicked();
            }}
          >
            {button}
          </button>
        </div>
        {picks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {picks.map((id, i) => {
              const title = titles[i]!;
              const total = titles.filter((t) => t === title).length;
              const nth = titles.slice(0, i + 1).filter((t) => t === title).length;
              return (
                <button
                  key={id}
                  type="button"
                  className="focus-ring rounded-full border border-line bg-ink px-2 py-0.5 text-[11px] hover:border-accent"
                  aria-label={total > 1 ? `Put back ${title} (${nth} of ${total})` : `Put back ${title}`}
                  onClick={() => useGameStore.getState().togglePickToDiscard(id)}
                >
                  {title} <span aria-hidden>×</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Before turn 1 (CR §1.6.6): the opening hand, drawn large enough to read,
 * with Keep hand and Mulligan. A centered overlay like `AccessPanel`, which
 * is safe because nothing else is legal while the prompt is up. The Runner
 * decides second, so it also says what the Corp chose.
 */
function MulliganPanel({ view, actions }: { view: PlayerView; actions: PromptAction[] }) {
  const side = view.viewer;
  const opponentChoice = useGameStore((s) => {
    for (let i = s.log.length - 1; i >= 0; i--) {
      const event = s.log[i]!.event;
      if ((event.kind === "hand-kept" || event.kind === "mulligan-taken") && event.side !== side) return event;
    }
    return null;
  });
  const hand = side === "corp" ? view.corp.hq : view.runner.grip;
  const { heading, detail } = mulliganPromptText(side);

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-full max-w-[min(96vw,84rem)] flex-col items-center gap-3 overflow-y-auto rounded-lg border border-accent bg-panel p-4 shadow-lg">
        <span className="text-sm font-semibold uppercase tracking-wide text-accent">{heading}</span>
        {opponentChoice && <span className="text-xs text-[#e7e9ee]">{describeEvent(view, opponentChoice)}</span>}
        <span className="max-w-xl text-center text-xs text-[#c3c9d6]">{detail}</span>
        <div
          data-testid="mulligan-hand"
          className="flex flex-wrap justify-center gap-3"
          style={{ "--hand-card-w": "clamp(7rem, min(16vw, 32vh), 15rem)" } as CSSProperties}
        >
          {hand.map((id) => {
            const card = view.cards[id];
            return card ? <CardView key={id} card={card} size="hand" zoomable={false} /> : null;
          })}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {actions.map((action) => (
            <button
              key={String(action.optionId)}
              type="button"
              className={`focus-ring rounded px-4 py-1.5 text-sm font-semibold ${
                action.optionId === "keep" ? "bg-accent text-ink hover:bg-accent/85" : "border border-line bg-ink hover:border-accent"
              }`}
              onClick={() => choose(action)}
            >
              {describeAction(view, action)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
