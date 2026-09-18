"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, InstanceId, PlayerView, RedactedCard, ServerId } from "@netrunner/engine";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { hoverCard, unhoverCard } from "../lib/cardHover";
import { actionTip } from "../lib/controlTips";
import { describeAction, serverLabel } from "../lib/labels";
import { approachOrder, cameraPosition, GATE_MOVE_MS, gateCardWidth, gatePose, gateTransform } from "../lib/runCamera";
import { GATE_RISE_STAGGER_MS, SCENE_DELAY_MS, sceneEntryMs } from "../lib/runZoom";
import { useGameStore } from "../lib/store";
import { CARD_ASPECT } from "../lib/tableLayout";
import { useElementSize } from "../lib/useElementSize";
import { cardImageUrl, CardView } from "./CardView";
import { WithTip } from "./Tip";

/** How far along a gate `RunTunnel` moves the floor per step, so the grid slides toward you as the camera moves in. */
const FLOOR_STEP = 450;

/** Where across the tunnel the gate being faced stands. The floor's glowing line (globals.css) is drawn under it. */
const GATE_X = 0.45;

type RezAction = Extract<Action, { type: "rez" }>;

/** What the far end of the tunnel is, under the server's name. */
function serverDetail(view: PlayerView, serverId: ServerId): string {
  if (serverId === "hq") return "The Corp's hand";
  if (serverId === "rd") return "The Corp's deck";
  if (serverId === "archives") return "The Corp's discard pile";
  const rootCount = view.corp.servers[serverId]?.root.length ?? 0;
  return rootCount === 0 ? "Nothing in the root" : `${rootCount} card${rootCount === 1 ? "" : "s"} in the root`;
}

/**
 * Starts loading the attacked server's card images as the run begins, so a
 * card the Corp rezzes mid-run shows its art at once rather than an empty
 * frame while it loads. It reads the full state, since the Runner's view
 * hides which ice it is; nothing is shown, the browser only caches the images.
 */
function usePreloadServerImages(serverId: ServerId) {
  useEffect(() => {
    const state = useGameStore.getState().gameState;
    const server = state?.corp.servers[serverId];
    if (!state || !server) return;
    for (const id of [...server.ice, ...server.root]) {
      const code = state.cards[id]?.code;
      if (code) new Image().src = cardImageUrl(code as CardCode);
    }
  }, [serverId]);
}

/** Where each gate starts as the scene opens: down below, lying on its side and small, to rise out of the table into the tunnel. */
const RISE_FROM = "translate3d(0, 55vh, 0) rotateZ(90deg) scale(0.3)";

type Entry = "below" | "rising" | "done";

/**
 * The gates' entrance: they start `below`, then rise in turn, outermost
 * first, as the run scene fades in, and are `done` once the last is in place.
 * Reduced motion skips straight to done.
 */
function useGateEntry(gateCount: number): Entry {
  const [entry, setEntry] = useState<Entry>(() =>
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "done" : "below"
  );
  const initialCount = useRef(gateCount);
  useEffect(() => {
    if (entry !== "below") return;
    // Two frames, so the browser has drawn them below before they move.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setEntry("rising"));
    });
    return () => cancelAnimationFrame(frame);
  }, [entry]);
  useEffect(() => {
    if (entry !== "rising") return;
    const timer = setTimeout(() => setEntry("done"), sceneEntryMs(initialCount.current, GATE_MOVE_MS));
    return () => clearTimeout(timer);
  }, [entry]);
  return entry;
}

/** The Corp's rez button, on the card it rezzes: large and in the Corp's red, the decision the moment is about. */
function RezButton({ view, action }: { view: PlayerView; action: RezAction }) {
  const store = useGameStore.getState;
  return (
    <WithTip tip={actionTip(view, action)} placement="bottom">
      {(anchor) => (
        <button
          {...anchor}
          type="button"
          className="focus-ring whitespace-nowrap rounded-full border-2 border-corp-red bg-ink/90 px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-corp-red shadow-[0_0_22px_rgba(255,59,56,0.35)] hover:bg-corp-red/15"
          onClick={() => store().requestAction(action)}
          onMouseEnter={() => hoverCard(action.cardId)}
          onMouseLeave={() => unhoverCard(action.cardId)}
        >
          {describeAction(view, action)}
        </button>
      )}
    </WithTip>
  );
}

/** A gate's card. When it's rezzed while on screen it turns over: the back swings away edge-on and the face swings in. */
function GateCard({ card, zoomable }: { card: RedactedCard; zoomable: boolean }) {
  const shownCode = useRef(card.code);
  const [flipping, setFlipping] = useState(false);
  useEffect(() => {
    if (shownCode.current === null && card.code !== null) setFlipping(true);
    shownCode.current = card.code;
  }, [card.code]);
  return (
    <div className={flipping ? "gate-flip" : undefined} onAnimationEnd={() => setFlipping(false)}>
      <CardView card={card} size="stage" zoomable={zoomable} />
    </div>
  );
}

/**
 * The attacked server as a tunnel (#109): its ice stands as gates in the
 * order the run meets it, outermost nearest, with the server at the far end.
 * The camera (`lib/runCamera.ts`) follows the engine's run: the gate being
 * approached or encountered stands flat and large, the ones ahead recede up,
 * right and back, clear of the gate in front, and a passed gate drops away as
 * Movement carries the camera to the next. The floor's grid slides with it.
 * As the scene opens, the gates rise into place one after another.
 * Every move is a CSS transition, so reduced motion (globals.css) turns them
 * into cuts.
 *
 * The gates are the run's own cards (`CardView`), so a rez shows the card
 * the moment the engine reveals it, turning it over. When the Corp can rez,
 * the button is on the card: under the gate being approached, or on the
 * server for cards in its root. Gates other than the one being faced can be
 * hovered to see them large.
 *
 * It fills the run scene's whole stage, floor included, with the side panel
 * and footer over it. The gates stand in the part above the footer
 * (`reserveBottom` px tall at the bottom), a little left of center.
 */
