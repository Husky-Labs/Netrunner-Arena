"use client";

import type { Action, InstanceId, PlayerView, RunPhase } from "@netrunner/engine";
import { globalActions } from "../lib/actionMatch";
import { actionTip, runStepTip } from "../lib/controlTips";
import { describeAction, serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { BigButton, SmallButton } from "./ControlButtons";
import { EncounterView } from "./EncounterView";
import { WithTip } from "./Tip";

const FLOW_STEPS: { phase: RunPhase; label: string }[] = [
  { phase: "approach-ice", label: "Approach" },
  { phase: "encounter-ice", label: "Encounter" },
  { phase: "movement", label: "Movement" },
  { phase: "success", label: "Breach" },
];

/** The run's steps, the current one lit. It's a tab stop, for its tip on what the current step means. */
function FlowStrip({ view, phase }: { view: PlayerView; phase: RunPhase }) {
  // Approaching the server is the tail end of Movement.
  const shown = phase === "approach-server" ? "movement" : phase;
  const activeIndex = FLOW_STEPS.findIndex((s) => s.phase === shown);
  return (
    <WithTip tip={runStepTip(view)} placement="bottom">
      {(anchor) => (
        <div
          {...anchor}
          role="img"
          tabIndex={0}
          aria-label={`Run step: ${FLOW_STEPS[activeIndex]?.label ?? phase}`}
          className="focus-ring flex items-center gap-1 rounded-sm text-[10px] uppercase tracking-wide text-[#7a8296]"
        >
          {FLOW_STEPS.map((step, i) => (
            <span key={step.phase} className={`flex items-center gap-1 ${i === activeIndex ? "font-semibold text-accent" : ""}`}>
              {i > 0 && <span className="text-line">›</span>}
              {step.label}
            </span>
          ))}
        </div>
      )}
    </WithTip>
  );
}

/** The Corp's rez buttons during a run — the approached ice, or cards in the server's root as the Runner approaches it — each with its cost. */
function RezOptions({ view, actions }: { view: PlayerView; actions: Action[] }) {
  const rezzes = actions.filter((a): a is Extract<Action, { type: "rez" }> => a.type === "rez");
  if (rezzes.length === 0) return null;
  const store = useGameStore.getState;
  return (
    <div className="flex flex-shrink-0 flex-wrap gap-2">
      {rezzes.map((action) => (
        <WithTip key={action.cardId} tip={actionTip(view, action)} placement="bottom">
          {(anchor) => (
            <button
              {...anchor}
              type="button"
              className="focus-ring rounded border border-corp-red/60 bg-ink px-2 py-1 text-xs font-semibold text-corp-red hover:bg-corp-red/15"
              onClick={() => store().requestAction(action)}
              onMouseEnter={() => store().setHoveredCard(action.cardId)}
              onMouseLeave={() => store().setHoveredCard(null)}
            >
              {describeAction(view, action)}
            </button>
          )}
        </WithTip>
      ))}
    </div>
  );
}

/** Mid-run actions that move the run forward. Whichever is legal becomes the big button — Arena's "the one obvious next thing" control. */
const PRIMARY_RUN_ACTIONS: ReadonlySet<Action["type"]> = new Set(["continue-encounter", "continue-movement", "no-rez"]);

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

/**
 * The stage's footer: Continue, Don't rez or Let them in as the big button,
 * with Jack out and anything else as small ones beside it. Hidden while
 * subroutines are being revealed, since `EncounterView` shows that reveal's
 * skip control instead.
 */
function RunControls({ view, actions }: { view: PlayerView; actions: Action[] }) {
  const resolvingIceId = useGameStore((s) => s.resolvingIceId);
  if (resolvingIceId) return null;
  const all = globalActions(actions);
  const primary = all.find((a) => PRIMARY_RUN_ACTIONS.has(a.type)) ?? null;
  const secondary = all.filter((a) => a !== primary);
  if (!primary && secondary.length === 0) return null;
  const short = primary ? shortLabel(view, primary) : null;
  const store = useGameStore.getState;
  return (
    <div className="mt-auto flex flex-shrink-0 flex-wrap items-center gap-2 border-t border-line pt-2">
      {secondary.map((action, i) => (
        <WithTip key={i} tip={actionTip(view, action)} placement="top">
          {(anchor) => (
            <SmallButton {...anchor} tone={action.type === "jack-out" ? "danger" : "plain"} onClick={() => store().requestAction(action)}>
              {describeAction(view, action)}
            </SmallButton>
          )}
        </WithTip>
      ))}
      {primary && (
        <WithTip tip={actionTip(view, primary)} placement="top">
          {(anchor) => (
            <BigButton
              {...anchor}
              className="ml-auto min-w-[11rem]"
              tone={view.viewer}
              ariaLabel={describeAction(view, primary)}
              title={short?.title ?? describeAction(view, primary)}
              detail={short?.detail}
              onClick={() => (primary.type === "continue-encounter" ? store().continueEncounter() : store().requestAction(primary))}
            />
          )}
        </WithTip>
      )}
    </div>
  );
}

/** How much of the opponent's half the stage covers. `ServerRow`/`RigArea` reserve this much plus a gap on their left while the stage is up. */
export const STAGE_WIDTH = "min(50%, 600px)";

/**
 * A run's center stage, shown while a run needs the human to decide
 * something (spec §10.3 "Encounter UI"). Like Arena focusing on combat, it
 * takes over the left part of the opponent's half of the table while that
 * half's own cards slide right, keeping the attacked server and the run-path
 * line visible.
 *
 * At rest it fills that half. When the ice's subroutines and the breakers'
 * buttons need more room it grows down over the midline and the left of your
 * own half, up to `--stage-max-h` (`tableMetrics`), which stops just above
 * your readout and hand. Only past that does the list beside the ice scroll.
 * The ice card is sized to fit the resting stage, so the Corp's stage, which
 * has no breakers, rarely grows.
 *
 * Switches on the engine's own `RunPhase`, so movement and breach get a line
 * of text instead of the stage going blank between ice. Everything the run
 * needs decided is in the stage: the Corp's rez choices at the top, and the
 * controls that move the run forward (Continue, Jack out, Don't rez, Let
 * them in) in a footer row at the bottom, next to what they act on. Neither
 * ever shrinks or scrolls away.
 */
export function EncounterStage({
  view,
  actions,
  selectedCardId,
  onSelectCard,
}: {
  view: PlayerView;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
}) {
  const run = view.run;
  if (!run) return null;
  const server = serverLabel(run.attackedServer);
  const who = view.viewer === "runner" ? "you" : "the Runner";
  const atIce = run.phase === "approach-ice" || run.phase === "encounter-ice";

  return (
    // Sized by its content between two heights: at least the opponent's half
    // (less the `top-1` inset above and below), at most `--stage-max-h`. Only
    // the body shrinks when the content is taller than that.
    <div
      className="absolute left-3 top-1 z-[15] flex flex-col gap-2 overflow-hidden rounded-xl border border-accent/50 bg-panel/90 p-3 text-sm shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-sm"
      style={{ width: STAGE_WIDTH, minHeight: "calc(100% - 0.5rem)", maxHeight: "var(--stage-max-h)" }}
    >
      <div className="flex flex-shrink-0 flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-accent">Run on {server}</span>
        <FlowStrip view={view} phase={run.phase} />
      </div>
      {view.viewer === "corp" && <RezOptions view={view} actions={actions} />}
      <div className="flex min-h-0 flex-col">
        {atIce && <EncounterView view={view} actions={actions} selectedCardId={selectedCardId} onSelectCard={onSelectCard} />}
        {run.phase === "movement" && (
          <span className="text-xs text-[#9aa3b8]">
            {run.approachIndex > 0
              ? `Past this ice. ${run.approachIndex} more piece${run.approachIndex === 1 ? "" : "s"} of ice between ${who} and ${server}.`
              : `No ice left between ${who} and ${server}.`}
          </span>
        )}
        {run.phase === "approach-server" && (
          <span className="text-xs text-[#9aa3b8]">
            {view.viewer === "corp"
              ? `The Runner is approaching ${server}. Rez cards in its root now, or let them in.`
              : `Approaching ${server}…`}
          </span>
        )}
        {run.phase === "success" && <span className="text-xs text-[#9aa3b8]">Breach in progress — resolving access…</span>}
      </div>
      <RunControls view={view} actions={actions} />
    </div>
  );
}
