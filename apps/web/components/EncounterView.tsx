"use client";

import { getCard, type CardCode } from "@netrunner/data";
import { getCardScript, type Action, type InstanceId, type PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { actionsForCard, globalActions } from "../lib/actionMatch";
import { describeAction } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";
import { CardView } from "./CardView";

function currentIce(view: PlayerView): InstanceId | null {
  const run = view.run;
  if (!run || run.approachIndex < 0) return null;
  const server = view.corp.servers[run.attackedServer];
  return server?.ice[run.approachIndex] ?? null;
}

/**
 * The `"approach-ice"`/`"encounter-ice"` view within `RunStatusPanel`:
 * enlarges the current ice into focus (a fade/scale transition on ice
 * change — CR calls this "approaching" the next piece of ice, so it reads
 * as advancing along the server rather than a jump-cut), lists its
 * subroutines, and — when the selected card is one the Runner can currently
 * act on (an icebreaker's pump/break abilities, most commonly) — shows that
 * card's actions inline instead of opening the generic ActionMenu, which
 * `page.tsx` suppresses (`!showEncounter`) while a run owns this column.
 * Which installed icebreakers are *capable* of acting on this ice is shown
 * on the board itself (`RunnerZones`' `legalCardIds` glow), not duplicated
 * here.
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

  const all = globalActions(actions);
  const jackOut = all.find((a) => a.type === "jack-out");
  const continueAction = all.find((a) => a.type === "continue-encounter");
  const rest = all.filter((a) => a.type !== "jack-out" && a.type !== "continue-encounter");

  const selectedCard = selectedCardId ? view.cards[selectedCardId] : null;
  const selectedCardActions = selectedCardId ? actionsForCard(actions, selectedCardId) : [];
  const selectedCardDef = selectedCard?.code ? getCard(selectedCard.code as CardCode) : null;

  return (
    <div className="flex flex-col gap-3">
      <AnimatePresence mode="wait">
        {iceCard && (
          <motion.div
            key={iceId}
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.92 }}
            transition={{ duration: reduceMotion ? 0 : 0.3, ease: "easeOut" }}
            className="flex flex-col items-center gap-2"
          >
            <CardView card={iceCard} size="large" />
            {iceCard.code === null && <CardText text="Approaching unrezzed ice." className="text-xs text-[#9aa3b8]" />}
          </motion.div>
        )}
      </AnimatePresence>

      {iceCard?.code && script?.subroutines && script.subroutines.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-wide text-[#9aa3b8]">{getCard(iceCard.code as CardCode).title}'s subroutines</span>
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

      {selectedCard && selectedCardActions.length > 0 && !isResolving && (
        <div className="flex flex-col gap-1 rounded border border-runner-blue/40 bg-ink/60 p-2">
          <span className="text-xs font-semibold text-runner-blue">Use {selectedCardDef?.title ?? "this card"}</span>
          <div className="flex flex-wrap gap-2">
            {selectedCardActions.map((action, i) => (
              <button
                key={i}
                type="button"
                className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-runner-blue"
                onClick={() => useGameStore.getState().requestAction(action)}
              >
                {describeAction(view, action)}
              </button>
            ))}
          </div>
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

      {!isResolving && (
        <div className="flex flex-wrap gap-2">
          {rest.map((action, i) => (
            <button
              key={i}
              type="button"
              className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-accent"
              onClick={() => useGameStore.getState().requestAction(action)}
            >
              {describeAction(view, action)}
            </button>
          ))}
          {continueAction && (
            <button
              type="button"
              className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-accent"
              onClick={() => useGameStore.getState().continueEncounter()}
            >
              {describeAction(view, continueAction)}
            </button>
          )}
        </div>
      )}

      {jackOut && !isResolving && (
        <button
          type="button"
          className="focus-ring rounded border border-corp-red/60 bg-corp-red/10 px-3 py-2 text-sm font-semibold text-corp-red hover:bg-corp-red/20"
          onClick={() => useGameStore.getState().requestAction(jackOut)}
        >
          {describeAction(view, jackOut)}
        </button>
      )}

      {/* Selecting a board card during an encounter is handled entirely by
          this panel (see the "Use X" block above) — click elsewhere to
          deselect without leaving the encounter view. */}
      {selectedCardId && (
        <button type="button" className="focus-ring self-start text-[10px] text-[#7a8296] hover:text-accent" onClick={() => onSelectCard(null)}>
          Deselect
        </button>
      )}
    </div>
  );
}
