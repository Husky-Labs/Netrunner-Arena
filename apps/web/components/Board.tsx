"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { isRemoteId, type Action, type InstanceId, type PlayerView, type ServerId, type Side } from "@netrunner/engine";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { handPeekTip } from "../lib/controlTips";
import { breakerStrength } from "../lib/labels";
import {
  BOARD_CARD_MAX,
  BOARD_CARD_MIN,
  fitCardWidth,
  overflowsAtMin,
  rigSize,
  tallerAtMin,
  serverRowSize,
  type ServerColumnShape,
  type Size,
} from "../lib/tableLayout";
import { useElementSize } from "../lib/useElementSize";
import { CardView } from "./CardView";
import { ServerTile } from "./ServerTile";
import { WithTip } from "./Tip";

function orderedServerIds(view: PlayerView): ServerId[] {
  const ids = Object.keys(view.corp.servers) as ServerId[];
  const remotes = ids.filter(isRemoteId).sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)));
  return [...remotes, "hq", "rd", "archives"];
}

const CENTRAL_SERVERS: ReadonlySet<ServerId> = new Set<ServerId>(["hq", "rd", "archives"]);

interface ZoneProps {
  view: PlayerView;
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  /** Which way the opposing player is: "down" for the zone at the top of the screen, "up" for the one at the bottom. */
  facing: "down" | "up";
  /**
   * Both halves draw cards at the smaller of the widths each would pick on its own, so a card is the same size top
   * and bottom. Each half reports its own fit through `onFit`, and `cardWidthCap` is the other half's.
   */
  cardWidthCap: number;
  onFit: (cardWidth: number) => void;
}

/** The card width a half fits at, reported up for the other half, and the width it draws at under `cap`. */
function useSharedCardWidth(fitted: number, cap: number, onFit: (cardWidth: number) => void): number {
  useEffect(() => onFit(fitted), [fitted, onFit]);
  return Math.min(fitted, cap);
}

/**
 * The Corp's half of the table: every server as a column, remotes then HQ,
 * R&D and Archives, left to right (spec §10.1), centered as a group. The
 * row fits its `--card-w` — the largest card at which every column fits the
 * half, both across and down — so the Corp's side of the table shrinks as it
 * builds up instead of scrolling, and the rig's cards shrink with it. Only when even the smallest
 * cards are too wide does the row scroll sideways (`FittedRow`), keeping the
 * attacked server in view.
 */
