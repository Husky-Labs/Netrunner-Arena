"use client";

import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { promptOptionLabels } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * A scrollable grid of card images for a `choose-card` prompt with too many
 * options to read as a button row (issue #7 — Malapert Data Vault's R&D
 * search, ~26 buttons). `PromptBar` switches to this in place of its usual
 * button row when `cardPickerOptions` says so; every option here is a card
 * that isn't already visible on the table, so this overlay is the only place
 * the viewer can see and pick one. Full-screen like `AccessPanel`: while a
 * prompt is pending there's nothing else legal to click underneath, so
 * covering the table is safe (see that component's own note on this). Sits
 * below `HoverZoom` (z-45) so hovering a card still shows its zoom preview
 * on top.
 */
export function CardPicker({
  view,
  heading,
  options,
  actions,
}: {
  view: PlayerView;
  heading: string;
  options: { id: string; label: string }[];
  actions: Extract<Action, { type: "resolve-prompt" }>[];
}) {
  const reduceMotion = useReducedMotion();
  const doneAction = actions.find((action) => action.optionId === "done") ?? null;
  const actionFor = (optionId: string) => actions.find((action) => action.optionId === optionId);
  // "Choose Brân 1.0 (in R&D, 2 of 3)": copies in a search are otherwise all named alike, and like the card in HQ.
  const names = promptOptionLabels(view, actions);

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[40] flex flex-col bg-black/75 p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
      >
        <div className="mx-auto flex w-full max-w-4xl flex-shrink-0 items-center justify-between gap-3 pb-3">
          <span className="text-sm font-semibold text-accent">{heading}</span>
          {doneAction && (
            <button
              type="button"
              className="focus-ring flex-shrink-0 rounded border border-accent/60 px-3 py-1.5 text-xs text-accent hover:bg-accent/10"
              onClick={() => useGameStore.getState().requestAction(doneAction)}
            >
              Done
            </button>
          )}
        </div>
        <div className="mx-auto grid w-full max-w-4xl grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] content-start gap-3 overflow-y-auto">
          {options.map((option) => {
            const card = view.cards[option.id as InstanceId];
            const action = actionFor(option.id);
            if (!card || !action) return null;
            return (
              <CardView
                key={option.id}
                card={card}
                size="board"
                ariaLabel={names[actions.indexOf(action)]}
                onClick={() => useGameStore.getState().requestAction(action)}
              />
            );
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
