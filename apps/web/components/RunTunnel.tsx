"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { PlayerView, ServerId } from "@netrunner/engine";
import type { CSSProperties } from "react";
import { serverLabel } from "../lib/labels";
import { approachOrder, cameraPosition, gateCardWidth, gatePose, gateTransform } from "../lib/runCamera";
import { CARD_ASPECT } from "../lib/tableLayout";
import { useElementSize } from "../lib/useElementSize";
import { CardView } from "./CardView";

/** How far along a gate `RunTunnel` moves the floor per step, so the grid slides toward you as the camera moves in. */
const FLOOR_STEP = 450;

/** What the far end of the tunnel is, under the server's name. */
function serverDetail(view: PlayerView, serverId: ServerId): string {
  if (serverId === "hq") return "The Corp's hand";
  if (serverId === "rd") return "The Corp's deck";
  if (serverId === "archives") return "The Corp's discard pile";
  const rootCount = view.corp.servers[serverId]?.root.length ?? 0;
  return rootCount === 0 ? "Nothing in the root" : `${rootCount} card${rootCount === 1 ? "" : "s"} in the root`;
}

/**
 * The attacked server as a tunnel (#109): its ice stands as gates in the
 * order the run meets it, outermost nearest, with the server at the far end.
 * The camera (`lib/runCamera.ts`) follows the engine's run: the gate being
 * approached or encountered stands flat and large, the ones ahead recede up
 * and back, and a passed gate drops away as Movement carries the camera to
 * the next. The floor's grid slides with it. Every move is a CSS transition,
 * so reduced motion (globals.css) turns them into cuts.
 *
 * The gates are the run's own cards (`CardView`), so a rez shows the card
 * the moment the engine reveals it. Gates other than the one being faced can
 * be hovered to see them large.
 */
export function RunTunnel({ view }: { view: PlayerView }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const run = view.run;
  if (!run) return null;

  const serverId = run.attackedServer;
  const order = approachOrder(view.corp.servers[serverId]?.ice ?? []);
  const position = cameraPosition(run, order.length);
  const width = gateCardWidth(box);
  const height = width * CARD_ASPECT;
  // The gate being faced stands a little left of center, leaving room for the ice ahead to show to its right.
  const gateStyle = (index: number): CSSProperties => {
    const pose = gatePose(index - position);
    return {
      left: `calc(40% - ${width / 2}px)`,
      top: `calc(50% - ${height / 2}px)`,
      transform: gateTransform(pose),
      opacity: pose.opacity,
      filter: pose.brightness < 1 ? `brightness(${pose.brightness})` : undefined,
      zIndex: 100 - index,
    };
  };
  const gateClass = "absolute transition-[transform,opacity,filter] duration-1000 ease-[cubic-bezier(.2,.7,.2,1)]";
  const faced = (index: number) => index === position;

  return (
    <div
      ref={ref}
      className="relative h-full w-full overflow-hidden [perspective-origin:40%_20%] [perspective:1100px]"
      style={{ "--stage-card-w": `${width}px` } as CSSProperties}
    >
      <div className="run-floor" style={{ backgroundPositionY: `${position * FLOOR_STEP}px` }} aria-hidden />
      <ol className="absolute inset-0 [transform-style:preserve-3d]" aria-label={`Ice protecting ${serverLabel(serverId)}, outermost first`}>
        {order.map((iceId, index) => {
          const card = view.cards[iceId];
          if (!card) return null;
          const title = card.code ? getCard(card.code as CardCode).title : "Unrezzed ice";
          return (
            <li key={iceId} className={gateClass} style={gateStyle(index)}>
              <div
                className={`rounded-md transition-shadow duration-300 ${
                  faced(index) ? "shadow-[0_0_0_1px_rgba(0,209,255,0.55),0_0_48px_rgba(0,209,255,0.3),0_24px_48px_rgba(0,0,0,0.6)]" : ""
                }`}
              >
                <CardView card={card} size="stage" zoomable={!faced(index)} />
              </div>
              <span className="absolute inset-x-0 top-full mt-2 whitespace-nowrap text-center text-xs text-[#9aa3b8]" aria-hidden>
                {title}
              </span>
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
            <span className="text-xs text-[#9aa3b8]">{serverDetail(view, serverId)}</span>
          </div>
        </li>
      </ol>
    </div>
  );
}