export function ServerRow({
  view,
  actions,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  facing,
  drawAction,
  cardWidthCap,
  onFit,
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
  const measure = (w: number) => serverRowSize(columns, w, reserveRunButton);
  const cardWidth = useSharedCardWidth(fitCardWidth(measure, box, BOARD_CARD_MIN, BOARD_CARD_MAX), cardWidthCap, onFit);
  const attacked = view.run?.attackedServer ?? null;

  return (
    <FittedRow
      label="servers"
      measureRef={ref}
      box={box}
      cardWidth={cardWidth}
      overflowing={overflowsAtMin(measure, box, BOARD_CARD_MIN)}
      tall={tallerAtMin(measure, box, BOARD_CARD_MIN)}
      keepInView={attacked ? `[data-server-id="${attacked}"]` : null}
      rowClassName="gap-3"
      align={facing === "down" ? "start" : "end"}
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
    </FittedRow>
  );
}

/**
 * The Runner's half of the table: programs, hardware and resources as
 * labeled groups side by side on one row, the way the Corp's servers share
 * one row. Labels sit at the Runner's edge of the table, as `ServerTile`
 * puts server labels at the Corp's. The row sits up against the midline,
 * facing the Corp's ice, and mirrors when the Runner is the opponent at the
 * top. Empty groups take no space. Like `ServerRow`, it sizes its cards to
 * fit (`rigSize` in lib/tableLayout.ts mirrors the gaps used here), at the
 * same size as the servers' cards.
 */
export function RigArea({ view, selectedCardId, onSelectCard, highlightedCardIds, legalCardIds, facing, cardWidthCap, onFit }: ZoneProps) {
  const [ref, box] = useElementSize<HTMLDivElement>();
  const { programs, hardware, resources } = view.runner.rig;
  const measure = (w: number) => rigSize({ programs: programs.length, hardware: hardware.length, resources: resources.length }, w);
  const cardWidth = useSharedCardWidth(fitCardWidth(measure, box, BOARD_CARD_MIN, BOARD_CARD_MAX), cardWidthCap, onFit);
  const labelEdge = facing === "down" ? "flex-col" : "flex-col-reverse";

  const group = (label: string, ids: readonly InstanceId[]) => {
    if (ids.length === 0) return null;
    return (
      <div className={`flex ${labelEdge} items-center gap-1`}>
        <span className="h-3.5 text-[9px] uppercase leading-[14px] tracking-[0.2em] text-fg-muted/60">{label}</span>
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
    <FittedRow
      label="rig"
      measureRef={ref}
      box={box}
      cardWidth={cardWidth}
      overflowing={overflowsAtMin(measure, box, BOARD_CARD_MIN)}
      tall={tallerAtMin(measure, box, BOARD_CARD_MIN)}
      keepInView={null}
      rowClassName="gap-8"
      align={facing === "up" ? "start" : "end"}
    >
      {group("Programs", programs)}
      {group("Hardware", hardware)}
      {group("Resources", resources)}
    </FittedRow>
  );
}

const scrollBehavior = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * The frame both halves' rows sit in, centered. It passes `--card-w` down.
 * Its inner box is the one measured, so padding narrows the space the cards
 * fit into.
 *
 * Cards shrink to fit, but on a narrow window even the smallest can leave a
 * row too wide (a phone). Then, and only
 * then, the row scrolls sideways inside itself, never the page: a fade and a
 * ‹ › button mark each side with more, and `keepInView` (the attacked server)
 * is scrolled to whenever it or the row's size changes. The row is centered
 * with auto margins rather than `justify-center`, which would push an
 * overflowing row's left end out of reach.
 *
 * Likewise on a short window (a phone on its side) a server with ice can be
 * taller than its half even with the smallest cards. Then the row scrolls
 * down inside the half instead of spilling over the other half, which is
 * drawn on top and would swallow taps on the Run buttons (issue #14).
 * `ServerTile` pins each Run button to the half's Runner-facing edge.
 */
function FittedRow({
  label,
  measureRef,
  box,
  cardWidth,
  overflowing,
  tall,
  keepInView,
  rowClassName,
  align,
  children,
}: {
  /** What the scroll buttons say they scroll: "Scroll servers right". */
  label: string;
  measureRef: (element: HTMLDivElement | null) => void;
  box: Size;
  cardWidth: number;
  overflowing: boolean;
  /** Too tall for its half even with the smallest cards (`tallerAtMin`): the row scrolls down inside the half. */
  tall: boolean;
  /** A selector for something in the row to keep scrolled into view. */
  keepInView: string | null;
  rowClassName: string;
  /** Which edge of the half the row sits against: the midline's, or the table edge's. */
  align: "start" | "end";
  children: ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const setScroller = useCallback(
    (element: HTMLDivElement | null) => {
      scrollerRef.current = element;
      measureRef(element);
    },
    [measureRef]
  );
  const [more, setMore] = useState({ left: false, right: false });

  const updateMore = useCallback(() => {
    const el = scrollerRef.current;
    const next = el && overflowing ? { left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 } : { left: false, right: false };
    setMore((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
  }, [overflowing]);
  // After every render too: cards come and go without a scroll event.
  useEffect(updateMore);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !overflowing || !keepInView) return;
    const target = el.querySelector(keepInView);
    if (!target) return;
    const viewport = el.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const delta = rect.left < viewport.left ? rect.left - viewport.left : rect.right > viewport.right ? rect.right - viewport.right : 0;
    if (delta !== 0) el.scrollLeft += delta;
  }, [keepInView, overflowing, box.width]);

  // A tall row is top-aligned so all of it can be scrolled to; one that sits against the bottom edge starts scrolled there.
  useEffect(() => {
    const el = scrollerRef.current;
    if (el && tall && align === "end") el.scrollTop = el.scrollHeight;
  }, [tall, align, box.height]);

  const scroll = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: scrollBehavior() });
  };

  return (
    <div className="h-full w-full" style={{ "--card-w": `${cardWidth}px` } as CSSProperties}>
      <div className="relative h-full w-full">
        <div
          ref={setScroller}
          onScroll={updateMore}
          className={`h-full w-full ${
            tall
              ? `${overflowing ? "overflow-x-auto" : "overflow-x-hidden"} overflow-y-auto overscroll-contain [scrollbar-width:thin]`
              : overflowing
                ? "overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:thin]"
                : ""
          }`}
        >
          {/* A tall row grows to its tallest column and stretches the rest to match, so every column's sticky Run button rests on the same edge. */}
          <div
            className={`mx-auto flex w-max ${tall ? "min-h-full items-stretch" : `h-full ${align === "start" ? "items-start" : "items-end"}`} ${rowClassName}`}
          >
            {children}
          </div>
        </div>
        {more.left && <ScrollHint side="left" label={`Scroll ${label} left`} onClick={() => scroll(-1)} />}
        {more.right && <ScrollHint side="right" label={`Scroll ${label} right`} onClick={() => scroll(1)} />}
      </div>
    </div>
  );
}

/** A fade over one end of a scrolling row, with a round button that scrolls it. */
function ScrollHint({ side, label, onClick }: { side: "left" | "right"; label: string; onClick: () => void }) {
  return (
    <div
      className={`pointer-events-none absolute inset-y-0 z-[14] flex w-12 items-center from-ink/90 to-transparent ${
        side === "left" ? "left-0 justify-start bg-gradient-to-r" : "right-0 justify-end bg-gradient-to-l"
      }`}
    >
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onClick}
        className="focus-ring pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-line bg-ink/85 text-lg leading-none text-fg-muted shadow-lg hover:border-accent hover:text-accent"
      >
        <span aria-hidden>{side === "left" ? "‹" : "›"}</span>
      </button>
    </div>
  );
}

/**
 * The opponent's hand as face-down cards peeking in from the top edge of
 * the screen, the way Arena shows an opponent's hand. It replaces a
 * full-height row of card backs, and the count sits underneath. Nothing in it
 * can be acted on, so it's one image named for the hand and its size, not a
 * card each. It's a tab stop, and takes the pointer (its wrapper on the page
 * lets clicks through), for its tip.
 */
export function HandPeek({ view, side }: { view: PlayerView; side: Side }) {
  const ids = side === "corp" ? view.corp.hq : view.runner.grip;
  const hand = side === "corp" ? "Corp's hand" : "Runner's grip";
  return (
    <WithTip tip={handPeekTip(view, side)} placement="bottom">
      {(anchor) => (
        <div
          {...anchor}
          role="img"
          tabIndex={0}
          aria-label={`${hand}, ${ids.length} card${ids.length === 1 ? "" : "s"}`}
          className="focus-ring pointer-events-auto flex flex-col items-center gap-0.5 rounded-sm"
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
          <span className="text-[9px] uppercase tracking-widest text-fg-muted/80">
            {side === "corp" ? "HQ" : "Grip"} · {ids.length}
          </span>
        </div>
      )}
    </WithTip>
  );
}
