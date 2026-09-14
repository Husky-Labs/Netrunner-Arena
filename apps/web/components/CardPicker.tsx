"use client";

import type { Action, InstanceId, PlayerView } from "@netrunner/engine";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useId, type MouseEvent, type ReactNode, type Ref } from "react";
import { promptOptionLabels } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { CardView } from "./CardView";

/**
 * The full-screen, dimmed card grid shared by `CardPicker` (choosing from a
 * prompt) and `PileViewer` (looking through a discard pile): a heading row
 * with its controls, then one or more `CardGrid`s, scrolling together.
 * `layer` is its z-index class. With `onDismiss` it's a modal dialog, and a
 * click on the backdrop (anywhere that isn't a card, a control or the heading
 * row) calls `onDismiss`.
 */
export function CardGridOverlay({
  heading,
  detail,
  controls,
  layer = "z-[40]",
  onDismiss,
  dialogRef,
  children,
}: {
  heading: string;
  detail?: string;
  controls?: ReactNode;
  layer?: string;
  onDismiss?: () => void;
  dialogRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const headingId = useId();
  const dismissOnBackdrop = onDismiss
    ? (event: MouseEvent<HTMLDivElement>) => {
        if ((event.target as HTMLElement).hasAttribute("data-backdrop")) onDismiss();
      }
    : undefined;

  return (
    <AnimatePresence>
      <motion.div
        ref={dialogRef}
        data-backdrop
        role={onDismiss ? "dialog" : undefined}
        aria-modal={onDismiss ? true : undefined}
        aria-labelledby={onDismiss ? headingId : undefined}
        className={`fixed inset-0 ${layer} flex flex-col bg-black/75 p-4`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
        onClick={dismissOnBackdrop}
      >
        <div className="mx-auto flex w-full max-w-4xl flex-shrink-0 items-center justify-between gap-3 pb-3">
          <div className="flex flex-col">
            <span id={headingId} className="text-sm font-semibold text-accent">
              {heading}
            </span>
            {detail && <span className="text-[11px] text-[#9aa3b8]">{detail}</span>}
          </div>
          {controls}
        </div>
        <div data-backdrop className="mx-auto flex min-h-0 w-full max-w-4xl flex-col gap-3 overflow-y-auto">
          {children}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

/** A grid of board-size cards inside a `CardGridOverlay`. */
export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div data-backdrop className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] content-start gap-3">
      {children}
    </div>
  );
}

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
  const doneAction = actions.find((action) => action.optionId === "done") ?? null;
  const actionFor = (optionId: string) => actions.find((action) => action.optionId === optionId);
  // "Choose Brân 1.0 (in R&D, 2 of 3)": copies in a search are otherwise all named alike, and like the card in HQ.
  const names = promptOptionLabels(view, actions);

  return (
    <CardGridOverlay
      heading={heading}
      controls={
        doneAction && (
          <button
            type="button"
            className="focus-ring flex-shrink-0 rounded border border-accent/60 px-3 py-1.5 text-xs text-accent hover:bg-accent/10"
            onClick={() => useGameStore.getState().requestAction(doneAction)}
          >
            Done
          </button>
        )
      }
    >
      <CardGrid>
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
      </CardGrid>
    </CardGridOverlay>
  );
}
