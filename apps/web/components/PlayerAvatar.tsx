"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, PlayerView, Side } from "@netrunner/engine";
import type { ReactNode } from "react";
import { useGameStore } from "../lib/store";

const BASE_CLICKS: Record<Side, number> = { corp: 3, runner: 4 };

function Pips({ count, max, side }: { count: number; max: number; side: Side }) {
  const filled = side === "corp" ? "bg-corp-red" : "bg-runner-blue";
  return (
    <span className="flex items-center gap-0.5" aria-label={`Clicks: ${count} of ${max}`}>
      {Array.from({ length: max }).map((_, i) => (
        <span key={i} className={`h-2 w-2 rounded-full border border-line ${i < count ? filled : "bg-transparent"}`} />
      ))}
    </span>
  );
}

function Chip({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
  return (
    <span className={`rounded bg-ink/80 px-1.5 py-0.5 text-[10px] leading-none ${alert ? "font-semibold text-corp-red" : "text-[#c3c9d6]"}`}>
      {children}
    </span>
  );
}

/**
 * One player's identity at the table, Arena-style: a round portrait with the
 * credit pool as its big number (the closest Netrunner analog to a life
 * total — the number you watch every turn), click pips, and small chips for
 * the stats that matter less often. Replaces the old full-width stat bars.
 *
 * The credit badge doubles as the "gain 1 credit" click target whenever that
 * basic action is legal — a mouse shortcut only. `TurnControls` still offers
 * the same action as a labeled button, which is why this one is named for
 * the credit count rather than the action: Playwright's strict `getByRole`
 * would otherwise find two "Gain 1 [credit]" buttons.
 *
 * The Runner's avatar carries `data-run-anchor="runner"`, where
 * `RunPathOverlay` starts its line to the attacked server.
 */
export function PlayerAvatar({ view, side, creditAction }: { view: PlayerView; side: Side; creditAction?: Action | null }) {
  const player = side === "corp" ? view.corp : view.runner;
  const identity = view.cards[player.identity];
  const def = identity?.code ? getCard(identity.code as CardCode) : null;
  const ring = side === "corp" ? "border-corp-red/70" : "border-runner-blue/70";
  const nameColor = side === "corp" ? "text-corp-red" : "text-runner-blue";
  const clicksMax = Math.max(BASE_CLICKS[side], player.clicks);
  // Credits only this run can spend (Overclock's): shown beside the pool, never counted in it.
  const runCredits = side === "runner" ? (view.run?.runCredits ?? 0) : 0;

  const badgeBase = `rounded-full border-2 bg-ink px-2 py-0.5 text-sm font-bold leading-none ${nameColor}`;
  const credits = creditAction ? (
    <button
      type="button"
      aria-label={`Credits: ${player.credits}`}
      title="Click: gain 1 credit"
      onClick={() => useGameStore.getState().requestAction(creditAction)}
      className={`focus-ring ${badgeBase} border-runner-blue shadow-[0_0_10px_rgba(0,209,255,0.45)] transition-transform hover:scale-110`}
    >
      {player.credits}c
    </button>
  ) : (
    <span aria-label={`Credits: ${player.credits}`} className={`${badgeBase} ${ring}`}>
      {player.credits}c
    </span>
  );

  return (
    <div className="flex max-w-[min(34vw,340px)] items-center gap-2.5" data-run-anchor={side === "runner" ? "runner" : undefined}>
      <div
        className="relative flex-shrink-0"
        style={{ width: "var(--avatar, 64px)", height: "var(--avatar, 64px)" }}
        onMouseEnter={() => identity?.code && useGameStore.getState().setHoveredCard(identity.id)}
        onMouseLeave={() => useGameStore.getState().setHoveredCard(null)}
      >
        {def ? (
          <img
            src={`https://card-images.netrunnerdb.com/v2/medium/${def.code}.jpg`}
            alt=""
            aria-hidden
            loading="lazy"
            referrerPolicy="no-referrer"
            className={`h-full w-full rounded-full border-2 ${ring} object-cover object-top shadow-[0_4px_16px_rgba(0,0,0,0.6)]`}
          />
        ) : (
          <div className={`h-full w-full rounded-full border-2 ${ring} bg-panel`} />
        )}
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2">
          {credits}
          {runCredits > 0 && (
            <span
              aria-label={`Credits for this run: ${runCredits}`}
              title="Spendable only during this run, lost when it ends"
              className="absolute left-full top-1/2 ml-1 -translate-y-1/2 whitespace-nowrap rounded-full border border-runner-blue/60 bg-ink px-1.5 py-0.5 text-[10px] font-semibold leading-none text-runner-blue"
            >
              +{runCredits}c this run
            </span>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-xs">
          <span className={`font-semibold ${nameColor}`}>{side === "corp" ? "Corp" : "Runner"}</span>
          {def && <span className="text-[#9aa3b8]"> · {def.title}</span>}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pips count={player.clicks} max={clicksMax} side={side} />
          <Chip>{player.agendaPoints}/7 AP</Chip>
          {side === "corp" ? (
            <>
              {view.corp.badPublicity > 0 && <Chip alert>Bad pub {view.corp.badPublicity}</Chip>}
              {view.corp.tags > 0 && <Chip alert>Tags {view.corp.tags}</Chip>}
            </>
          ) : (
            <>
              <Chip>{view.runner.memoryUnits.available - view.runner.memoryUnits.used} MU</Chip>
              {view.runner.link > 0 && <Chip>Link {view.runner.link}</Chip>}
              <Chip alert={view.runner.tags > 0}>Tags {view.runner.tags}</Chip>
            </>
          )}
        </div>
        {player.scoreArea.length > 0 && (
          // The score area: every scored or stolen agenda by name. Hover one to see the card.
          <div className="flex flex-wrap gap-1" aria-label={`${side === "corp" ? "Corp" : "Runner"} score area`}>
            {player.scoreArea.map((id) => {
              const code = view.cards[id]?.code;
              const agenda = code ? getCard(code as CardCode) : null;
              if (!agenda) return null;
              const points = "agendaPoints" in agenda ? agenda.agendaPoints : 0;
              return (
                <span
                  key={id}
                  className="max-w-[10rem] truncate rounded border border-accent/40 bg-ink/80 px-1.5 py-0.5 text-[10px] leading-none text-[#e7e9ee]"
                  title={`${agenda.title} · ${points} agenda point${points === 1 ? "" : "s"}`}
                  onMouseEnter={() => useGameStore.getState().setHoveredCard(id)}
                  onMouseLeave={() => useGameStore.getState().setHoveredCard(null)}
                >
                  {agenda.title} · {points}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