export function RunTunnel({ view, actions, reserveBottom }: { view: PlayerView; actions: Action[]; reserveBottom: number }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const serverId = view.run?.attackedServer ?? "hq";
  usePreloadServerImages(serverId);
  const entry = useGateEntry(view.corp.servers[serverId]?.ice.length ?? 0);
  const run = view.run;
  if (!run) return null;

  const order = approachOrder(view.corp.servers[serverId]?.ice ?? []);
  const position = cameraPosition(run, order.length);
  // The room the gates stand in: everything above the footer.
  const room = { width: box.width, height: Math.max(0, box.height - reserveBottom) };
  const width = gateCardWidth(room);
  const height = width * CARD_ASPECT;
  const rezzes = view.viewer === "corp" ? actions.filter((a): a is RezAction => a.type === "rez") : [];
  const rezFor = (id: InstanceId) => rezzes.find((a) => a.cardId === id) ?? null;
  const rootRezzes = rezzes.filter((a) => !order.includes(a.cardId));
  // The gate being faced stands a little left of center, leaving room for the ice ahead to show up and to its right.
  const gateStyle = (index: number): CSSProperties => {
    const pose = gatePose(index - position);
    if (entry === "below")
      return { left: `calc(${GATE_X * 100}% - ${width / 2}px)`, top: room.height * 0.56 - height / 2, transform: RISE_FROM, opacity: 0, transition: "none" };
    return {
      left: `calc(${GATE_X * 100}% - ${width / 2}px)`,
      top: room.height * 0.56 - height / 2,
      transform: gateTransform(pose),
      transitionDuration: `${GATE_MOVE_MS}ms`,
      transitionDelay: entry === "rising" ? `${SCENE_DELAY_MS + index * GATE_RISE_STAGGER_MS}ms` : undefined,
      opacity: pose.opacity,
      filter: pose.brightness < 1 ? `brightness(${pose.brightness})` : undefined,
      zIndex: 100 - index,
    };
  };
  const gateClass = "absolute transition-[transform,opacity,filter] ease-[cubic-bezier(.2,.7,.2,1)]";
  const faced = (index: number) => index === position;

  return (
    <div
      ref={ref}
      className="relative h-full w-full overflow-hidden [perspective:1100px]"
      style={{ "--stage-card-w": `${width}px`, perspectiveOrigin: `${GATE_X * 100}% ${room.height * 0.2}px` } as CSSProperties}
    >
      <div className="run-floor" style={{ backgroundPositionY: `${position * FLOOR_STEP}px` }} aria-hidden />
      <ol className="absolute inset-0 [transform-style:preserve-3d]" aria-label={`Ice protecting ${serverLabel(serverId)}, outermost first`}>
        {order.map((iceId, index) => {
          const card = view.cards[iceId];
          if (!card) return null;
          const title = card.code ? getCard(card.code as CardCode).title : "Unrezzed ice";
          const rez = faced(index) ? rezFor(iceId) : null;
          return (
            <li key={iceId} className={gateClass} style={gateStyle(index)}>
              <div
                className={`rounded-md transition-shadow duration-300 ${
                  rez
                    ? "shadow-[0_0_0_1px_rgba(255,59,56,0.6),0_0_48px_rgba(255,59,56,0.3),0_24px_48px_rgba(0,0,0,0.6)]"
                    : faced(index)
                      ? "shadow-[0_0_0_1px_rgba(0,209,255,0.55),0_0_48px_rgba(0,209,255,0.3),0_24px_48px_rgba(0,0,0,0.6)]"
                      : "shadow-[0_0_0_2px_rgba(0,209,255,0.35)]"
                }`}
              >
                <GateCard card={card} zoomable={!faced(index) || rez !== null} />
              </div>
              {rez ? (
                <div className="absolute left-1/2 top-full mt-2 -translate-x-1/2">
                  <RezButton view={view} action={rez} />
                </div>
              ) : (
                <span className="absolute inset-x-0 top-full mt-2 whitespace-nowrap text-center text-xs text-fg-muted" aria-hidden>
                  {title}
                </span>
              )}
            </li>
          );
        })}
        <li className={gateClass} style={gateStyle(order.length)}>
          <div
            className={`flex aspect-[300/419] w-[var(--stage-card-w)] flex-col items-center justify-center gap-1 rounded-md border bg-panel/85 p-3 text-center ${
              faced(order.length) ? "border-accent shadow-[0_0_48px_rgba(224,167,46,0.3)]" : "border-accent/40"
            }`}
          >
            <span className="text-lg font-semibold text-accent">{serverLabel(serverId)}</span>
            <span className="text-xs text-fg-muted">{serverDetail(view, serverId)}</span>
            {faced(order.length) && rootRezzes.length > 0 && (
              <div className="mt-2 flex flex-col items-center gap-2">
                {rootRezzes.map((action) => (
                  <RezButton key={action.cardId} view={view} action={action} />
                ))}
              </div>
            )}
          </div>
        </li>
      </ol>
    </div>
  );
}
