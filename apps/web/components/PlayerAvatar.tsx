"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { AGENDA_POINTS_TO_WIN, type Action, type InstanceId, type PlayerView, type Side } from "@netrunner/engine";
import type { CSSProperties, ReactNode } from "react";
import {
  BASE_CLICKS,
  agendaTip,
  badPublicityTip,
  clicksTip,
  creditsTip,
  linkTip,
  memoryTip,
  runCreditsTip,
  scoredAgendaTip,
  tagsTip,
  type GlossaryId,
} from "../lib/glossary";
import { cardPointerHandlers, hoverCard, unhoverCard } from "../lib/cardHover";
import { joinHandlers } from "../lib/touch";
import { scoresInFlight } from "../lib/runBeats";
import { useGameStore } from "../lib/store";
import { readoutCssVars, type ReadoutMetrics } from "../lib/tableLayout";
import { useTip, type TipPlacement } from "./Tip";

const SIDE_STYLE: Record<Side, { text: string; ring: string; tile: string; label: string; pip: string }> = {
  corp: {
    text: "text-corp-red",
    ring: "border-corp-red/70",
    tile: "border-corp-red/30 bg-corp-red/[0.07]",
    label: "text-corp-red/80",
    pip: "border-corp-red bg-corp-red",
  },
  runner: {
    text: "text-runner-blue",
    ring: "border-runner-blue/70",
    tile: "border-runner-blue/30 bg-runner-blue/[0.07]",
    label: "text-runner-blue/80",
    pip: "border-runner-blue bg-runner-blue",
  },
};

/** More scored agendas than this and all but the first two collapse into a "+N" chip, so the score line never wraps. */
const SCORE_LINE_MAX = 3;

function Pips({ count, max, side }: { count: number; max: number; side: Side }) {
  return (
    <span className="mt-[calc(var(--readout-gap)/2)] flex items-center gap-[calc(var(--readout-pip)/3)]" aria-label={`Clicks: ${count} of ${max}`}>
      {Array.from({ length: max }).map((_, i) => (
        <span
          key={i}
          // Fades as it's spent, so the AI's clicks can be counted down as its turn plays out.
          className={`h-[var(--readout-pip)] w-[var(--readout-pip)] rounded-full border transition-colors duration-500 motion-reduce:transition-none ${
            i < count ? SIDE_STYLE[side].pip : "border-line"
          }`}
        />
      ))}
    </span>
  );
}

/**
 * A big number over a small uppercase label. A tile at 0 stays, dimmed, so
 * the row doesn't shift as stats come and go. `alert` (tags, bad publicity)
 * turns it red and adds a thicker ring and a ⚠, so it doesn't rely on color.
 * It's focusable so the keyboard can reach its tip.
 */
function StatTile({
  side,
  label,
  value,
  tip,
  tipPlacement,
  learnMore,
  dim = false,
  alert = false,
  scoreAnchor,
  children,
}: {
  side: Side;
  label: string;
  value: ReactNode;
  tip: string;
  tipPlacement: TipPlacement;
  /** The glossary entry the tip's "Learn more" opens. */
  learnMore: GlossaryId;
  dim?: boolean;
  alert?: boolean;
  /** Marks the Agenda tile, where `ScoreMoment` and `RunResult` send the points. */
  scoreAnchor?: Side;
  children?: ReactNode;
}) {
  const style = SIDE_STYLE[side];
  const { anchor, tip: tipNode } = useTip(tip, tipPlacement, learnMore);
  // The tip is a sibling, not a child: React bubbles a portal's events up its component tree.
  return (
    <>
      <div
        {...anchor}
        tabIndex={0}
        data-score-anchor={scoreAnchor}
        className={`focus-ring flex min-w-[calc(var(--readout-stat)*2.4)] flex-col items-center rounded-md border px-[calc(var(--readout-gap)*2)] py-[var(--readout-gap)] ${
          alert ? "border-corp-red bg-corp-red/[0.12] ring-1 ring-inset ring-corp-red" : style.tile
        } ${dim ? "opacity-50" : ""}`}
      >
        <div className="flex flex-1 flex-col items-center justify-center">
          <span className={`text-[length:var(--readout-stat)] font-bold leading-none tabular-nums ${alert ? "text-corp-red" : "text-fg"}`}>{value}</span>
          {children}
        </div>
        <span
          className={`mt-[calc(var(--readout-gap)/2)] flex items-center gap-[0.3em] whitespace-nowrap text-[length:var(--readout-label)] font-semibold uppercase leading-none tracking-wider ${
            alert ? "text-corp-red" : style.label
          }`}
        >
          {alert && <span aria-hidden>{"⚠︎"}</span>}
          {label}
        </span>
      </div>
      {tipNode}
    </>
  );
}

