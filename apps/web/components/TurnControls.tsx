"use client";

import type { Action, PlayerView, Side } from "@netrunner/engine";
import { useEffect, useState } from "react";
import { confirmPhase, msUntilConfirmPhaseChange, pressConfirm, type PendingConfirm } from "../lib/confirmClick";
import { actionTip, endTurnTip } from "../lib/controlTips";
import { describeAction, emptyDrawWarning, turnControlsHeading, turnPillText } from "../lib/labels";
import { aiPlaybackStatus, useGameStore } from "../lib/store";
import { BigButton, SmallButton } from "./ControlButtons";
import { WithTip } from "./Tip";

/**
 * The bottom-right control cluster: one big contextual button plus a few
 * small ones, replacing the "Choose an action" band, the button stack beside
 * the hand, and the AI-turn readout. What it shows depends on the moment:
 * - your action phase: "Choose an action", every basic action as a labeled button (the credit badge and draw pile are shortcuts for the same actions), End Turn, clicks remaining
 * - anything the AI is deciding: an inert pill naming whose turn it is, with the step the AI is currently taking and Skip. The turn is the turn's own, not whoever is deciding: the Corp rezzing ice inside your run leaves the pill on "Your turn" (#115).
 * Nothing shows while a prompt is up (`PromptBar`/`AccessPanel` own that moment) or while a run needs a decision (`RunScene` holds Continue, Jack out, Don't rez and Let them in).
 *
 * On a compact table (`layout="row"`) the same controls sit in one row
 * across the width, above your readout; on a short one they're `small`.
 *
 * End Turn spends every click left on credits, so with clicks left it takes
 * a second click to confirm: one stray click can't throw away the rest of
 * the turn. The confirm swaps in where End Turn was, dimmed, and ignores
 * clicks until it lights up (`lib/confirmClick`), so a double-click can't
 * pass it either.
 */
