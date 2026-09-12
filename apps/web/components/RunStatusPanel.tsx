"use client";

import type { Action, InstanceId, PlayerView, RunPhase } from "@netrunner/engine";
import { globalActions } from "../lib/actionMatch";
import { describeAction, serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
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

/**
 * Owns the right column whenever a run is active and it's the human's turn
 * to decide something in it (spec §10.3 "Encounter UI"). Switches on the
 * engine's own `RunPhase` (see `packages/engine/src/state/run.ts`) rather
 * than only handling encounter-ice like the panel this replaced — movement
 * and success (breach) now get their own, if minimal, presentation instead
 * of the column going blank between ice.
 */
export function RunStatusPanel({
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
    <div className="flex h-full flex-col gap-3 overflow-y-auto rounded border border-accent/50 bg-panel p-3 text-sm">
      <div className="flex flex-col gap-1">
        <span className="font-semibold text-accent">Run on {serverLabel(run.attackedServer)}</span>
        <FlowStrip phase={run.phase} />
      </div>

      {(run.phase === "approach-ice" || run.phase === "encounter-ice") && (
        <EncounterView view={view} actions={actions} selectedCardId={selectedCardId} onSelectCard={onSelectCard} />
      )}

      {run.phase === "movement" && <MovementView view={view} actions={actions} />}

      {run.phase === "success" && (
        <span className="text-xs text-[#9aa3b8]">Breach in progress — resolving access…</span>
      )}
    </div>
  );
}

/** Passed the current ice with nothing left to break — continuing in toward the server. */
function MovementView({ view, actions }: { view: PlayerView; actions: Action[] }) {
  const run = view.run;
  if (!run) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-[#9aa3b8]">Passed — continuing toward {serverLabel(run.attackedServer)}.</span>
      <div className="flex flex-wrap gap-2">
        {globalActions(actions).map((action, i) => (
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
  );
}
