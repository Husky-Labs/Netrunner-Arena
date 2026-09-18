"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Action, PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { accessedTrashCost, describeAction, promptOptionLabels, runnerCreditsLabel } from "../lib/labels";
import { accessDamageText, damageOnAccess } from "../lib/runBeats";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * A successful access resolving is the payoff moment of a run — per the
 * brief, it gets a centered spotlight instead of the same bottom-bar
 * treatment as routine prompts (`PromptBar`, still used for everything
 * else). Safe to be a full-screen overlay despite this session's earlier
 * "never let a fixed panel cover a clickable row" lesson: while any prompt
 * is pending, the engine's own `legalActions` returns nothing but that
 * prompt's own options (`packages/engine/src/actions/legal.ts`), so there's
 * nothing clickable underneath to cover.
 */
export function AccessPanel({ view, actions }: { view: PlayerView; actions: Extract<Action, { type: "resolve-prompt" }>[] }) {
  const reduceMotion = useReducedMotion();
  const prompt = view.pendingPrompt;
  const card = prompt?.source ? view.cards[prompt.source] : null;
  const def = card?.code ? getCard(card.code as CardCode) : null;
  const trashCost = accessedTrashCost(view);
  // The buttons read "Pay 2c to trash" beside the card; their names say which card ("… Nico Campaign").
  const names = promptOptionLabels(view, actions);
  const log = useGameStore((s) => s.log);
  const damage = prompt?.source
    ? damageOnAccess(
        log.map((entry) => entry.event),
        prompt.source,
        view
      )
    : null;

  return (
    <AnimatePresence>
      {prompt && card && (
        <motion.div
          key={prompt.source}
          className="fixed inset-0 z-access-panel flex items-center justify-center bg-black/60 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
        >
          <motion.div
            className="flex flex-col items-center gap-3 rounded-lg border border-accent bg-panel p-4"
            initial={{ scale: reduceMotion ? 1 : 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: reduceMotion ? 1 : 0.9, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-accent">Accessed</span>
            <CardView card={card} size="large" zoomable={false} />
            {def && <span className="text-sm font-semibold">{def.title}</span>}
            {damage && <span className="text-xs font-semibold text-corp-red">{accessDamageText(damage)}</span>}
            {trashCost !== null && (
              <span className="text-xs text-fg-soft">
                Trash cost <span className="font-semibold text-accent">{trashCost}c</span> · you have{" "}
                <span className="font-semibold">{runnerCreditsLabel(view)}</span>
              </span>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {actions.map((action, i) => (
                <button
                  key={i}
                  type="button"
                  className="focus-ring rounded border border-line bg-ink px-3 py-1.5 text-xs hover:border-accent"
                  aria-label={names[i]}
                  onClick={() => useGameStore.getState().requestAction(action)}
                >
                  {describeAction(view, action)}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
