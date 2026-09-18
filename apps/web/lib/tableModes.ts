import type { Action, InstanceId, PlayerView, Side } from "@netrunner/engine";
import { globalActions } from "./actionMatch";

/** What the table shows around the board right now (`app/page.tsx`). */
export interface TableModes {
  /** A prompt of the human's own is up: the prompt bar, and choosable cards instead of card menus. */
  showPrompt: boolean;
  /** That prompt is a trash decision on access: `AccessPanel`. */
  showAccessPanel: boolean;
  /** The run scene's controls work: it's the human's decision mid-run, with no prompt up. */
  showEncounter: boolean;
  /** The run scene covers the table for the whole run, whoever is deciding, so it never blinks away mid-run. */
  sceneOpen: boolean;
  /** The selected card's action menu is open. */
  menuOpen: boolean;
  /** The basic actions offered at bottom right (click for a credit, draw, …). */
  basicActions: Action[];
  /** End Turn is offered. */
  canEndTurn: boolean;
}

export function tableModes({
  view,
  humanSide,
  humanDecides,
  gameOver,
  selectedCardId,
  actions,
}: {
  view: PlayerView;
  humanSide: Side;
  /** Whether the human is the side deciding now (`decidingSide`). */
  humanDecides: boolean;
  gameOver: boolean;
  selectedCardId: InstanceId | null;
  actions: readonly Action[];
}): TableModes {
  const showPrompt = !gameOver && view.pendingPrompt !== null && view.pendingPrompt.player === humanSide;
  const showEncounter = !gameOver && view.run !== null && humanDecides && !showPrompt;
  const sceneOpen = !gameOver && view.run !== null;
  const basicActionsOffered = !showPrompt && !showEncounter;
  return {
    showPrompt,
    showAccessPanel: showPrompt && view.pendingPrompt?.kind === "access-trash-decision",
    showEncounter,
    sceneOpen,
    menuOpen: !showPrompt && !sceneOpen && selectedCardId !== null,
    basicActions: basicActionsOffered ? globalActions(actions) : [],
    canEndTurn: basicActionsOffered && actions.some((a) => a.type === "click-credit"),
  };
}
