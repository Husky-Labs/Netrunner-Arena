"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, InstanceId, PlayerView, RunPhase } from "@netrunner/engine";
import { globalActions } from "../lib/actionMatch";
import { actionTip, runStepTip } from "../lib/controlTips";
import { describeAction, serverLabel } from "../lib/labels";
import { approachOrder, cameraPosition, trackState } from "../lib/runCamera";
import { useGameStore } from "../lib/store";
import { BigButton, SmallButton } from "./ControlButtons";
import { EncounterView } from "./EncounterView";
import { RunTunnel } from "./RunTunnel";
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
            <span
              key={step.phase}
              className={`rounded-full border px-2 py-0.5 ${i === activeIndex ? "border-accent/50 bg-accent/10 font-semibold text-accent" : "border-transparent"}`}
            >
              {step.label}
            </span>
          ))}
        </div>
      )}
    </WithTip>
  );
}

/**
 * How far into the server the run is: a stop for each piece of ice in the
 * order the run meets it, then the server. Rezzed ice is named; the stop the
 * camera is at is lit, and the ones behind it are filled in.
 */
function IceTrack({ view }: { view: PlayerView }) {
  const run = view.run;
  if (!run) return null;
  const order = approachOrder(view.corp.servers[run.attackedServer]?.ice ?? []);
  const position = cameraPosition(run, order.length);
  const stops = [
    ...order.map((id) => {
      const code = view.cards[id]?.code;
      return { key: id as string, label: code ? getCard(code as CardCode).title : "Ice", isServer: false };
    }),
    { key: "server", label: serverLabel(run.attackedServer), isServer: true },
  ];
  return (
    <ol className="flex items-start" aria-label="How far into the server the run is">
      {stops.map((stop, i) => {
        const state = trackState(i, position);
        return (
          <li
            key={stop.key}
            aria-current={state === "current" ? "step" : undefined}
            className={`relative flex min-w-[4.5rem] flex-col items-center gap-1 text-[11px] ${
              state === "current" ? "font-semibold text-[#e7e9ee]" : state === "passed" ? "text-[#9aa3b8]" : "text-[#7a8296]"
            }`}
          >
            {i > 0 && (
              <span
                className={`absolute right-1/2 top-[6px] -z-10 h-0.5 w-full transition-colors duration-500 ${state === "ahead" ? "bg-line" : "bg-runner-blue"}`}
                aria-hidden
              />
            )}
            <span
              className={`h-3.5 w-3.5 border-2 transition-colors duration-500 ${stop.isServer ? "rounded-[3px]" : "rounded-full"} ${
                state === "current"
                  ? "border-accent bg-accent shadow-[0_0_0_4px_rgba(224,167,46,0.25)]"
                  : state === "passed"
                    ? "border-runner-blue bg-runner-blue"
                    : "border-line bg-ink"
              }`}
              aria-hidden
            />
            <span className="max-w-[6rem] truncate">{stop.label}</span>
            <span className="sr-only">{state === "current" ? "(here)" : state === "passed" ? "(passed)" : "(ahead)"}</span>
          </li>
        );
      })}
    </ol>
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
 * The scene's footer: Continue, Don't rez or Let them in as the big button,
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
    <div className="flex flex-wrap items-center justify-end gap-2">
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
              className="min-w-[11rem]"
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

/** What the side panel says outside an ice: between ice, at the server, and during the breach. */
function PhaseNote({ view }: { view: PlayerView }) {
  const run = view.run;
  if (!run) return null;
  const server = serverLabel(run.attackedServer);
  const who = view.viewer === "runner" ? "you" : "the Runner";
  let heading: string;
  let text: string;
  switch (run.phase) {
    case "movement":
      heading = "Movement";
      text =
        run.approachIndex > 0
          ? `Past this ice. ${run.approachIndex} more piece${run.approachIndex === 1 ? "" : "s"} of ice between ${who} and ${server}.`
          : `No ice left between ${who} and ${server}.`;
      break;
    case "approach-server":
      heading = `Approaching ${server}`;
      text = view.viewer === "corp" ? `The Runner is approaching ${server}. Rez cards in its root now, or let them in.` : `Approaching ${server}…`;
      break;
    case "success":
      heading = "Breach";
      text = "Breach in progress — resolving access…";
      break;
    default:
      return null;
  }
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-[#9aa3b8]">{heading}</span>
      <span className="text-xs text-[#9aa3b8]">{text}</span>
    </div>
  );
}

/**
 * A run, shown as a journey into the attacked server (#109; spec §10.3
 * "Encounter UI"). While any run is on, the scene takes over the table
 * between the two bands: a dim, blurred backdrop over the whole window, and
 * over the table's two halves the server as a tunnel of ice (`RunTunnel`),
 * with a track of how far in the run is and the step strip above it. The
 * bands stay on top, so both readouts, your hand, the menus, the turn
 * controls (the AI's Skip), prompts and tips keep working.
 *
 * It stays up for the whole run, including while the AI decides something,
 * so it doesn't blink away and back. `actions` is empty then: the side panel
 * still shows the ice and its subroutines, but nothing to press. When the
 * human decides, the panel has the breakers' buttons (`EncounterView`) and
 * the footer the controls that move the run forward. The Corp's rez choices
 * sit in the header.
 *
 * `reserveRight` keeps the footer clear of the piles and turn controls in
 * the bottom-right corner.
 */
export function RunScene({
  view,
  actions,
  selectedCardId,
  onSelectCard,
  reserveRight,
}: {
  view: PlayerView;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  reserveRight: number;
}) {
  const run = view.run;
  if (!run) return null;
  const server = serverLabel(run.attackedServer);
  const atIce = run.phase === "approach-ice" || run.phase === "encounter-ice";

  return (
    <>
      <div className="run-scene-enter pointer-events-none fixed inset-0 z-[22] bg-ink/60 backdrop-blur-[3px]" aria-hidden />
      {/* Absolute over the table's rows, not a grid item: an in-flow item there
          would push the table's halves into a second column and squeeze the
          board, your hand and the controls. */}
      <section
        aria-label={`Run on ${server}`}
        className="run-scene-enter absolute inset-0 z-[24] col-start-1 row-start-2 row-end-5 flex min-h-0 flex-col gap-2 px-3 py-2"
      >
        <div className="flex flex-shrink-0 flex-wrap items-start gap-x-6 gap-y-2">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-[0.12em] text-[#7a8296]">Run on</span>
            <span className="text-lg font-semibold leading-tight text-accent">{server}</span>
          </div>
          <IceTrack view={view} />
          <div className="ml-auto">
            <FlowStrip view={view} phase={run.phase} />
          </div>
        </div>
        {view.viewer === "corp" && <RezOptions view={view} actions={actions} />}

        <div className="flex min-h-0 flex-1 gap-4">
          <div className="min-h-0 min-w-0 flex-1">
            <RunTunnel view={view} />
          </div>
          <div className="flex min-h-0 w-[min(24rem,38%)] flex-shrink-0 flex-col justify-center">
            <div className="flex max-h-full min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-panel/85 p-3 text-sm shadow-[0_10px_40px_rgba(0,0,0,0.5)] backdrop-blur-sm">
              {atIce ? <EncounterView view={view} actions={actions} selectedCardId={selectedCardId} onSelectCard={onSelectCard} /> : <PhaseNote view={view} />}
            </div>
          </div>
        </div>

        <div className="flex-shrink-0" style={{ paddingRight: reserveRight }}>
          <RunControls view={view} actions={actions} />
        </div>
      </section>
    </>
  );
}