export function TurnControls({
  view,
  humanSide,
  isHumanTurn,
  showPrompt,
  showEncounter,
  basicActions,
  canEndTurn,
  layout = "column",
  small = false,
}: {
  view: PlayerView;
  humanSide: Side;
  isHumanTurn: boolean;
  showPrompt: boolean;
  showEncounter: boolean;
  basicActions: Action[];
  canEndTurn: boolean;
  layout?: "column" | "row";
  /** Smaller buttons, for a short window; a row always has them. */
  small?: boolean;
}) {
  const row = layout === "row";
  const tipPlacement = row ? "top" : "left";
  const pendingAiStepCount = useGameStore((s) => s.pendingAiSteps.length);
  const currentStepLabel = useGameStore((s) => s.aiReveal?.label ?? null);
  const aiStatus = useGameStore(aiPlaybackStatus);
  const store = useGameStore.getState;
  const clicks = humanSide === "corp" ? view.corp.clicks : view.runner.clicks;
  const [endTurnConfirm, setEndTurnConfirm] = useState<PendingConfirm>(null);
  // When the confirm's phase was last worked out; the timer below moves it on.
  const [phaseCheckedAt, setPhaseCheckedAt] = useState(0);
  const endTurnPhase = confirmPhase(endTurnConfirm, phaseCheckedAt);

  // Any change in what's on screen drops a half-finished confirmation.
  useEffect(() => setEndTurnConfirm(null), [clicks, isHumanTurn, showEncounter, showPrompt]);
  // Re-render when the confirm lights up, and again when it lapses.
  useEffect(() => {
    const wait = msUntilConfirmPhaseChange(endTurnConfirm, phaseCheckedAt);
    if (wait === null) return;
    const timer = setTimeout(() => setPhaseCheckedAt(performance.now()), wait);
    return () => clearTimeout(timer);
  }, [endTurnConfirm, phaseCheckedAt]);

  const pressEndTurn = () => {
    const now = performance.now();
    const { pending, confirmed } = pressConfirm(endTurnConfirm, now);
    setPhaseCheckedAt(now);
    setEndTurnConfirm(pending);
    if (confirmed) store().endTurn();
  };

  if (showPrompt || showEncounter) return null;

  if (isHumanTurn) {
    // Purging with nothing to purge only throws away a turn.
    const anyVirusCounters = Object.values(view.cards).some((card) => card.counters.virus > 0);
    const shownActions = basicActions.filter((action) => action.type !== "click-purge" || anyVirusCounters);
    if (shownActions.length === 0 && !canEndTurn) return null;
    const heading = (
      <span className={`text-center text-xs font-semibold uppercase tracking-wide ${humanSide === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
        {turnControlsHeading(shownActions)}
      </span>
    );
    const clicksLeft = `${clicks} Click${clicks === 1 ? "" : "s"} Remaining`;
    const buttons = (
      <>
        {shownActions.map((action, i) => {
          // A trailing "(3 clicks)" goes on the detail line, so the pill stays short.
          const label = describeAction(view, action);
          const [, title = label, detail] = /^(.*?)(?: \((.*)\))?$/.exec(label) ?? [];
          // Drawing from an empty deck is legal but does nothing (or loses, for the Corp), so the button says so.
          const warning = action.type === "click-draw" ? emptyDrawWarning(view) : null;
          return (
            <WithTip key={i} tip={actionTip(view, action)} placement={tipPlacement}>
              {(anchor) => (
                <BigButton
                  {...anchor}
                  small={row || small}
                  tone={humanSide}
                  title={title}
                  detail={warning ?? detail}
                  ariaLabel={warning ? `${label} (${warning})` : label}
                  onClick={() => store().requestAction(action)}
                />
              )}
            </WithTip>
          );
        })}
        {canEndTurn && (
          <WithTip tip={endTurnTip(clicks)} placement={tipPlacement}>
            {(anchor) =>
              endTurnPhase === "idle" ? (
                <SmallButton {...anchor} onClick={pressEndTurn}>
                  End Turn
                </SmallButton>
              ) : (
                <SmallButton {...anchor} tone={endTurnPhase === "armed" ? "accent" : "arming"} ariaDisabled={endTurnPhase === "arming"} onClick={pressEndTurn}>
                  <span className="block">Confirm end turn</span>
                  <span className="block text-[10px] font-normal opacity-80">
                    spends {clicks} click{clicks === 1 ? "" : "s"} on credits
                  </span>
                </SmallButton>
              )
            }
          </WithTip>
        )}
      </>
    );
    if (row) {
      return (
        <div className="flex w-full flex-col items-center gap-1">
          <span className="flex items-baseline gap-2">
            {heading}
            <span className="text-[10px] text-fg-faint">{clicksLeft}</span>
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1.5">{buttons}</div>
        </div>
      );
    }
    return (
      <div className="flex w-full flex-col items-stretch gap-1.5">
        {heading}
        {buttons}
        <span className="text-center text-[10px] text-fg-faint">{clicksLeft}</span>
      </div>
    );
  }

  return (
    <div className={`flex w-full gap-1.5 ${row ? "flex-row-reverse items-center justify-center" : "flex-col items-stretch"}`}>
      {pendingAiStepCount > 0 ? (
        <button
          type="button"
          className={`focus-ring flex min-w-0 items-center justify-between gap-2 rounded border border-accent/50 bg-ink/85 px-2 py-1.5 text-left text-xs backdrop-blur-sm hover:border-accent ${row ? "flex-1" : ""}`}
          onClick={() => store().skipAiPlayback()}
        >
          <span key={currentStepLabel} className="label-enter truncate text-fg">
            {aiStatus}
          </span>
          <span className="flex-shrink-0 text-accent">Skip ▸</span>
        </button>
      ) : (
        <span className="text-center text-[10px] text-fg-faint">Waiting for the AI…</span>
      )}
      <div
        className={`flex flex-shrink-0 items-center justify-center gap-2 rounded-full border-2 border-line bg-ink/80 font-bold uppercase text-fg-faint ${
          row || small ? "px-3 py-1.5 text-xs tracking-wide" : "px-4 py-2.5 text-sm tracking-wider"
        }`}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-accent" aria-hidden />
        {turnPillText(view, humanSide)}
      </div>
    </div>
  );
}
