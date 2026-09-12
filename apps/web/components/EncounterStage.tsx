"use client";

import type { Action, InstanceId, PlayerView, RunPhase } from "@netrunner/engine";
import { serverLabel } from "../lib/labels";
import { EncounterView } from "./EncounterView";

const FLOW_STEPS: { phase: RunPhase; label: string }[] = [
  { phase: "approach-ice", label: "Approach" },
  { phase: "encounter-ice", label: "Encounter" },
  { phase: "movement", label: "Movement" },
  { phase: "success", label: "Breach" },
];

function FlowStrip({ phase }: { phase: RunPhase }) {
  const activeIndex = FLOW_STEPS.findIndex((s) => s.phase === phase);
  return (
    <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-[#7a8296]" aria-hidden>
      {FLOW_STEPS.map((step, i) => (
        <span key={step.phase} className={`flex items-center gap-1 ${i === activeIndex ? "font-semibold text-accent" : ""}`}>
          {i > 0 && <span className="text-line">›</span>}
          {step.label}
        </span>
      ))}
    </div>
  );
}

/** How much of the opponent's half the stage covers. `ServerRow`/`RigArea` reserve this much plus a gap on their left while the stage is up. */
export const STAGE_WIDTH = "min(50%, 600px)";

/**
 * A run's center stage, shown while a run needs the human to decide
 * something (spec §10.3 "Encounter UI"). Like Arena focusing on combat, it
 * takes over the left part of the opponent's half of the table while that
 * half's own cards slide right. That placement keeps the attacked server,
 * the run-path line and the human's own half visible and clickable, and the
 * own half is where the decisions get made: icebreakers are clicked there
 * (Runner), or the ice to rez (Corp).
 *
 * Switches on the engine's own `RunPhase`, so movement and breach get a line
 * of text instead of the stage going blank between ice. The controls that
 * move the run forward (Continue, Jack out, Don't rez) are on the big turn
 * button (`TurnControls`), not here.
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

  return (
    <div
      className="absolute bottom-1 left-3 top-1 z-[15] flex flex-col gap-2 overflow-hidden rounded-xl border border-accent/50 bg-panel/90 p-3 text-sm shadow-[0_10px_40px_rgba(0,0,0,0.6)] backdrop-blur-sm"
      style={{ width: STAGE_WIDTH }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-accent">Run on {serverLabel(run.attackedServer)}</span>
        <FlowStrip phase={run.phase} />
      </div>
      <div className="min-h-0 flex-1">
        {(run.phase === "approach-ice" || run.phase === "encounter-ice") && (
          <EncounterView view={view} actions={actions} selectedCardId={selectedCardId} onSelectCard={onSelectCard} />
        )}
        {run.phase === "movement" && (
          <span className="text-xs text-[#9aa3b8]">Passed — continuing toward {serverLabel(run.attackedServer)}.</span>
        )}
        {run.phase === "success" && <span className="text-xs text-[#9aa3b8]">Breach in progress — resolving access…</span>}
      </div>
    </div>
  );
}
