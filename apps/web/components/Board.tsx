"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { isRemoteId, type Action, type InstanceId, type PlayerView, type ServerId, type Side } from "@netrunner/engine";
import type { CSSProperties } from "react";
import { breakerStrength } from "../lib/labels";
import { BOARD_CARD_MAX, BOARD_CARD_MIN, fitCardWidth, rigSize, serverRowSize, type ServerColumnShape } from "../lib/tableLayout";
import { useElementSize } from "../lib/useElementSize";
import { CardView } from "./CardView";
import { STAGE_WIDTH } from "./EncounterStage";
import { ServerTile } from "./ServerTile";

function orderedServerIds(view: PlayerView): ServerId[] {
  const ids = Object.keys(view.corp.servers) as ServerId[];
  const remotes = ids.filter(isRemoteId).sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)));
  return [...remotes, "hq", "rd", "archives"];
}

const CENTRAL_SERVERS: ReadonlySet<ServerId> = new Set<ServerId>(["hq", "rd", "archives"]);

/** Left padding that clears `EncounterStage` while it's up. Padding is outside the content box, so the card-fitting math automatically sees the narrower space. */
const STAGE_RESERVE = `calc(${STAGE_WIDTH} + 1.5rem)`;

interface ZoneProps {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  /** Which way the opposing player is: "down" for the zone at the top of the screen, "up" for the one at the bottom. */
  facing: "down" | "up";
  /** Slide this zone's contents right to make room for the run's center stage. */
  reserveLeft: boolean;
}

/**
 * The Corp's half of the table: every server as a column, remotes then HQ,
 * R&D and Archives, left to right (spec §10.1), centered as a group. The
 * row picks its own `--card-w` — the largest card at which every column
 * fits the half, both across and down — so the Corp's side of the table
 * shrinks as it builds up instead of scrolling.
 */
export function ServerRow({
  view,
  actions,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  facing,
  reserveLeft,
  drawAction,
}: ZoneProps & { actions: Action[]; drawAction: Action | null }) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const ids = orderedServerIds(view);
  const reserveRunButton = view.viewer === "runner";
  const columns: ServerColumnShape[] = ids.map((id) => {
    const server = view.corp.servers[id];
    return {
      uprightCount: (server?.root.length ?? 0) + (CENTRAL_SERVERS.has(id) ? 1 : 0),
      iceCount: server?.ice.length ?? 0,
    };
  });
  const cardWidth = fitCardWidth((w) => serverRowSize(columns, w, reserveRunButton), box, BOARD_CARD_MIN, BOARD_CARD_MAX);

  return (
    <div
      ref={ref}
      className={`flex h-full w-full justify-center gap-3 transition-[padding] duration-300 ${facing === "down" ? "items-start" : "items-end"}`}
      style={{ "--card-w": `${cardWidth}px`, paddingLeft: reserveLeft ? STAGE_RESERVE : 0 } as CSSProperties}
    >
      {ids.map((serverId) => (
        <ServerTile
          key={serverId}
          view={view}
          serverId={serverId}
          actions={actions}
          selectedCardId={selectedCardId}
          onSelectCard={onSelectCard}
          highlightedCardIds={highlightedCardIds}
          legalCardIds={legalCardIds}
          facing={facing}
          drawAction={serverId === "rd" ? drawAction : null}
          reserveRunButton={reserveRunButton}
        />
      ))}
    </div>
  );
}

/**
 * The Runner's half of the table: programs, hardware and resources as
 * labeled groups side by side on one row, the way the Corp's servers share
 * one row. Labels sit at the Runner's edge of the table, as `ServerTile`
 * puts server labels at the Corp's. The row sits up against the midline,
 * facing the Corp's ice, and mirrors when the Runner is the opponent at the
 * top. Empty groups take no space. Like `ServerRow`, it sizes its own cards
 * to fit (`rigSize` in lib/tableLayout.ts mirrors the gaps used here).
 */
export function RigArea({ view, selectedCardId, onSelectCard, highlightedCardIds, legalCardIds, facing, reserveLeft }: ZoneProps) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const { programs, hardware, resources } = view.runner.rig;
  const cardWidth = fitCardWidth(
    (w) => rigSize({ programs: programs.length, hardware: hardware.length, resources: resources.length }, w),
    box,
    BOARD_CARD_MIN,
    BOARD_CARD_MAX
  );
  const labelEdge = facing === "down" ? "flex-col" : "flex-col-reverse";

  const group = (label: string, ids: readonly InstanceId[]) => {
    if (ids.length === 0) return null;
    return (
      <div className={`flex ${labelEdge} items-center gap-1`}>
        <span className="h-3.5 text-[9px] uppercase leading-[14px] tracking-[0.2em] text-[#9aa3b8]/60">{label}</span>
        <div className="flex gap-1.5">
          {ids.map((id) => {
            const card = view.cards[id];
            if (!card) return null;
            // A Trojan says which ice it's on (Botulus, Tranquilizer).
            const host = card.hostedOn ? view.cards[card.hostedOn] : null;
            const hostTitle = host ? (host.code ? getCard(host.code as CardCode).title : "unrezzed ice") : null;
            return (
              <CardView
                key={id}
                card={card}
                badge={hostTitle ? `on ${hostTitle}` : null}
                strength={breakerStrength(view, id)}
                selected={selectedCardId === id}
                highlighted={highlightedCardIds.has(id)}
                legal={legalCardIds.has(id)}
                // As in `ServerTile`: a hidden card is only clickable when a prompt offers it.
                onClick={card.code === null && !legalCardIds.has(id) ? undefined : () => onSelectCard(selectedCardId === id ? null : id)}
              />
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={ref}
      className={`flex h-full w-full justify-center gap-8 transition-[padding] duration-300 ${facing === "up" ? "items-start" : "items-end"}`}
      style={{ "--card-w": `${cardWidth}px`, paddingLeft: reserveLeft ? STAGE_RESERVE : 0 } as CSSProperties}
    >
      {group("Programs", programs)}
      {group("Hardware", hardware)}
      {group("Resources", resources)}
    </div>
  );
}

/**
 * The opponent's hand as face-down cards peeking in from the top edge of
 * the screen, the way Arena shows an opponent's hand. It replaces a
 * full-height row of card backs, and the count sits underneath. Nothing in it
 * can be acted on, so it's one image named for the hand and its size, not a
 * card each.
 */
export function HandPeek({ view, side }: { view: PlayerView; side: Side }) {
  const ids = side === "corp" ? view.corp.hq : view.runner.grip;
  const hand = side === "corp" ? "Corp's hand" : "Runner's grip";
  return (
    <div
      role="img"
      aria-label={`${hand}, ${ids.length} card${ids.length === 1 ? "" : "s"}`}
      className="flex flex-col items-center gap-0.5"
      style={{ "--card-w": "var(--peek-w, 40px)" } as CSSProperties}
    >
      <div className="flex overflow-hidden" style={{ height: "calc(var(--peek-w, 40px) * 0.75)" }}>
        <div className="flex" style={{ transform: "translateY(calc(var(--peek-w, 40px) * -0.65))" }}>
          {ids.map((id, i) => {
            const card = view.cards[id];
            if (!card) return null;
            return (
              <div key={id} style={{ marginLeft: i === 0 ? 0 : "calc(var(--peek-w, 40px) * -0.45)" }}>
                <CardView card={card} zoomable={false} />
              </div>
            );
          })}
        </div>
      </div>
      <span className="text-[9px] uppercase tracking-widest text-[#9aa3b8]/80">
        {side === "corp" ? "HQ" : "Grip"} · {ids.length}
      </span>
    </div>
  );
}
