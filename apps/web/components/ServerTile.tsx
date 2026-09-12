"use client";

import type { Action, InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { runActions } from "../lib/actionMatch";
import { describeAction, serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/** HQ/R&D/Archives' own pile size (hand/deck/discard) — shown as a deck-back placeholder with a count when the server has no ice/root installed yet, rather than leaving the tile blank. Remotes don't have a pile of their own (they only ever exist once something's installed there), so this only applies to the three central servers. */
function centralZoneCount(view: PlayerView, serverId: ServerId): number | null {
  if (serverId === "hq") return view.corp.hq.length;
  if (serverId === "rd") return view.corp.rd.length;
  if (serverId === "archives") return view.corp.archivesFaceUp.length + view.corp.archivesFaceDown.length;
  return null;
}

/**
 * One Corp server (a remote, HQ, R&D, or Archives). Hovering anywhere on
 * the tile highlights it when a run is currently legal there (plain CSS
 * `:hover`, unaffected by nested elements — no JS needed for that part).
 * The actual click target is the small "Run ▸" badge, a real `<button>` —
 * *not* the tile's own background/click handler. That was tried first and
 * reverted: `CardView`'s clicks call `stopPropagation()` (so clicking an
 * ice/root card selects it instead of bubbling up), which means a click
 * landing anywhere on a card inside the tile — including its computed
 * bounding-box center, which is what both a real pointer aiming for "the
 * server" and Playwright's default `.click()` land on for any tile with
 * ice installed — would silently select that card instead of running,
 * with no error. A dedicated always-empty button sidesteps that
 * entirely, and is fully keyboard-accessible for free (no custom
 * keydown handling needed, unlike a `role="button"` div).
 */
export function ServerTile({
  view,
  serverId,
  actions,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
}: {
  view: PlayerView;
  serverId: ServerId;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
}) {
  const server = view.corp.servers[serverId];
  if (!server) return null;
  const run = view.run;
  const isAttacked = run?.attackedServer === serverId;
  const runAction = runActions(actions).find((a) => a.serverId === serverId);
  const isEmpty = server.ice.length === 0 && server.root.length === 0;
  const deckCount = isEmpty ? centralZoneCount(view, serverId) : null;

  return (
    <div
      data-server-id={serverId}
      className={`group flex w-28 flex-shrink-0 flex-col items-center gap-1 rounded border p-1 transition-[opacity,color,background-color,border-color] ${
        isAttacked
          ? "border-accent opacity-100"
          : runAction
            ? "border-line opacity-100 hover:border-runner-blue"
            : run
              ? "border-line opacity-40" // a run is underway elsewhere — stay visible for spatial context, but stop competing for attention (brief: "Run mode")
              : "border-line opacity-100"
      }`}
    >
      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#9aa3b8]">{serverLabel(serverId)}</span>
      {deckCount !== null && (
        <div
          className="relative flex h-20 w-full items-center justify-center rounded-md border border-line bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)]"
          aria-hidden
        >
          <span className="text-lg font-bold text-[#e7e9ee]">{deckCount}</span>
        </div>
      )}
      <div className="flex flex-col-reverse gap-1">
        {server.root.map((id) => {
          const card = view.cards[id];
          if (!card) return null;
          return (
            <CardView
              key={id}
              card={card}
              selected={selectedCardId === id}
              highlighted={highlightedCardIds.has(id)}
              legal={legalCardIds.has(id)}
              onClick={() => onSelectCard(selectedCardId === id ? null : id)}
            />
          );
        })}
      </div>
      <div className="flex flex-col gap-1">
        {server.ice.map((id) => {
          const card = view.cards[id];
          if (!card) return null;
          return (
            <CardView
              key={id}
              card={card}
              selected={selectedCardId === id}
              highlighted={highlightedCardIds.has(id)}
              legal={legalCardIds.has(id)}
              onClick={() => onSelectCard(selectedCardId === id ? null : id)}
            />
          );
        })}
      </div>
      {runAction && (
        <button
          type="button"
          aria-label={describeAction(view, runAction)}
          onClick={() => useGameStore.getState().requestAction(runAction)}
          className="focus-ring mt-1 flex items-center gap-1 rounded border border-runner-blue/40 px-2 py-0.5 text-[10px] text-runner-blue opacity-70 transition-opacity hover:bg-runner-blue/10 hover:opacity-100 group-hover:opacity-100"
        >
          Run <span aria-hidden>▸</span>
        </button>
      )}
    </div>
  );
}
