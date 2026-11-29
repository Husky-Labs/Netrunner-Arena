"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, PlayerView, RunPhase } from "@netrunner/engine";
import { globalActions } from "../lib/actionMatch";
import { actionTip, runStepTip } from "../lib/controlTips";
import { describeAction, serverLabel } from "../lib/labels";
import { approachOrder, cameraPosition, trackState } from "../lib/runCamera";
import { useGameStore } from "../lib/store";
import { useElementSize } from "../lib/useElementSize";
import { BigButton, SmallButton } from "./ControlButtons";
import { EncounterView } from "./EncounterView";
import { RunRig } from "./RunRig";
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
          className="focus-ring flex items-center gap-1 rounded-sm text-[10px] uppercase tracking-wide text-fg-faint"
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
              state === "current" ? "font-semibold text-fg" : state === "passed" ? "text-fg-muted" : "text-fg-faint"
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

/** Room under the tunnel's gate card for its name or the Corp's Rez button, kept clear of the side panel when that sits under the tunnel. */
const GATE_LABEL_ROOM = 56;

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
 * with Jack out and anything else as small ones beside it. While the Corp can
 * rez, the rez buttons on the tunnel's cards are the big decision, so not
 * rezzing is a small button. Hidden while
 * subroutines are being revealed, since `EncounterView` shows that reveal's
 * skip control instead.
 */
function RunControls({ view, actions }: { view: PlayerView; actions: Action[] }) {
  const resolvingIceId = useGameStore((s) => s.resolvingIceId);
  if (resolvingIceId) return null;
  const all = globalActions(actions);
  const canRez = actions.some((a) => a.type === "rez");
  const primary = all.find((a) => PRIMARY_RUN_ACTIONS.has(a.type) && !(canRez && a.type === "no-rez")) ?? null;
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
              {action.type === "no-rez" ? (shortLabel(view, action)?.title ?? describeAction(view, action)) : describeAction(view, action)}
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
      <span className="text-xs uppercase tracking-wide text-fg-muted">{heading}</span>
      <span className="text-xs text-fg-muted">{text}</span>
    </div>
  );
}

/**
 * A run, shown as a journey into the attacked server (#109; spec §10.3
 * "Encounter UI"). While any run is on, the scene takes over the table
 * between the two bands: a dim, blurred backdrop over the whole window, and
 * over the table's two halves the server as a tunnel of ice (`RunTunnel`),
 * with a track of how far in the run is and the step strip above it, the
 * current ice's subroutines beside it, and the Runner's rig row (`RunRig`)
 * along the bottom. The bands stay on top, so both readouts, your hand, the
 * menus, the turn controls (the AI's Skip), prompts and tips keep working.
 *
 * It stays up for the whole run, including while the AI decides something,
 * so it doesn't blink away and back. `actions` is empty then: everything
 * still shows, but nothing to press. When the human decides, the rig row has
 * the breakers' buttons and the footer the controls that move the run
 * forward. The Corp's rez buttons are on the cards in the tunnel.
 *
 * `reserveRight` keeps the footer clear of the piles and turn controls in
 * the bottom-right corner. On a `compact` table (a phone held upright) the
 * panel spans the width under the tunnel instead of standing at its side,
 * and the gates stand in what's left above it.
 */
export function RunScene({
  view,
  actions,
  reserveRight,
  compact = false,
  fromTop = false,
}: {
  view: PlayerView;
  actions: Action[];
  reserveRight: number;
  compact?: boolean;
  /** Cover the top band's row too, for a short window; `page.tsx` hides the band meanwhile. */
  fromTop?: boolean;
}) {
  const [footerRef, footerSize] = useElementSize<HTMLDivElement>();
  const [panelRef, panelSize] = useElementSize<HTMLDivElement>();
  const run = view.run;
  if (!run) return null;
  const server = serverLabel(run.attackedServer);
  const atIce = run.phase === "approach-ice" || run.phase === "encounter-ice";

  return (
    <>
      <div className="run-backdrop-enter pointer-events-none fixed inset-0 z-run-backdrop bg-ink/90 backdrop-blur-md" aria-hidden />
      {/* Absolute over the table's rows, not a grid item: an in-flow item there
          would push the table's halves into a second column and squeeze the
          board, your hand and the controls. */}
      <section
        aria-label={`Run on ${server}`}
        className={`run-scene-enter absolute inset-0 z-run-scene col-start-1 row-end-5 flex min-h-0 flex-col gap-2 px-3 py-2 ${fromTop ? "row-start-1" : "row-start-2"}`}
      >
        <div className="flex flex-shrink-0 flex-wrap items-start gap-x-6 gap-y-2">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-[0.12em] text-fg-faint">Run on</span>
            <span className="text-lg font-semibold leading-tight text-accent">{server}</span>
          </div>
          <IceTrack view={view} />
          <div className="ml-auto">
            <FlowStrip view={view} phase={run.phase} />
          </div>
        </div>

        {/* The tunnel fills the whole stage, behind the side panel and the
            footer, so the ice stands mid-screen. The overlay above it only
            takes the pointer on its own panels, leaving the gates hoverable. */}
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0">
            <RunTunnel view={view} actions={actions} reserveBottom={footerSize.height + (compact ? panelSize.height + GATE_LABEL_ROOM : 0)} />
          </div>
          <div className="pointer-events-none relative flex h-full flex-col">
            <div className={`flex min-h-0 flex-1 justify-end py-2 ${compact ? "items-end" : "items-center"}`}>
              <div
                ref={panelRef}
                className={`pointer-events-auto flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-panel/85 p-3 text-sm shadow-[0_10px_40px_rgba(0,0,0,0.5)] backdrop-blur-sm ${
                  compact ? "max-h-[45%] w-full" : "max-h-full w-[min(24rem,38%)]"
                }`}
              >
                {atIce ? <EncounterView view={view} /> : <PhaseNote view={view} />}
              </div>
            </div>
            <div
              ref={footerRef}
              className={`flex flex-shrink-0 items-end ${compact ? "flex-wrap justify-end gap-2" : "gap-4"}`}
              style={{ paddingRight: reserveRight }}
            >
              <div className={`pointer-events-auto min-w-0 ${compact ? "basis-full" : "flex-1"}`}>
                <RunRig view={view} actions={actions} />
              </div>
              <div className="pointer-events-auto">
                <RunControls view={view} actions={actions} />
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
