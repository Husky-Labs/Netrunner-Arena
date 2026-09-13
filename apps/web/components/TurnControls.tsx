"use client";

import type { Action, PlayerView, Side } from "@netrunner/engine";
import { useEffect, useState, type ReactNode } from "react";
import { globalActions } from "../lib/actionMatch";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";

/** Mid-run actions that move the run forward. Whichever is legal becomes the big button — Arena's "the one obvious next thing" control. */
const PRIMARY_RUN_ACTIONS: ReadonlySet<Action["type"]> = new Set(["continue-encounter", "continue-movement", "no-rez"]);

/** How long End Turn waits for its confirming second click. */
const END_TURN_CONFIRM_MS = 3000;

/** Short text for the big button where `describeAction`'s wording is too long to fit. The full wording stays the accessible name. */
function shortLabel(view: PlayerView, action: Action): { title: string; detail?: string } | null {
  switch (action.type) {
    case "continue-encounter":
      return { title: "Continue", detail: "resolve unbroken subroutines" };
    case "continue-movement":
      return { title: "Continue", detail: view.run && view.run.approachIndex > 0 ? "to the next ice" : "to the server" };
    case "no-rez":
      return view.run?.phase === "approach-server" ? { title: "Let them in", detail: "rez nothing more" } : null;
    default:
      return null;
  }
}

