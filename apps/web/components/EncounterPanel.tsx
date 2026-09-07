"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript, type Action, type PlayerView } from "@netrunner/engine";
import { describeAction, serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";

/**
 * Shown whenever a run is active and it's the human's turn to decide
 * something in it (spec §10.3 "Encounter UI"). Lists the current ice's
 * subroutines with broken/unbroken state (icon + text, never color alone —
 * spec §10.5), plus whatever run-scoped controls (continue/jack-out/rez)
 * are currently legal. Breaking/pumping happens by clicking the icebreaker
 * itself in the rig, which opens the same contextual ActionMenu used
 * everywhere else — see App.tsx.
 *
 * Deferred from the full spec sketch: subroutines resolving "one at a time
 * with a short, skippable delay" is not implemented — resolution is
 * instant. See docs/UI_STATUS.md.
 */
export function EncounterPanel({ view, globalActions }: { view: PlayerView; globalActions: Action[] }) {
  const run = view.run;
  if (!run) return null;

  const iceId = run.phase === "encounter-ice" || run.phase === "approach-ice" ? currentIce(view) : null;
  const iceCard = iceId ? view.cards[iceId] : null;
  const script = iceCard?.code ? getCardScript(iceCard.code as CardCode) : undefined;
  const broken = new Set(iceId ? (run.brokenSubroutines[iceId] ?? []) : []);

  return (
    <div className="flex flex-col gap-2 rounded border border-accent/50 bg-panel p-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-accent">
          Run on {serverLabel(run.attackedServer)} — {run.phase.replace("-", " ")}
        </span>
      </div>

      {iceCard?.code && script?.subroutines && script.subroutines.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-wide text-[#9aa3b8]">{getCard(iceCard.code as CardCode).title}'s subroutines</span>
          <ul className="flex flex-col gap-1">
            {script.subroutines.map((sub, i) => (
              <li key={i} className="flex items-center gap-2 text-xs">
                <span aria-hidden>{broken.has(i) ? "✓" : "→"}</span>
                <span className={broken.has(i) ? "text-[#7a8296] line-through" : ""}>
                  {broken.has(i) ? "Broken: " : "Unbroken: "}
                  {sub.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {iceCard?.code === null && <CardText text="Approaching unrezzed ice." className="text-xs text-[#9aa3b8]" />}

      <div className="flex flex-wrap gap-2">
        {globalActions.map((action, i) => (
          <ActionButton key={i} action={action} view={view} />
        ))}
      </div>
    </div>
  );
}

function currentIce(view: PlayerView) {
  const run = view.run;
  if (!run || run.approachIndex < 0) return null;
  const server = view.corp.servers[run.attackedServer];
  return server?.ice[run.approachIndex] ?? null;
}

function ActionButton({ action, view }: { action: Action; view: PlayerView }) {
  return (
    <button
      type="button"
      className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-accent"
      onClick={() => dispatchAction(action)}
    >
      {describeAction(view, action)}
    </button>
  );
}

function dispatchAction(action: Action): void {
  useGameStore.getState().requestAction(action);
}