function agendaOf(view: PlayerView, id: InstanceId) {
  const code = view.cards[id]?.code;
  const agenda = code ? getCard(code as CardCode) : null;
  if (!agenda) return null;
  return { title: agenda.title, points: "agendaPoints" in agenda ? agenda.agendaPoints : 0 };
}

/** A scored or stolen agenda. Hovering or focusing it shows the card large, as with the portrait, and its tip. */
function AgendaChip({ view, side, id, tipPlacement }: { view: PlayerView; side: Side; id: InstanceId; tipPlacement: TipPlacement }) {
  const agenda = agendaOf(view, id);
  const { anchor, tip } = useTip(scoredAgendaTip(view, side, id), tipPlacement, "score-area");
  if (!agenda) return null;
  return (
    <>
      <span
        tabIndex={0}
        className="focus-ring flex min-w-0 max-w-[calc(var(--readout-label)*13)] items-center rounded border border-accent/40 bg-ink/80 px-1.5 text-[length:var(--readout-label)] leading-none text-fg"
        {...joinHandlers(cardPointerHandlers(id, true), anchor)}
        onFocus={(event) => {
          anchor.onFocus(event);
          hoverCard(id, event);
        }}
        onBlur={() => {
          anchor.onBlur();
          unhoverCard(id);
        }}
      >
        <span className="min-w-0 truncate">
          {agenda.title} · {agenda.points}
        </span>
      </span>
      {tip}
    </>
  );
}

/**
 * Every scored or stolen agenda by name, on one line of fixed height (so the
 * readout's height never changes). Past `SCORE_LINE_MAX`, the rest sit behind
 * a "+N" chip that lists them on hover, where each can still be hovered to
 * zoom.
 */
function ScoreLine({ view, side, ids, placement }: { view: PlayerView; side: Side; ids: readonly InstanceId[]; placement: "top" | "bottom" }) {
  const shown = ids.length > SCORE_LINE_MAX ? ids.slice(0, SCORE_LINE_MAX - 1) : ids;
  const hidden = ids.slice(shown.length);
  const tipPlacement: TipPlacement = placement === "top" ? "bottom" : "top";
  return (
    // `w-0 min-w-full`: long agenda names truncate to the tiles' width instead of widening the readout.
    <div className="flex h-[var(--readout-score-h)] w-0 min-w-full items-stretch gap-1" aria-label={`${side === "corp" ? "Corp" : "Runner"} score area`}>
      {shown.map((id) => (
        <AgendaChip key={id} view={view} side={side} id={id} tipPlacement={tipPlacement} />
      ))}
      {hidden.length > 0 && (
        // Focusing the "+N" chip opens the list too, and focus stays within while tabbing through it.
        <span className="group relative flex flex-shrink-0">
          <span
            tabIndex={0}
            className="focus-ring flex items-center rounded border border-accent/60 bg-ink/80 px-1.5 text-[length:var(--readout-label)] font-semibold leading-none text-accent"
            aria-label={`${hidden.length} more: ${hidden.map((id) => agendaOf(view, id)?.title).join(", ")}`}
          >
            +{hidden.length}
          </span>
          {/* Padding rather than margin, so the pointer can cross to the list without leaving the group. */}
          <span
            role="tooltip"
            className={`invisible absolute left-0 z-40 group-focus-within:visible group-hover:visible ${placement === "top" ? "top-full pt-1" : "bottom-full pb-1"}`}
          >
            <span className="flex flex-col gap-1 rounded border border-line bg-panel p-1 shadow-lg [&>*]:h-[var(--readout-score-h)] [&>*]:max-w-none [&>*]:whitespace-nowrap">
              {hidden.map((id) => (
                <AgendaChip key={id} view={view} side={side} id={id} tipPlacement={tipPlacement} />
              ))}
            </span>
          </span>
        </span>
      )}
    </div>
  );
}