function SmallButton({ children, onClick, danger = false }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`focus-ring w-full rounded border bg-ink/85 px-3 py-1.5 text-xs backdrop-blur-sm ${
        danger ? "border-corp-red/60 font-semibold text-corp-red hover:bg-corp-red/15" : "border-line text-[#e7e9ee] hover:border-accent"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function BigButton({
  side,
  title,
  detail,
  ariaLabel,
  onClick,
  warning = false,
}: {
  side: Side;
  title: string;
  detail?: string | undefined;
  ariaLabel?: string | undefined;
  onClick: () => void;
  warning?: boolean;
}) {
  const tone = warning
    ? "border-accent bg-accent/20 text-accent shadow-[0_0_18px_rgba(255,200,87,0.35)] hover:bg-accent/30"
    : side === "corp"
      ? "border-corp-red bg-corp-red/15 text-corp-red shadow-[0_0_18px_rgba(255,59,56,0.35)] hover:bg-corp-red/25"
      : "border-runner-blue bg-runner-blue/15 text-runner-blue shadow-[0_0_18px_rgba(0,209,255,0.35)] hover:bg-runner-blue/25";
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={`focus-ring flex w-full flex-col items-center rounded-full border-2 px-4 py-2.5 font-bold uppercase tracking-wider backdrop-blur-sm transition-colors ${tone}`}
    >
      <span className="text-sm leading-none">{title}</span>
      {detail && <span className="mt-1 text-[9px] font-normal normal-case leading-none tracking-normal opacity-80">{detail}</span>}
    </button>
  );
}

/**
 * The bottom-right control cluster: one big contextual button plus a few
 * small ones, replacing the "Choose an action" band, the button stack beside
 * the hand, and the AI-turn readout. What it shows depends on the moment:
 * - your action phase: "Choose an action", every basic action as a labeled button (the credit badge and draw pile are shortcuts for the same actions), End Turn, clicks remaining
 * - a run decision: Continue / Don't rez / Let them in as the big button, Jack out and anything else as small ones
 * - the opponent's turn: an inert "Corp's turn" pill, with the step the AI is currently taking and Skip
 * Nothing shows while a prompt is up (`PromptBar`/`AccessPanel` own that moment) or while subroutines are being revealed (`EncounterStage` owns that skip control).
 *
 * End Turn sits where Continue sits during a run, and spends every click
 * left, so with clicks left it takes a second click to confirm: a click
 * meant for a Continue that just disappeared can't end the turn.
 */
export function TurnControls({
  view,
  actions,
  humanSide,
  isHumanTurn,
  showPrompt,
  showEncounter,
  basicActions,
  canEndTurn,
}: {
  view: PlayerView;
  actions: Action[];
  humanSide: Side;
  isHumanTurn: boolean;
  showPrompt: boolean;
  showEncounter: boolean;
  basicActions: Action[];
  canEndTurn: boolean;
}) {
  const pendingAiStepCount = useGameStore((s) => s.pendingAiSteps.length);
  const currentStepLabel = useGameStore((s) => s.currentStepLabel);
  const resolvingIceId = useGameStore((s) => s.resolvingIceId);
  const store = useGameStore.getState;
  const clicks = humanSide === "corp" ? view.corp.clicks : view.runner.clicks;
  const [confirmingEndTurn, setConfirmingEndTurn] = useState(false);

  // Any change in what's on screen drops a half-finished confirmation.
  useEffect(() => setConfirmingEndTurn(false), [clicks, isHumanTurn, showEncounter, showPrompt]);
  useEffect(() => {
    if (!confirmingEndTurn) return;
    const timer = setTimeout(() => setConfirmingEndTurn(false), END_TURN_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirmingEndTurn]);

  if (showPrompt) return null;

  if (showEncounter) {
    if (resolvingIceId) return null;
    const all = globalActions(actions);
    const primary = all.find((a) => PRIMARY_RUN_ACTIONS.has(a.type)) ?? null;
    const secondary = all.filter((a) => a !== primary);
    const short = primary ? shortLabel(view, primary) : null;
    return (
      <div className="flex w-full flex-col items-stretch gap-1.5">
        {secondary.map((action, i) => (
          <SmallButton key={i} danger={action.type === "jack-out"} onClick={() => store().requestAction(action)}>
            {describeAction(view, action)}
          </SmallButton>
        ))}
        {primary && (
          <BigButton
            side={humanSide}
            ariaLabel={describeAction(view, primary)}
            title={short?.title ?? describeAction(view, primary)}
            detail={short?.detail}
            onClick={() => (primary.type === "continue-encounter" ? store().continueEncounter() : store().requestAction(primary))}
          />
        )}
      </div>
    );
  }

  if (isHumanTurn) {
    // Purging with nothing to purge only throws away a turn.
    const anyVirusCounters = Object.values(view.cards).some((card) => card.counters.virus > 0);
    const shownActions = basicActions.filter((action) => action.type !== "click-purge" || anyVirusCounters);
    if (shownActions.length === 0 && !canEndTurn) return null;
    return (
      <div className="flex w-full flex-col items-stretch gap-1.5">
        <span className={`text-center text-xs font-semibold uppercase tracking-wide ${humanSide === "corp" ? "text-corp-red" : "text-runner-blue"}`}>
          Choose an action
        </span>
        {shownActions.map((action, i) => (
          <SmallButton key={i} onClick={() => store().requestAction(action)}>
            {describeAction(view, action)}
          </SmallButton>
        ))}
        {canEndTurn &&
          (confirmingEndTurn ? (
            <BigButton
              side={humanSide}
              warning
              title="Confirm end turn"
              detail={`spends ${clicks} click${clicks === 1 ? "" : "s"} on credits`}
              onClick={() => {
                setConfirmingEndTurn(false);
                store().endTurn();
              }}
            />
          ) : (
            <BigButton side={humanSide} title="End Turn" detail="click again to confirm" onClick={() => setConfirmingEndTurn(true)} />
          ))}
        <span className="text-center text-[10px] text-[#7a8296]">
          {clicks} Click{clicks === 1 ? "" : "s"} Remaining
        </span>
      </div>
    );
  }

  const opponentName = humanSide === "corp" ? "Runner" : "Corp";
  return (
    <div className="flex w-full flex-col items-stretch gap-1.5">
      {pendingAiStepCount > 0 ? (
        <button
          type="button"
          className="focus-ring flex items-center justify-between gap-2 rounded border border-accent/50 bg-ink/85 px-2 py-1.5 text-left text-xs backdrop-blur-sm hover:border-accent"
          onClick={() => store().skipAiPlayback()}
        >
          <span key={currentStepLabel} className="label-enter truncate text-[#e7e9ee]">
            {currentStepLabel ?? "thinking…"}
          </span>
          <span className="flex-shrink-0 text-accent">Skip ▸</span>
        </button>
      ) : (
        <span className="text-center text-[10px] text-[#7a8296]">Waiting for the AI…</span>
      )}
      <div className="flex items-center justify-center gap-2 rounded-full border-2 border-line bg-ink/80 px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-[#7a8296]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-accent" aria-hidden />
        {opponentName}&apos;s turn
      </div>
    </div>
  );
}
