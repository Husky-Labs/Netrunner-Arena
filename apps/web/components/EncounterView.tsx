"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { encounterBreakers, getCardScript, type Action, type EncounterBreaker, type InstanceId, type PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { actionsForCard } from "../lib/actionMatch";
import { actionTip, breakerStrengthTip, subroutinesTip } from "../lib/controlTips";
import { describeBreakerAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";
import { CardView } from "./CardView";
import { WithTip } from "./Tip";

function currentIce(view: PlayerView): InstanceId | null {
  const run = view.run;
  if (!run || run.approachIndex < 0) return null;
  const server = view.corp.servers[run.attackedServer];
  return server?.ice[run.approachIndex] ?? null;
}

function clearHover(id: InstanceId) {
  const store = useGameStore.getState();
  if (store.hoveredCardId === id) store.setHoveredCard(null);
}

/**
 * One breaker in the run panel: its strength against the ice's, its break
 * and boost buttons, and when it can't break, why. A breaker that doesn't
 * break this kind of ice is dimmed with no buttons, since boosting it would
 * only waste credits. Hovering the row shows the card large; clicking its
 * name outlines it on the board.
 */
function BreakerRow({
  view,
  breaker,
  iceStrength,
  actions,
  selected,
  onToggleSelect,
}: {
  view: PlayerView;
  breaker: EncounterBreaker;
  iceStrength: number;
  actions: Action[];
  selected: boolean;
  onToggleSelect: () => void;
}) {
  const card = view.cards[breaker.breakerId];
  const title = card?.code ? getCard(card.code as CardCode).title : "Icebreaker";
  const rowActions = breaker.worksOnThisIce ? actionsForCard(actions, breaker.breakerId) : [];
  const strengthMet = breaker.strength === null || breaker.strength >= iceStrength;

  return (
    <div
      className={`flex flex-col gap-1.5 rounded border ${selected ? "border-runner-blue" : "border-line"} ${
        breaker.worksOnThisIce ? "bg-ink/60 p-2" : "bg-ink/30 px-2 py-1 opacity-60"
      }`}
      onMouseEnter={() => useGameStore.getState().setHoveredCard(breaker.breakerId)}
      onMouseLeave={() => clearHover(breaker.breakerId)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <button type="button" className="focus-ring text-left text-xs font-semibold text-runner-blue hover:underline" onClick={onToggleSelect}>
          {title}
        </button>
        {breaker.strength !== null && breaker.worksOnThisIce && (
          <WithTip tip={breakerStrengthTip(title, breaker.strength, iceStrength)} placement="top">
            {(anchor) => (
              <span {...anchor} tabIndex={0} className={`focus-ring flex-shrink-0 rounded-sm text-[11px] ${strengthMet ? "text-success" : "text-accent"}`}>
                Strength {breaker.strength} · needs {iceStrength}
              </span>
            )}
          </WithTip>
        )}
        {/* A breaker for another kind of ice takes one line: its name and what it breaks. */}
        {!breaker.worksOnThisIce && breaker.blockedReason && <span className="text-[11px] text-[#9aa3b8]">{breaker.blockedReason}</span>}
      </div>
      {rowActions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {rowActions.map((action, i) => (
            <WithTip key={i} tip={actionTip(view, action)} placement="top">
              {(anchor) => (
                <button
                  {...anchor}
                  type="button"
                  className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-runner-blue"
                  onClick={() => useGameStore.getState().requestAction(action)}
                >
                  {describeBreakerAction(view, action, breaker.breakCreditCosts)}
                </button>
              )}
            </WithTip>
          ))}
        </div>
      )}
      {breaker.worksOnThisIce && breaker.blockedReason && <span className="text-[11px] text-[#9aa3b8]">{breaker.blockedReason}</span>}
    </div>
  );
}

/**
 * The `"approach-ice"`/`"encounter-ice"` view within `EncounterStage`: the
 * current ice enlarged on the left (a fade/scale transition on ice change —
 * CR calls this "approaching" the next piece of ice, so it reads as
 * advancing along the server rather than a jump-cut), and on the right its
 * subroutines plus, for the Runner, every breaker that could act on it, each
 * with its own buttons. Nothing has to be found and clicked on the board
 * first, and a breaker that can't act says why (`encounterBreakers`).
 * Continue/Jack out live in `EncounterStage`'s footer.
 *
 * It takes its content's height, which the stage grows to fit up to its
 * limit; past that the right-hand column scrolls while the ice stays put.
 *
 * `encounterBreakers` reads the full `GameState`, not the view. That's safe:
 * it only runs mid-encounter, when the ice is rezzed and everything it reads
 * (strengths, subtypes, the Runner's own credits and programs) is public.
 */
export function EncounterView({
  view,
  actions,
  selectedCardId,
  onSelectCard,
}: {
  view: PlayerView;
  actions: Action[];
  selectedCardId: InstanceId | null;
  onSelectCard: (id: InstanceId | null) => void;
}) {
  const reduceMotion = useReducedMotion();
  const gameState = useGameStore((s) => s.gameState);
  const resolvingIceId = useGameStore((s) => s.resolvingIceId);
  const revealedSubroutineIndices = useGameStore((s) => s.revealedSubroutineIndices);
  const skipSubroutineReveal = useGameStore((s) => s.skipSubroutineReveal);

  const run = view.run;
  if (!run) return null;

  const iceId = currentIce(view);
  const iceCard = iceId ? view.cards[iceId] : null;
  const script = iceCard?.code ? getCardScript(iceCard.code as CardCode) : undefined;
  const broken = new Set(iceId ? (run.brokenSubroutines[iceId] ?? []) : []);
  const isResolving = iceId !== null && resolvingIceId === iceId;
  const justRevealed = new Set(isResolving ? revealedSubroutineIndices : []);
  const status = view.viewer === "runner" && gameState ? encounterBreakers(gameState) : null;
  // Breakers that work on this ice first.
  const breakers = status ? [...status.breakers].sort((a, b) => Number(b.worksOnThisIce) - Number(a.worksOnThisIce)) : [];

  return (
    <div className="flex min-h-0 gap-4">
      <div className="flex-shrink-0">
        <AnimatePresence mode="wait">
          {iceCard && (
            <motion.div
              key={iceId}
              initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.92 }}
              transition={{ duration: reduceMotion ? 0 : 0.3, ease: "easeOut" }}
            >
              <CardView card={iceCard} size="stage" zoomable={false} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {iceCard && iceCard.code === null && <CardText text="Approaching unrezzed ice." className="text-xs text-[#9aa3b8]" />}

        {iceCard?.code && script?.subroutines && script.subroutines.length > 0 && (
          <div className="flex flex-col gap-1">
            <WithTip tip={subroutinesTip(status?.iceStrength ?? null)} placement="top">
              {(anchor) => (
                <span {...anchor} tabIndex={0} className="focus-ring self-start rounded-sm text-xs uppercase tracking-wide text-[#9aa3b8]">
                  {getCard(iceCard.code as CardCode).title}'s subroutines
                  {status && <span className="normal-case tracking-normal"> · strength {status.iceStrength}</span>}
                </span>
              )}
            </WithTip>
            <ul className="flex flex-col gap-1">
              {script.subroutines.map((sub, i) => {
                const isBroken = broken.has(i);
                const isJustRevealed = justRevealed.has(i);
                return (
                  <li
                    key={i}
                    className={`flex items-center gap-2 text-xs ${isJustRevealed ? "label-enter rounded bg-corp-red/10 px-1 -mx-1" : ""}`}
                  >
                    <span aria-hidden>{isBroken ? "✓" : isJustRevealed ? "⚡" : "→"}</span>
                    <span className={isBroken ? "text-[#7a8296] line-through" : isJustRevealed ? "font-semibold text-corp-red" : ""}>
                      {isBroken ? "Broken: " : isJustRevealed ? "Resolved: " : "Unbroken: "}
                      {sub.text}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {status && !isResolving && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-[#9aa3b8]">Break or weaken this ice</span>
            {status.unbrokenSubroutines === 0 ? (
              <span className="text-xs text-success">Every subroutine is broken. Continue to get past this ice.</span>
            ) : breakers.length === 0 ? (
              <span className="text-xs text-[#9aa3b8]">You have no icebreakers installed. Continue lets the subroutines resolve.</span>
            ) : (
              breakers.map((breaker) => (
                <BreakerRow
                  key={breaker.breakerId}
                  view={view}
                  breaker={breaker}
                  iceStrength={status.iceStrength}
                  actions={actions}
                  selected={selectedCardId === breaker.breakerId}
                  onToggleSelect={() => onSelectCard(selectedCardId === breaker.breakerId ? null : breaker.breakerId)}
                />
              ))
            )}
          </div>
        )}

        {isResolving && (
          <button
            type="button"
            className="focus-ring flex items-center justify-between gap-3 rounded border border-corp-red/50 bg-ink/60 px-3 py-2 text-left text-xs text-[#9aa3b8] hover:border-corp-red"
            onClick={skipSubroutineReveal}
          >
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 flex-shrink-0 animate-pulse rounded-full bg-corp-red" aria-hidden />
              Resolving subroutines…
            </span>
            <span className="flex-shrink-0 text-corp-red">Skip ▸</span>
          </button>
        )}
      </div>
    </div>
  );
}