/**
 * One player's readout at the table, Arena-style: a round portrait with the
 * credit pool in a big badge on it (the closest Netrunner analog to a life
 * total — the number you watch every turn), then the identity's name, a row
 * of labeled stat tiles and the score line. Both seats use it: the
 * opponent's at top left, yours at bottom left.
 *
 * Sizes come in as `size` (from `tableMetrics`) and reach the classes as CSS
 * variables; `readoutMetrics` mirrors this layout to work out the bands'
 * heights, so a change to spacing here belongs there too.
 *
 * The credit badge doubles as the "gain 1 credit" click target whenever that
 * basic action is legal — a mouse shortcut only. `TurnControls` still offers
 * the same action as a labeled button, which is why this one is named for
 * the credit count rather than the action: Playwright's strict `getByRole`
 * would otherwise find two "Gain 1 [credit]" buttons.
 *
 * The Agenda tile carries `data-score-anchor`, where `RunResult` sends stolen
 * agendas and `ScoreMoment` sends the points. Points still on their way
 * there (`scoresInFlight`) aren't counted yet, nor their agendas listed.
 */
export function PlayerAvatar({
  view,
  side,
  size,
  placement,
  creditAction,
}: {
  view: PlayerView;
  side: Side;
  size: ReadoutMetrics;
  /** Which band it sits in, so the score line's overflow list opens toward the table. */
  placement: "top" | "bottom";
  creditAction?: Action | null;
}) {
  const player = side === "corp" ? view.corp : view.runner;
  const identity = view.cards[player.identity];
  const def = identity?.code ? getCard(identity.code as CardCode) : null;
  const style = SIDE_STYLE[side];
  const colon = def ? def.title.indexOf(": ") : -1;
  const title = def ? (colon >= 0 ? def.title.slice(0, colon) : def.title) : "";
  const subtitle = def && colon >= 0 ? def.title.slice(colon + 2) : "";
  const clicksMax = Math.max(BASE_CLICKS[side], player.clicks);
  const runBeats = useGameStore((s) => s.runBeats);
  const landedScoreBeatId = useGameStore((s) => s.landedScoreBeatId);
  const inFlight = scoresInFlight(runBeats, side, landedScoreBeatId);
  const agendaPoints = Math.max(0, player.agendaPoints - inFlight.points);
  // Credits only this run can spend (Overclock's): shown beside the pool, never counted in it.
  const runCredits = side === "runner" ? (view.run?.runCredits ?? 0) : 0;
  const tipPlacement: TipPlacement = placement === "top" ? "bottom" : "top";
  const creditsTipped = useTip(creditsTip(view, side, !!creditAction), tipPlacement, "credits");
  const runCreditsTipped = useTip(runCreditsTip(view), tipPlacement, "run-credits");

  const badgeBase = `block whitespace-nowrap rounded-full border-2 bg-ink px-[0.3em] py-[calc(var(--readout-gap)/2)] text-[length:var(--readout-credits)] font-bold leading-none tabular-nums ${style.text}`;
  const creditText = (
    <>
      {player.credits}
      <span className="text-[0.6em]">c</span>
    </>
  );
  const credits = creditAction ? (
    <button
      {...creditsTipped.anchor}
      type="button"
      aria-label={`Credits: ${player.credits}`}
      onClick={() => useGameStore.getState().requestAction(creditAction)}
      className={`focus-ring ${badgeBase} border-runner-blue shadow-[0_0_14px_rgba(0,209,255,0.5)] transition-transform hover:scale-110`}
    >
      {creditText}
    </button>
  ) : (
    <span {...creditsTipped.anchor} tabIndex={0} aria-label={`Credits: ${player.credits}`} className={`focus-ring ${badgeBase} ${style.ring}`}>
      {creditText}
    </span>
  );

  const clicks = (
    <StatTile
      side={side}
      label="Clicks"
      value={player.clicks}
      tip={clicksTip(view, side)}
      tipPlacement={tipPlacement}
      learnMore="clicks"
      dim={player.clicks === 0}
    >
      <Pips count={player.clicks} max={clicksMax} side={side} />
    </StatTile>
  );
  const agenda = (
    <StatTile
      side={side}
      label="Agenda"
      value={`${agendaPoints}/${AGENDA_POINTS_TO_WIN}`}
      tip={agendaTip(view, side)}
      tipPlacement={tipPlacement}
      learnMore="agenda-points"
      dim={agendaPoints === 0}
      scoreAnchor={side}
    />
  );
  const memory = view.runner.memoryUnits.available - view.runner.memoryUnits.used;

  return (
    // Not selectable, with the arrow cursor rather than a text caret: it's a display to hover for tips, not text to copy.
    <div
      className="flex max-w-[var(--readout-max-w)] cursor-default select-none items-start gap-[calc(var(--readout-gap)*3)]"
      style={readoutCssVars(size) as CSSProperties}
    >
      {/* The padding makes room in the flow for the badge hanging below the portrait. */}
      <div className="flex-shrink-0 pb-[var(--readout-overhang)]">
        <div className="relative h-[var(--readout-portrait)] w-[var(--readout-portrait)]" {...(identity?.code ? cardPointerHandlers(identity.id, true) : {})}>
          {/* Focusable, so the keyboard can read the identity's ability in the zoom as hovering does. Not the outer box: an image's contents are hidden from screen readers, and that holds the credit button. */}
          <div
            role="img"
            aria-label={def ? `${def.title}, identity` : undefined}
            tabIndex={def ? 0 : undefined}
            onFocus={(event) => identity?.code && hoverCard(identity.id, event)}
            onBlur={() => identity && unhoverCard(identity.id)}
            className={`focus-ring h-full w-full overflow-hidden rounded-full border-[3px] ${style.ring} bg-panel shadow-[0_4px_16px_rgba(0,0,0,0.6)]`}
          >
            {def && (
              // Zoomed past the title bar and into the art, which fills the card's upper half.
              <img
                src={`https://card-images.netrunnerdb.com/v2/medium/${def.code}.jpg`}
                alt=""
                aria-hidden
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-full w-full scale-[1.35] object-cover [object-position:50%_30%]"
              />
            )}
          </div>
          <div className="absolute left-1/2 z-10 -translate-x-1/2" style={{ bottom: "calc(var(--readout-overhang) * -1)" }}>
            {credits}
            {/* Beside the credits, or above them on a phone, where the stat tiles sit right next to them. */}
            {runCredits > 0 && (
              <span
                {...runCreditsTipped.anchor}
                tabIndex={0}
                aria-label={`Credits for this run: ${runCredits}`}
                className="focus-ring absolute left-full top-1/2 ml-1 -translate-y-1/2 whitespace-nowrap max-sm:bottom-full max-sm:left-1/2 max-sm:top-auto max-sm:mb-1 max-sm:ml-0 max-sm:-translate-x-1/2 max-sm:translate-y-0 rounded-full border border-runner-blue/60 bg-ink px-1.5 py-0.5 text-[length:var(--readout-label)] font-semibold leading-none text-runner-blue"
              >
                +{runCredits}c this run
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-[var(--readout-gap)]">
        <div className="flex min-w-0 flex-col">
          <span className={`text-[length:var(--readout-label)] font-semibold uppercase leading-none tracking-widest ${style.text}`}>
            {side === "corp" ? "Corp" : "Runner"}
          </span>
          <span className="truncate text-[length:var(--readout-title)] leading-[1.25]">
            <span className="font-semibold text-fg">{title}</span>
            {subtitle && <span className="ml-[0.4em] text-[length:var(--readout-subtitle)] italic text-fg-muted">{subtitle}</span>}
          </span>
        </div>
        <div className="flex items-stretch gap-[calc(var(--readout-gap)*1.5)]">
          {clicks}
          {agenda}
          {side === "corp" ? (
            <>
              <StatTile
                side={side}
                label="Bad Pub"
                value={view.corp.badPublicity}
                tip={badPublicityTip(view)}
                tipPlacement={tipPlacement}
                learnMore="bad-publicity"
                dim={view.corp.badPublicity === 0}
                alert={view.corp.badPublicity > 0}
              />
              {view.corp.tags > 0 && (
                <StatTile side={side} label="Tags" value={view.corp.tags} tip={tagsTip(view, side)} tipPlacement={tipPlacement} learnMore="tags" />
              )}
            </>
          ) : (
            <>
              <StatTile side={side} label="MU" value={memory} tip={memoryTip(view)} tipPlacement={tipPlacement} learnMore="memory-units" dim={memory <= 0} />
              <StatTile
                side={side}
                label="Tags"
                value={view.runner.tags}
                tip={tagsTip(view, side)}
                tipPlacement={tipPlacement}
                learnMore="tags"
                dim={view.runner.tags === 0}
                alert={view.runner.tags > 0}
              />
              {view.runner.link > 0 && (
                <StatTile side={side} label="Link" value={view.runner.link} tip={linkTip(view)} tipPlacement={tipPlacement} learnMore="link" />
              )}
            </>
          )}
        </div>
        <ScoreLine view={view} side={side} ids={player.scoreArea.filter((id) => !inFlight.cardIds.includes(id))} placement={placement} />
      </div>
      {/* Rendered here, not beside the badge: React bubbles a tip's pointer events to where it's rendered, and the portrait's hover shows the identity large. */}
      {creditsTipped.tip}
      {runCredits > 0 && runCreditsTipped.tip}
    </div>
  );
}
