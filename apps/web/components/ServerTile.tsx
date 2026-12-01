"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, InstanceId, PlayerView, ServerId } from "@netrunner/engine";
import { runActions } from "../lib/actionMatch";
import { actionTip, pileTip, serverTip } from "../lib/controlTips";
import { describeAction, serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";
import { DeckBack, DiscardPileButton } from "./Piles";
import { WithTip } from "./Tip";

/** A central server's own pile (HQ = hand, R&D = deck, Archives = discard), shown at the server's root like the physical layout. Archives shows its top face-up card when it has one, and opens to show the whole pile. */
function CentralPile({ view, serverId, drawAction }: { view: PlayerView; serverId: ServerId; drawAction: Action | null }) {
  if (serverId === "hq") return <DeckBack count={view.corp.hq.length} ariaLabel={`HQ, ${view.corp.hq.length} cards`} tip={pileTip(view, "hq")} />;
  if (serverId === "rd") {
    return <DeckBack count={view.corp.rd.length} ariaLabel={`R&D, ${view.corp.rd.length} cards`} action={drawAction} tip={pileTip(view, "rd")} />;
  }
  if (serverId !== "archives") return null;
  return <DiscardPileButton view={view} pile="archives" />;
}

/**
 * One Corp server as a column on the table. Its root end sits at the Corp's
 * edge of the table: a central server's own pile plus any installed
 * upgrades/assets/agendas, upright and side by side. Its ice lies sideways
 * and stacks out toward the Runner, innermost first, with the outermost ice
 * (the one a run meets first, `ice.length - 1`) closest to the Runner.
 * `facing` says which way "toward the Runner" is: "down" when the Corp is
 * the opponent at the top of the screen, "up" when the human plays Corp.
 *
 * The run target is a dedicated "Run" button at the Runner-facing end, *not*
 * the column's own click handler. That was tried first and reverted:
 * `CardView` stops click propagation (so clicking an ice/root card selects
 * it), so a click landing on a card inside the column — including its
 * bounding-box center, which is where both a real pointer aiming for "the
 * server" and Playwright's default `.click()` land once ice is installed —
 * silently selected the card instead of running. A real, always-empty
 * button sidesteps that and is keyboard-accessible for free. Its accessible
 * name stays `describeAction`'s "Run on X".
 *
 * Geometry here must stay in step with `serverRowSize` in
 * lib/tableLayout.ts, which sizes cards so the whole row fits without
 * scrolling.
 */
export function ServerTile({
  view,
  serverId,
  actions,
  selectedCardId,
  onSelectCard,
  highlightedCardIds,
  legalCardIds,
  facing,
  drawAction,
  reserveRunButton,
}: {
  view: PlayerView;
  serverId: ServerId;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
  highlightedCardIds: ReadonlySet<InstanceId>;
  legalCardIds: ReadonlySet<InstanceId>;
  facing: "down" | "up";
  /** A legal `click-draw` for the human Corp — makes the R&D pile a draw button. */
  drawAction: Action | null;
  /** Keep the Run button's space even when no run is legal, so columns don't jump when one becomes legal. Only the Runner ever runs. */
  reserveRunButton: boolean;
}) {
  const server = view.corp.servers[serverId];
  if (!server) return null;
  const run = view.run;
  const isAttacked = run?.attackedServer === serverId;
  const runAction = runActions(actions).find((a) => a.serverId === serverId);
  const isCentral = serverId === "hq" || serverId === "rd" || serverId === "archives";
  const direction = facing === "down" ? "flex-col" : "flex-col-reverse";

  const renderCard = (id: InstanceId, rotated: boolean) => {
    const card = view.cards[id];
    if (!card) return null;
    // A Trojan hosted on this ice (Botulus, Tranquilizer) sits in the Runner's rig; name it here too.
    const hostedTitles = card.hosted.map((hostedId) => view.cards[hostedId]?.code).filter((code): code is CardCode => !!code);
    return (
      <CardView
        key={id}
        card={card}
        badge={hostedTitles.length > 0 ? `+ ${hostedTitles.map((code) => getCard(code).title).join(", ")}` : null}
        rotated={rotated}
        selected={selectedCardId === id}
        highlighted={highlightedCardIds.has(id)}
        legal={legalCardIds.has(id)}
        // A card hidden from you has nothing to show and nothing to do, unless a prompt lets you choose it.
        onClick={card.code === null && !legalCardIds.has(id) ? undefined : () => onSelectCard(selectedCardId === id ? null : id)}
      />
    );
  };

  return (
    <div
      data-server-id={serverId}
      style={{ minWidth: "calc(var(--card-w, 7rem) * 1.3967 + 10px)" }}
      className={`group flex flex-shrink-0 ${direction} items-center gap-1 rounded-md border p-1 transition-[opacity,background-color,border-color] ${
        isAttacked
          ? "border-accent bg-accent/5 opacity-100"
          : runAction
            ? "border-transparent opacity-100 hover:border-runner-blue/60"
            : run
              ? "border-transparent opacity-40" // a run is underway elsewhere — stay visible for spatial context, but stop competing for attention
              : "border-transparent opacity-100"
      }`}
    >
      {/* The server's name is a tab stop, for its tip; it opens away from the column's cards. */}
      <WithTip tip={serverTip(view, serverId)} placement={facing === "down" ? "top" : "bottom"}>
        {(anchor) => (
          <span {...anchor} tabIndex={0} className="focus-ring h-3.5 rounded-sm text-[10px] font-semibold uppercase leading-[14px] tracking-wide text-fg-muted">
            {serverLabel(serverId)}
          </span>
        )}
      </WithTip>

      {(isCentral || server.root.length > 0) && (
        <div className="flex items-center justify-center gap-1">
          {isCentral && <CentralPile view={view} serverId={serverId} drawAction={drawAction} />}
          {server.root.map((id) => renderCard(id, false))}
        </div>
      )}

      {server.ice.length > 0 && <div className={`flex ${direction} items-center gap-1`}>{server.ice.map((id) => renderCard(id, true))}</div>}

      {/* Sticky at the half's Runner-facing edge, on an opaque backing: when the row is too tall for its half and scrolls (`FittedRow`), the button stays in view and the ice scrolls under it. `mt-auto` keeps it at the end of a column stretched taller than its cards. */}
      {runAction ? (
        <WithTip tip={actionTip(view, runAction)} placement={facing === "down" ? "bottom" : "top"}>
          {(anchor) => (
            <span className={`${facing === "down" ? "sticky bottom-0 mt-auto" : ""} z-[1] rounded-full bg-ink`}>
              <button
                {...anchor}
                type="button"
                aria-label={describeAction(view, runAction)}
                onClick={() => useGameStore.getState().requestAction(runAction)}
                className="focus-ring flex h-[22px] items-center gap-1 rounded-full border border-runner-blue/60 bg-runner-blue/10 px-2.5 text-[10px] font-semibold uppercase tracking-wide text-runner-blue shadow-[0_0_8px_rgba(0,209,255,0.3)] transition-colors hover:bg-runner-blue/25 group-hover:border-runner-blue"
              >
                <span aria-hidden>{facing === "down" ? "▲" : "▼"}</span> Run
              </button>
            </span>
          )}
        </WithTip>
      ) : reserveRunButton ? (
        <span className="h-[22px]" aria-hidden />
      ) : null}
    </div>
  );
}
